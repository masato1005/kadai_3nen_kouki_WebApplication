package com.sabapuro.lostfound.common;

import org.springframework.http.HttpStatus;

public class ImageUploadException extends RuntimeException {
    public static final String FILE_TOO_LARGE = "画像1枚の容量は10MB以下にしてください。";
    public static final String REQUEST_TOO_LARGE = "送信データ全体の容量が上限を超えています。";

    private final HttpStatus status;

    private ImageUploadException(HttpStatus status, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
    }

    public static ImageUploadException fileTooLarge() {
        return new ImageUploadException(HttpStatus.CONTENT_TOO_LARGE, FILE_TOO_LARGE, null);
    }

    public static ImageUploadException conversionFailed(Throwable cause) {
        return new ImageUploadException(HttpStatus.INTERNAL_SERVER_ERROR,
                "画像の変換に失敗しました。時間をおいて再度お試しいただくか、JPEG・PNGを選択してください。", cause);
    }

    public HttpStatus status() {
        return status;
    }
}
