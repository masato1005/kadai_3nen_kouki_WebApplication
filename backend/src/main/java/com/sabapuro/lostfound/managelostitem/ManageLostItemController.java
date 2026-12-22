package com.sabapuro.lostfound.managelostitem;

import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.sabapuro.lostfound.api.ManageLostItemApi;
import com.sabapuro.lostfound.dto.DisposalCandidatesResponse;
import com.sabapuro.lostfound.dto.DisposalsRequest;
import com.sabapuro.lostfound.dto.DisposalsResponse;
import com.sabapuro.lostfound.dto.FoundItemCreateData;
import com.sabapuro.lostfound.dto.FoundItemCreatedResponse;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.ReturnRequest;
import com.sabapuro.lostfound.dto.ReturnResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;

@RestController
public class ManageLostItemController implements ManageLostItemApi {
    private final ManageLostItemService service;

    public ManageLostItemController(ManageLostItemService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<FoundItemCreatedResponse> createFoundItem(@Valid FoundItemCreateData data,
            List<MultipartFile> images) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(service.addLostItem(data, images));
    }

    @Override
    public ResponseEntity<DisposalsResponse> disposeItems(@Valid DisposalsRequest disposalsRequest) {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore())
                .body(service.disposeItems(disposalsRequest));
    }

    @Override
    public ResponseEntity<DisposalCandidatesResponse> getDisposalCandidates(@Valid String sort) {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore())
                .body(service.getDisposalCandidates(sort));
    }

    @Override
    public ResponseEntity<Void> replaceFoundItem(@Min(1) Integer itemId, @Valid FoundItemReplaceData data,
            List<MultipartFile> newImages) {
        service.replaceFoundItem(itemId, data, newImages);
        return  ResponseEntity.noContent()
            .cacheControl(CacheControl.noStore())
            .build();
    }

    @Override
    public ResponseEntity<ReturnResponse> returnFoundItem(@Min(1) Integer itemId, @Valid ReturnRequest returnRequest) {

        return ResponseEntity.status(200).cacheControl(CacheControl.noStore())
                .body(service.returnFoundItem(itemId, returnRequest));
    }
}
