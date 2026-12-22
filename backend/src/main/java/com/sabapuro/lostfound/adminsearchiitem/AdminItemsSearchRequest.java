package com.sabapuro.lostfound.adminsearchiitem;

import java.time.LocalDate;
import java.util.List;

import com.sabapuro.lostfound.dto.ItemStatus;

public record AdminItemsSearchRequest(
        Integer itemNo,
        Integer categoryId,
        List<Integer> subcategoryIds,
        List<Integer> colorIds,
        LocalDate foundDay,
        Integer buildingId,
        Integer floorId,
        ItemStatus status,
        Integer page,
        Integer size) {
}
