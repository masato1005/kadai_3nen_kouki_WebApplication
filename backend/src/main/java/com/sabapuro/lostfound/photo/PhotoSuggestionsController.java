package com.sabapuro.lostfound.photo;

import java.io.IOException;
import java.util.concurrent.Semaphore;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.sabapuro.lostfound.api.PhotoSuggestionsApi;
import com.sabapuro.lostfound.common.Image.UploadImageProcessor;
import com.sabapuro.lostfound.common.ImageUploadException;
import com.sabapuro.lostfound.dto.PhotoSuggestions;
import com.sabapuro.lostfound.options.ItemMasterRepository;

@RestController
public class PhotoSuggestionsController implements PhotoSuggestionsApi {
    private final GeminiPhotoSuggestions gemini;
    private final ItemMasterRepository masters;
    private final UploadImageProcessor images;
    private final Semaphore capacity = new Semaphore(2);

    public PhotoSuggestionsController(GeminiPhotoSuggestions gemini, ItemMasterRepository masters,
            UploadImageProcessor images) {
        this.gemini = gemini;
        this.masters = masters;
        this.images = images;
    }

    @Override
    public ResponseEntity<PhotoSuggestions> suggestFromPhoto(MultipartFile image) {
        if (!gemini.configured() || !capacity.tryAcquire()) return unavailable();
        try {
            if (image.getSize() > 10L * 1024 * 1024) {
                throw ImageUploadException.fileTooLarge();
            }
            long start = System.nanoTime();
            byte[] jpeg = images.analysisJpeg(image.getBytes());
            var options = masters.getOptions();
            long ready = System.nanoTime();
            var suggestions = gemini.suggest(jpeg, options);
            long end = System.nanoTime();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .header("Server-Timing", "prepare;dur=" + (ready - start) / 1_000_000
                            + ", model;dur=" + (end - ready) / 1_000_000)
                    .body(suggestions);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return unavailable();
        } catch (IOException e) {
            return unavailable();
        } finally {
            capacity.release();
        }
    }

    private ResponseEntity<PhotoSuggestions> unavailable() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).cacheControl(CacheControl.noStore()).build();
    }
}
