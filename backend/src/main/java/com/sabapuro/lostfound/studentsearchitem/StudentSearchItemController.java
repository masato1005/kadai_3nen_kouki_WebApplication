package com.sabapuro.lostfound.studentsearchitem;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Controller;

import com.sabapuro.lostfound.api.StudentSearchItemApi;
import com.sabapuro.lostfound.dto.PublicItemDetail;
import com.sabapuro.lostfound.dto.PublicItemsPage;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

@Controller
public class StudentSearchItemController implements StudentSearchItemApi {
    private final StudentSearchItemService service;

    public StudentSearchItemController(StudentSearchItemService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<PublicItemDetail> getPublicItem(@Min(1) Integer itemId) {
        PublicItemDetail response = service.getPublicItem(itemId);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @Override
    public ResponseEntity<PublicItemsPage> searchStudentItems(@Nullable @Min(1) @Valid Integer itemNo,
            @Nullable @Min(1) @Valid Integer categoryId, @Nullable @Size(min = 0) List<@Min(1) Integer> subcategoryIds,
            @Nullable @Size(min = 0) List<@Min(1) Integer> colorIds, @Min(0) @Valid Integer page) {

        StudentItemsSearchRequest request = new StudentItemsSearchRequest(itemNo, categoryId, subcategoryIds, colorIds,
                page);

        PublicItemsPage response = service.searchStudentItems(request);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }
}
