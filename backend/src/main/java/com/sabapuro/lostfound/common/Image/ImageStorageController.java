package com.sabapuro.lostfound.common.Image;

import java.net.URI;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;

import com.sabapuro.lostfound.api.GetImageApi;
import com.sabapuro.lostfound.dto.SignedImage;

@Controller
public class ImageStorageController implements GetImageApi {
    private final ImageStorageService service;

    public ImageStorageController(ImageStorageService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<SignedImage> reissueImageUrl(Integer imageId) {
        URI url = service.getImage(imageId);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new SignedImage(imageId, url));
    }
}
