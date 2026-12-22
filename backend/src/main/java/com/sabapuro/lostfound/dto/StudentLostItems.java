package com.sabapuro.lostfound.dto;

import java.util.List;

public record StudentLostItems(
        List<ItemWithImagePath> items,
        Integer page,
        PublicItemsPage.SizeEnum size,
        Long totalElements,
        Integer totalPages) {

    public record ItemWithImagePath(
            PublicItemCard publicItemCard,
            String imagePath) {
    }
}
