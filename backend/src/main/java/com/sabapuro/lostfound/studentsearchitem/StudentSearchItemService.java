package com.sabapuro.lostfound.studentsearchitem;

import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.PublicItemDetail;
import com.sabapuro.lostfound.dto.PublicItemDetailWithImagePaths;
import com.sabapuro.lostfound.dto.PublicItemsPage;
import com.sabapuro.lostfound.dto.SignedImage;
import com.sabapuro.lostfound.dto.StudentLostItems;
import com.sabapuro.lostfound.dto.StudentLostItems.ItemWithImagePath;
import com.sabapuro.lostfound.options.ItemMasterRepository;

import org.springframework.security.core.Authentication;

@Service
public class StudentSearchItemService {
    private final StudentSearchItemRepository repository;
    private final ImageStorageService imageStorageService;
    private final ItemMasterRepository masters;

    public StudentSearchItemService(StudentSearchItemRepository repository,
            ImageStorageService imageStorageService, ItemMasterRepository masters) {
        this.repository = repository;
        this.imageStorageService = imageStorageService;
        this.masters = masters;
    }

    public PublicItemDetail getPublicItem(Integer itemId) {
        if (itemId < 1)
            throw new InvalidRequestException("アイテムナンバーは1以上の値を入力してください");

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        String studentId = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()))
                        ? null : authentication.getName();

        PublicItemDetailWithImagePaths lostItemWithPath = repository.getPublicItem(itemId, studentId);

        if (lostItemWithPath == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }

        convertImagePathToURL(lostItemWithPath);

        return lostItemWithPath.publicItemDetail();
    }

    public PublicItemsPage searchStudentItems(StudentItemsSearchRequest request) {
        checkInputDataConsistency(request);

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        String studentId = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()))
                        ? null : authentication.getName();

        StudentLostItems studentLostItems;
        if (request.itemNo() != null) {
            studentLostItems = repository.searchStudentItems(request.itemNo(), request.page(), studentId);
        } else {
            studentLostItems = repository.searchStudentItems(request.categoryId(), request.subcategoryIds(),
                    request.colorIds(), request.page(), studentId);
        }

        convertImagePathToURL(studentLostItems);

        PublicItemsPage response = new PublicItemsPage(
                studentLostItems.items().stream().map(ItemWithImagePath::publicItemCard)
                        .toList(),
                studentLostItems.page(), studentLostItems.size(), studentLostItems.totalElements(),
                studentLostItems.totalPages());

        return response;
    }

    private void checkInputDataConsistency(StudentItemsSearchRequest request) {
        if (request.itemNo() != null && request.itemNo() < 1)
            throw new InvalidRequestException("アイテムナンバーは1以上の値を入力してください");

        if (request.itemNo() != null)
            return;

        if (request.categoryId() == null
                && ((request.subcategoryIds() != null && !request.subcategoryIds().isEmpty())
                        || (request.colorIds() != null && !request.colorIds().isEmpty())))
            throw new InvalidRequestException("カテゴリを選択してください");

        masters.validateSearchFilters(request.categoryId(), request.subcategoryIds(), request.colorIds(), null, null);
    }

    private void convertImagePathToURL(StudentLostItems studentLostItems) {
        for (ItemWithImagePath item : studentLostItems.items()) {
            URI url = item.imagePath() == null ? null : imageStorageService.getImage(item.imagePath());
            item.publicItemCard().setThumbnailUrl(url);
        }
    }

    private void convertImagePathToURL(PublicItemDetailWithImagePaths lostItemWithPath) {
        for (var entry : lostItemWithPath.imagePathsById().entrySet()) {
            Integer imageId = entry.getKey();
            String imagePath = entry.getValue();

            URI url = imageStorageService.getImage(imagePath);
            SignedImage signedImage = new SignedImage(imageId, url);

            lostItemWithPath.publicItemDetail().addImagesItem(signedImage);
        }
    }

}
