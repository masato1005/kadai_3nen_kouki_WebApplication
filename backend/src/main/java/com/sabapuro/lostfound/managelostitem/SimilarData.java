package com.sabapuro.lostfound.managelostitem;

import java.util.List;

import com.sabapuro.lostfound.dto.CategoryOption;
import com.sabapuro.lostfound.dto.ColorOption;
import com.sabapuro.lostfound.dto.SubcategoryOption;

public class SimilarData {
    private String studentId;
    private CategoryOption searchingItemCategory;
    private SubcategoryOption searchingSubcategory;
    private List<ColorOption> searchingColor;
    private List<ColorOption> similarColor;
    private CategoryOption similarCategory;
    private SubcategoryOption similarSubcategory;

    public CategoryOption getSimilarCategory() {
        return similarCategory;
    }

    public void setSimilarCategory(CategoryOption similarCategory) {
        this.similarCategory = similarCategory;
    }

    public SubcategoryOption getSimilarSubcategory() {
        return similarSubcategory;
    }

    public void setSimilarSubcategory(SubcategoryOption similarSubcategory) {
        this.similarSubcategory = similarSubcategory;
    }

    public String getStudentId() {
        return studentId;
    }

    public void setStudentId(String studentId) {
        this.studentId = studentId;
    }

    public CategoryOption getSearchingItemCategory() {
        return searchingItemCategory;
    }

    public void setSearchingItemCategory(CategoryOption searchingItemCategory) {
        this.searchingItemCategory = searchingItemCategory;
    }

    public SubcategoryOption getSearchingSubcategory() {
        return searchingSubcategory;
    }

    public void setSearchingSubcategory(SubcategoryOption searchingSubcategory) {
        this.searchingSubcategory = searchingSubcategory;
    }

    public List<ColorOption> getSearchingColor() {
        return searchingColor;
    }

    public void setSearchingColor(List<ColorOption> searchingColor) {
        this.searchingColor = searchingColor;
    }

    public List<ColorOption> getSimilarColor() {
        return similarColor;
    }

    public void setSimilarColor(List<ColorOption> similarColor) {
        this.similarColor = similarColor;
    }

}
