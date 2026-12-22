package com.sabapuro.lostfound.common.Image;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.zip.CRC32;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.sabapuro.lostfound.common.ImageUploadException;
import com.sabapuro.lostfound.common.InvalidRequestException;

@Component
public class UploadImageProcessor {
    private static final Logger log = LoggerFactory.getLogger(UploadImageProcessor.class);
    private static final long MAX_PIXELS = 50_000_000;
    private static final long MAX_JPEG_BYTES = 5L * 1024 * 1024;
    private static final int MAIL_THUMBNAIL_MAX_EDGE = 640;
    private static final int MAIL_THUMBNAIL_MAX_BYTES = 200 * 1024;
    private static final Set<String> HEIF_BRANDS = Set.of("heic", "heix", "heim", "heis", "mif1");

    private final Semaphore conversions = new Semaphore(2);
    private final String imageMagick;

    UploadImageProcessor(@Value("${images.magick-command:magick}") String imageMagick) {
        this.imageMagick = imageMagick;
    }

    record Image(byte[] bytes, String contentType, String extension) {
    }

    Image prepare(byte[] bytes) {
        if (isHeif(bytes)) {
            validateHeifBoxes(bytes);
            return new Image(convertHeif(bytes), "image/jpeg", ".jpg");
        }

        return prepareRaster(bytes);
    }

    /** Full frame, without EXIF or location metadata. Registration keeps its own original file. */
    public byte[] analysisJpeg(byte[] original) throws IOException {
        Image validated = prepare(original);
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(validated.bytes()))) {
            var reader = ImageIO.getImageReaders(input).next();
            try {
                reader.setInput(input);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                int longest = Math.max(width, height);
                var params = reader.getDefaultReadParam();
                int step = Math.max(1, longest / 1600);
                params.setSourceSubsampling(step, step, 0, 0);
                var decoded = reader.read(0, params);
                double scale = Math.min(1.0, 1600.0 / longest);
                var rgb = new BufferedImage(Math.max(1, (int) Math.round(width * scale)),
                        Math.max(1, (int) Math.round(height * scale)), BufferedImage.TYPE_INT_RGB);
                var graphics = rgb.createGraphics();
                try {
                    graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION,
                            RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                    graphics.drawImage(decoded, 0, 0, rgb.getWidth(), rgb.getHeight(), Color.WHITE, null);
                } finally {
                    graphics.dispose();
                }
                var bytes = new ByteArrayOutputStream();
                ImageIO.write(rgb, "jpeg", bytes);
                return bytes.toByteArray();
            } finally {
                reader.dispose();
            }
        }
    }

    byte[] createMailThumbnail(Image image) throws IOException {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(image.bytes()))) {
            var reader = ImageIO.getImageReaders(input).next();
            try {
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                int longestEdge = Math.max(width, height);
                var params = reader.getDefaultReadParam();
                int sample = Math.max(1, longestEdge / MAIL_THUMBNAIL_MAX_EDGE);
                params.setSourceSubsampling(sample, sample, 0, 0);
                BufferedImage original = reader.read(0, params);

                double scale = Math.min(1.0, (double) MAIL_THUMBNAIL_MAX_EDGE / longestEdge);
                int thumbnailWidth = Math.max(1, (int) Math.round(width * scale));
                int thumbnailHeight = Math.max(1, (int) Math.round(height * scale));
                var thumbnail = new BufferedImage(thumbnailWidth, thumbnailHeight, BufferedImage.TYPE_INT_RGB);
                var graphics = thumbnail.createGraphics();
                try {
                    graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                    graphics.drawImage(original, 0, 0, thumbnailWidth, thumbnailHeight, Color.WHITE, null);
                } finally {
                    graphics.dispose();
                }

                var output = new ByteArrayOutputStream();
                if (!ImageIO.write(thumbnail, "jpeg", output) || output.size() > MAIL_THUMBNAIL_MAX_BYTES) {
                    throw new IOException("メール用の写真を生成できませんでした");
                }
                return output.toByteArray();
            } finally {
                reader.dispose();
            }
        }
    }
  
     private Image prepareRaster(byte[] bytes) {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new InvalidRequestException("対応していない画像形式です。JPEG・PNG・HEIC・HEIFを選択してください。");
            }
            var reader = readers.next();
            try {
                Image image = switch (reader.getFormatName()) {
                    case "JPEG" -> new Image(bytes, "image/jpeg", ".jpeg");
                    case "png" -> {
                        validatePngChunks(bytes);
                        yield new Image(bytes, "image/png", ".png");
                    }
                    default -> throw new InvalidRequestException("対応していない画像形式です。JPEG・PNG・HEIC・HEIFを選択してください。");
                };
                reader.addIIOReadWarningListener((source, warning) -> { throw invalidImage(); });
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if ((long) width * height > MAX_PIXELS) {
                    throw new InvalidRequestException("画像の画素数が上限を超えています");
                }
                // Decode the image while bounding the size of the validation buffer.
                var params = reader.getDefaultReadParam();
                int step = Math.max(1, Math.ceilDiv(Math.max(width, height), 1200));
                params.setSourceSubsampling(step, step, 0, 0);
                reader.read(0, params);
                return image;
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw invalidImage();
        }
    }

    private void validatePngChunks(byte[] bytes) {
        ByteBuffer chunks = ByteBuffer.wrap(bytes);
        chunks.position(8); // The image reader already recognized the PNG signature.
        CRC32 crc = new CRC32();
        while (chunks.remaining() >= 12) {
            int length = chunks.getInt();
            if (length < 0 || length > chunks.remaining() - 8) {
                throw invalidImage();
            }
            int typePosition = chunks.position();
            int type = chunks.getInt();
            crc.reset();
            crc.update(bytes, typePosition, 4 + length);
            chunks.position(chunks.position() + length);
            if (crc.getValue() != Integer.toUnsignedLong(chunks.getInt())) {
                throw invalidImage();
            }
            if (type == 0x49454E44 && length == 0 && !chunks.hasRemaining()) { // IEND
                return;
            }
        }
        throw invalidImage();
    }

    private InvalidRequestException invalidImage() {
        return new InvalidRequestException("画像を読み込めません。破損していない画像を選択してください。");
    }
  
      private void validateHeifBoxes(byte[] bytes) {
        ByteBuffer boxes = ByteBuffer.wrap(bytes);
        while (boxes.hasRemaining()) {
            int start = boxes.position();
            int remaining = boxes.remaining();
            if (remaining < 8) {
                throw invalidImage();
            }
            long size = Integer.toUnsignedLong(boxes.getInt());
            int type = boxes.getInt();
            if (size == 1) {
                if (boxes.remaining() < Long.BYTES) {
                    throw invalidImage();
                }
                size = boxes.getLong();
            } else if (size == 0) {
                size = remaining; // An open-ended box occupies the rest of the file.
            }
            int headerSize = boxes.position() - start;
            if (type == 0x75756964) { // uuid includes a 16-byte user type.
                headerSize += 16;
            }
            if (size < headerSize || size > remaining) {
                throw invalidImage();
            }
            boxes.position(start + (int) size);
        }
    }

    private boolean isHeif(byte[] bytes) {
        if (bytes.length < 16) {
            return false;
        }
        ByteBuffer header = ByteBuffer.wrap(bytes);
        long boxSize = Integer.toUnsignedLong(header.getInt());
        if (!"ftyp".equals(readFourCc(header))) {
            return false;
        }
        if (boxSize == 1) {
            boxSize = header.getLong();
        }
        if (boxSize < header.position() + 8 || boxSize > bytes.length || boxSize % 4 != 0) {
            return false;
        }
        String brand = readFourCc(header);
        header.getInt(); // Minor version
        boolean heif = HEIF_BRANDS.contains(brand);
        while (true) {
            if ("avif".equals(brand) || "avis".equals(brand)) {
                return false;
            }
            if (header.position() == boxSize) {
                return heif;
            }
            brand = readFourCc(header);
            heif |= HEIF_BRANDS.contains(brand);
        }
    }

    private String readFourCc(ByteBuffer header) {
        String value = new String(header.array(), header.position(), 4, StandardCharsets.US_ASCII);
        header.position(header.position() + 4);
          return value;
    }

    private byte[] convertHeif(byte[] bytes) {
        if (!conversions.tryAcquire()) {
            throw ImageUploadException.conversionFailed(null);
        }
        try {
            Path directory = Files.createTempDirectory("lostfound-image-");
            Path input = directory.resolve("upload.heic");
            Path output = directory.resolve("converted.jpg");
            try {
                Files.write(input, bytes);
                validateHeif(input);
                if (runImageMagick(input, List.of("-auto-orient", "-resize", "2400x2400>",
                        "-background", "white", "-alpha", "remove", "-alpha", "off",
                        "-strip", "-quality", "85", "JPEG:" + output)) != 0) {
                    throw ImageUploadException.conversionFailed(null);
                }
                long size = Files.size(output);
                if (size == 0 || size > MAX_JPEG_BYTES) {
                    throw ImageUploadException.conversionFailed(null);
                }
                byte[] jpeg = Files.readAllBytes(output);
                try {
                    if (!".jpeg".equals(prepareRaster(jpeg).extension())) {
                        throw ImageUploadException.conversionFailed(null);
                    }
                } catch (InvalidRequestException e) {
                    throw ImageUploadException.conversionFailed(e);
                }
                return jpeg;
            } finally {
                deleteTemporaryFiles(directory);
            }
        } catch (IOException e) {
            throw ImageUploadException.conversionFailed(e);
        } finally {
            conversions.release();
        }
    }

    private void validateHeif(Path input) throws IOException {
        if (runImageMagick(input, List.of("NULL:")) == 0) {
            return;
        }
        // An unavailable decoder or a resource failure also yields a nonzero exit code.
        // Only diagnostics about the input itself are reported as a client error.
        Path diagnostic = input.resolveSibling("decoder.log");
        try (var stream = Files.newInputStream(diagnostic)) {
            String message = new String(stream.readNBytes(4096), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
            if (message.contains("invalid input") || message.contains("corrupt image")
                    || message.contains("corruptimage") || message.contains("improper image header")
                    || message.contains("insufficient image data") || message.contains("unexpected end of file")) {
                throw invalidImage();
            }
        }
        throw ImageUploadException.conversionFailed(null);
    }

    private int runImageMagick(Path input, List<String> arguments) throws IOException {
        List<String> commandLine = new ArrayList<>(List.of(
                imageMagick, "-regard-warnings",
                "-limit", "width", "10000",
                "-limit", "height", "10000",
                "-limit", "memory", "128MiB",
                "-limit", "map", "0",
                "-limit", "disk", "128MiB",
                "-limit", "thread", "2",
                "-define", "heic:primary-image=true",
                "HEIC:" + input));
        commandLine.addAll(arguments);
        var command = new ProcessBuilder(commandLine)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(input.resolveSibling("decoder.log").toFile());
        command.environment().put("MAGICK_TEMPORARY_PATH", input.getParent().toString());
        Process process = command.start();
        try {
            if (!process.waitFor(10, TimeUnit.SECONDS)) {
                throw ImageUploadException.conversionFailed(null);
            }
            return process.exitValue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw ImageUploadException.conversionFailed(e);
        } finally {
            if (process.isAlive()) {
                process.destroyForcibly();
                try {
                    process.waitFor(1, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
        }
    }

    private void deleteTemporaryFiles(Path directory) {
        try (var files = Files.newDirectoryStream(directory)) {
            for (Path file : files) {
                Files.deleteIfExists(file);
            }
        } catch (IOException e) {
            log.warn("画像変換用の一時ファイルを削除できませんでした", e);
        }
        try {
            Files.deleteIfExists(directory);
        } catch (IOException e) {
            log.warn("画像変換用の一時ファイルを削除できませんでした", e);
        }
    }
}
  