package com.sabapuro.lostfound.options;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import com.sabapuro.lostfound.api.OptionsApi;
import com.sabapuro.lostfound.dto.OptionsResponse;

@RestController
public class ItemOptionsController implements OptionsApi {
    private final ItemMasterRepository repository;

    public ItemOptionsController(ItemMasterRepository repository) {
        this.repository = repository;
    }

    @Override
    public ResponseEntity<OptionsResponse> getItemOptions() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(repository.getOptions());
    }
}
