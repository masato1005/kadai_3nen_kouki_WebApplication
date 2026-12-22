package com.sabapuro.lostfound.bookmark;

import org.springframework.stereotype.Service;

import com.sabapuro.lostfound.dto.BookmarkCreatedResponse;
import com.sabapuro.lostfound.dto.BookmarksPage;

@Service
public class BookmarkService {
    private final BookmarkRepository repository;

    public BookmarkService(BookmarkRepository repository) {
        this.repository = repository;
    }

    public BookmarksPage getBookmarks(String studentId, BookmarkSearchRequest request) {
        return repository.getBookmarks(studentId, request);
    }

    public BookmarkCreatedResponse createBookmark(String studentId, int itemId) {
        repository.createBookmark(studentId, itemId);
        return new BookmarkCreatedResponse(itemId);
    }

    public void deleteBookmark(String studentId, int itemId) {
        repository.deleteBookmark(studentId, itemId);
    }
}
