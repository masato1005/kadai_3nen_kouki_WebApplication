package com.sabapuro.lostfound.common.Image;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

import com.sabapuro.lostfound.common.InvalidRequestException;

class UploadImageProcessorTest {
    private final UploadImageProcessor processor = new UploadImageProcessor("magick");

    @Test
    void rejectsJpegWithMissingEndOfImageMarker() throws IOException {
        byte[] jpeg = encode("jpeg");
        assertThat(processor.prepare(jpeg).bytes()).isEqualTo(jpeg);

        assertThatThrownBy(() -> processor.prepare(Arrays.copyOf(jpeg, jpeg.length - 2)))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void rejectsPngWithInvalidChunkChecksum() throws IOException {
        byte[] png = encode("png");
        assertThat(processor.prepare(png).bytes()).isEqualTo(png);
        png[png.length - 1] ^= 1;

        assertThatThrownBy(() -> processor.prepare(png)).isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void rejectsTruncatedHeifContainerBeforeCallingImageMagick() {
        byte[] heif = {0, 0, 0, 16, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c', 0, 0, 0, 0,
                0, 0, 0, 16, 'm', 'd', 'a', 't', 0};

        assertThatThrownBy(() -> new UploadImageProcessor("converter-not-used").prepare(heif))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void createsBoundedJpegThumbnailFromTransparentPng() throws IOException {
        var image = new BufferedImage(1600, 1200, BufferedImage.TYPE_INT_ARGB);
        var output = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, "png", output)).isTrue();

        byte[] jpeg = processor.createMailThumbnail(processor.prepare(output.toByteArray()));
        BufferedImage thumbnail = ImageIO.read(new ByteArrayInputStream(jpeg));

        assertThat(jpeg.length).isLessThanOrEqualTo(200 * 1024);
        assertThat(thumbnail.getWidth()).isEqualTo(640);
        assertThat(thumbnail.getHeight()).isEqualTo(480);
        assertThat(thumbnail.getRGB(0, 0)).isEqualTo(Color.WHITE.getRGB());
    }

    private byte[] encode(String format) throws IOException {
        var image = new BufferedImage(16, 12, BufferedImage.TYPE_INT_RGB);
        var output = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, output)).isTrue();
        return output.toByteArray();
    }
}
