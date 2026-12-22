package com.sabapuro.lostfound.dto;

import java.util.ArrayList;
import java.util.List;

public class AdminLostItems {

    private List<ItemWithImagePath> items = new ArrayList<>();
    private Integer page;
    private AdminItemsPage.SizeEnum size;
    private Long totalElements;
    private Integer totalPages;

    public List<ItemWithImagePath> getItems() {
        return items;
    }

    public void setItems(List<ItemWithImagePath> items) {
        this.items = items;
    }

    public Integer getPage() {
        return page;
    }

    public void setPage(Integer page) {
        this.page = page;
    }

    public AdminItemsPage.SizeEnum getSize() {
        return size;
    }

    public void setSize(AdminItemsPage.SizeEnum size) {
        this.size = size;
    }

    public Long getTotalElements() {
        return totalElements;
    }

    public void setTotalElements(Long totalElements) {
        this.totalElements = totalElements;
    }

    public Integer getTotalPages() {
        return totalPages;
    }

    public void setTotalPages(Integer totalPages) {
        this.totalPages = totalPages;
    }

    public static class ItemWithImagePath {

        private AdminItemCard adminItemCard;
        private String imagePath;

        public AdminItemCard getAdminItemCard() {
            return adminItemCard;
        }

        public void setAdminItemCard(AdminItemCard adminItemCard) {
            this.adminItemCard = adminItemCard;
        }

        public String getImagePath() {
            return imagePath;
        }

        public void setImagePath(String imagePath) {
            this.imagePath = imagePath;
        }
    }
}
