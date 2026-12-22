package com.sabapuro.lostfound.bookmark;

import java.util.List;

public record BookmarkSearchRequest(
        Integer categoryId,
        List<Integer> subcategoryIds,
        List<Integer> colorIds,
        int page) {
}
