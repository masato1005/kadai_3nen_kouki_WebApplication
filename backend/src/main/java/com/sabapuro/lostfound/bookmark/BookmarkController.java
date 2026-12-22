package com.sabapuro.lostfound.bookmark;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;

import com.sabapuro.lostfound.api.BookmarkApi;
import com.sabapuro.lostfound.dto.BookmarkCreateRequest;
import com.sabapuro.lostfound.dto.BookmarkCreatedResponse;
import com.sabapuro.lostfound.dto.BookmarksPage;

@Controller
public class BookmarkController implements BookmarkApi {
    private final BookmarkService service;

    public BookmarkController(BookmarkService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<BookmarksPage> getBookmarks(Integer categoryId,
            List<Integer> subcategoryIds, List<Integer> colorIds, Integer page) {
        var request = new BookmarkSearchRequest(categoryId, subcategoryIds, colorIds, page);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.getBookmarks(currentStudentId(), request));
    }

    @Override
    public ResponseEntity<BookmarkCreatedResponse> createBookmark(BookmarkCreateRequest request) {
        var response = service.createBookmark(currentStudentId(), request.getItemId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @Override
    public ResponseEntity<Void> deleteBookmark(Integer itemId) {
        service.deleteBookmark(currentStudentId(), itemId);
        return ResponseEntity.noContent()
                .cacheControl(CacheControl.noStore())
                .build();
    }

    private String currentStudentId() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}
