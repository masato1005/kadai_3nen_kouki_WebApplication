package com.sabapuro.lostfound.studentsearchitem;

import java.util.List;

public record StudentItemsSearchRequest(
        Integer itemNo,
        Integer categoryId,
        List<Integer> subcategoryIds,
        List<Integer> colorIds,
        Integer page) {
}
