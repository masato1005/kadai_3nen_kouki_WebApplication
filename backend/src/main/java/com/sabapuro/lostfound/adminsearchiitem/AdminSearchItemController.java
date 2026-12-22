package com.sabapuro.lostfound.adminsearchiitem;

import java.time.LocalDate;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Controller;

import com.sabapuro.lostfound.api.AdminSearchItemApi;
import com.sabapuro.lostfound.dto.AdminItemDetail;
import com.sabapuro.lostfound.dto.AdminItemsPage;
import com.sabapuro.lostfound.dto.ItemStatus;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

@Controller
public class AdminSearchItemController implements AdminSearchItemApi {
    private final AdminSearchItemService service;

    public AdminSearchItemController(AdminSearchItemService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<AdminItemDetail> getAdminItem(@Min(1) Integer itemId) {
        AdminItemDetail response = service.getAdminItem(itemId);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

@Override
    public ResponseEntity<AdminItemsPage> searchAdminItems(@Nullable @Min(1) @Valid Integer itemNo,
            @Nullable @Min(1) @Valid Integer categoryId, @Nullable @Size(min = 0) List<@Min(1) Integer> subcategoryIds,
            @Nullable @Size(min = 0) List<@Min(1) Integer> colorIds, @Nullable @Valid LocalDate foundDay,
            @Nullable @Min(1) @Valid Integer buildingId, @Nullable @Min(1) @Valid Integer floorId,
            @Nullable @Valid ItemStatus status, @Min(0) @Valid Integer page, @Valid Integer size) {
        
        // null安全のためのデフォルト値フォールバック
        int safePage = (page != null) ? page : 0;
        int safeSize = (size != null) ? size : 10;

        AdminItemsSearchRequest request = new AdminItemsSearchRequest(itemNo, categoryId, subcategoryIds,
                colorIds, foundDay, buildingId, floorId,
                status, safePage, safeSize);
                
        AdminItemsPage response = service.searchAdminItems(request);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

}
