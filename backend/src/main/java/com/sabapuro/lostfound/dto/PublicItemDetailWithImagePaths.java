package com.sabapuro.lostfound.dto;

import java.util.Map;

public record PublicItemDetailWithImagePaths(
        PublicItemDetail publicItemDetail,
        Map<Integer, String> imagePathsById) {
}
