package com.sabapuro.lostfound.common.Image;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.multipart.MultipartFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.sabapuro.lostfound.common.ImageUploadException;
import com.sabapuro.lostfound.common.InvalidRequestException;

import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

@Service
public class ImageStorageService {
    private static final Logger log = LoggerFactory.getLogger(ImageStorageService.class);

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final JdbcClient jdbc;
    private final UploadImageProcessor imageProcessor;

    private final String bucket;

    public ImageStorageService(S3Client s3Client, S3Presigner s3Presigner,
            @Value("${neon.storage.bucket}") String bucket, JdbcClient jdbc, UploadImageProcessor imageProcessor) {

        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
        this.jdbc = jdbc;
        this.imageProcessor = imageProcessor;

        this.bucket = bucket;
    }

    private static final long MAX_INPUT_BYTES = 10L * 1024 * 1024;

    public List<PreparedImage> prepareImages(List<MultipartFile> images) {
        List<PreparedImage> prepared = new ArrayList<>(images.size());
        for (MultipartFile image : images) {
            if (image == null || image.isEmpty()) {
                throw new InvalidRequestException("画像を読み込めません。破損していない画像を選択してください。");
            }
            if (image.getSize() > MAX_INPUT_BYTES) {
                throw ImageUploadException.fileTooLarge();
            }
        }
        for (MultipartFile image : images) {
            byte[] bytes;
            try {
                bytes = image.getBytes();
            } catch (IOException e) {
                throw new IllegalStateException("画像ファイルの読み取りに失敗しました", e);
            }
            if (bytes.length > MAX_INPUT_BYTES) {
                throw ImageUploadException.fileTooLarge();
            }
            prepared.add(new PreparedImage(imageProcessor.prepare(bytes)));
        }
        return prepared;
    }

    public static final class PreparedImage {
        private final UploadImageProcessor.Image image;

        private PreparedImage(UploadImageProcessor.Image image) {
            this.image = image;
        }
    }

    public byte[] createMailThumbnail(PreparedImage image) throws IOException {
        return imageProcessor.createMailThumbnail(image.image);
    }

    public List<String> saveImages(List<PreparedImage> images) {
        List<String> imagePaths = new ArrayList<>();
        try {
            for (PreparedImage prepared : images) {
                UploadImageProcessor.Image image = prepared.image;
                String imagePath = UUID.randomUUID() + image.extension();
                PutObjectRequest request = PutObjectRequest.builder()
                        .bucket(bucket)
                        .key(imagePath)
                        .contentType(image.contentType())
                        .build();
                s3Client.putObject(request, RequestBody.fromBytes(image.bytes()));
                imagePaths.add(imagePath);
            }
            return imagePaths;
        } catch (RuntimeException e) {
            try {
                deleteImages(imagePaths);
            } catch (RuntimeException deleteException) {
                e.addSuppressed(deleteException);
                log.error("途中保存画像の補償削除失敗: errorType={}", deleteException.getClass().getSimpleName());
            }
            throw new IllegalStateException("画像のアップロードに失敗しました。", e);
        }
    }

    // 画像のダウンロード用署名付きURLを発行
    public String createDownloadUrl(String imagePath) {

        // ストレージのどの写真をgetするのか識別
        GetObjectRequest getObjectRequest = GetObjectRequest.builder()
                .bucket(bucket)
                .key(imagePath)
                .build();

        // 署名つきURLの設定と取得対象のオブジェクトを指定
        GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(3))
                .getObjectRequest(getObjectRequest)
                .build();

        // 署名付きURLの生成
        return s3Presigner.presignGetObject(presignRequest)
                .url()
                .toString();
    }

    // 画像をストレージから削除
    public void deleteImages(List<String> imagePaths) {

        if (imagePaths == null || imagePaths.isEmpty()) {
            return;
        }

        RuntimeException failure = null;
        for (String imagePath : imagePaths) {

            DeleteObjectRequest request = DeleteObjectRequest.builder()
                    .bucket(bucket)
                    .key(imagePath)
                    .build();

            try {
                s3Client.deleteObject(request);
            } catch (RuntimeException exception) {
                if (failure == null)
                    failure = exception;
                else
                    failure.addSuppressed(exception);
            }
        }
        if (failure != null)
            throw failure;
    }

    public URI getImage(int imageId) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        boolean admin = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));

        String imagePath = jdbc.sql("""
                SELECT image.path
                FROM image_paths image
                JOIN lost_items item ON item.id = image.lost_item_id
                WHERE image.id = :imageId
                  AND (:admin OR (item.is_public AND item.item_status = '保管中'))
                """)
                .param("imageId", imageId)
                .param("admin", admin)
                .query(String.class)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        return getImage(imagePath);
    }

    public URI getImage(String imagePath) {
        if (imagePath == null) {
            return null;
        }
        var request = GetObjectRequest.builder().bucket(bucket).key(imagePath).build();

        var url = s3Presigner.presignGetObject(
                GetObjectPresignRequest.builder()
                        .signatureDuration(Duration.ofSeconds(180))
                        .getObjectRequest(request)
                        .build())
                .url();

        return URI.create(url.toExternalForm());
    }
}
