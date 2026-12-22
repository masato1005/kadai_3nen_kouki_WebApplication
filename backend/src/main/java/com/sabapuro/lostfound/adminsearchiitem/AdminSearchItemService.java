package com.sabapuro.lostfound.adminsearchiitem;

import java.net.URI;

import org.springframework.stereotype.Service;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.AdminItemDetail;
import com.sabapuro.lostfound.dto.AdminItemsPage;
import com.sabapuro.lostfound.dto.AdminLostItems;
import com.sabapuro.lostfound.dto.AdminLostItems.ItemWithImagePath;
import com.sabapuro.lostfound.options.ItemMasterRepository;

@Service
public class AdminSearchItemService {

    private final AdminSearchItemRepository repository;
    private final ImageStorageService imageStorageService;
    private final ItemMasterRepository masters;

    public AdminSearchItemService(AdminSearchItemRepository repository, ImageStorageService imageStorageService,
            ItemMasterRepository masters) {
        this.repository = repository;
        this.imageStorageService = imageStorageService;
        this.masters = masters;
    }

    public AdminItemDetail getAdminItem(Integer itemId) {
        if (itemId < 1)
            throw new InvalidRequestException("アイテムナンバーは1以上の値を入力してください");
        return repository.getAdminItem(itemId);
    }

    public AdminItemsPage searchAdminItems(AdminItemsSearchRequest request) {

        checkInputDataConsistency(request);

        AdminLostItems adminItems;
        if (request.itemNo() != null) {
            adminItems = repository.searchAdminItems(request.itemNo(), request.status(),request.page(), request.size());
        } else {
            adminItems = repository.searchAdminItems(request.categoryId(), request.subcategoryIds(), request.colorIds(),
                    request.foundDay(),
                    request.buildingId(), request.floorId(), request.status(), request.page(), request.size());
        }

        convertImagePathToURL(adminItems);

        AdminItemsPage response = new AdminItemsPage(
                adminItems.getItems().stream()
                        .map(ItemWithImagePath::getAdminItemCard)
                        .toList(),
                adminItems.getPage(),
                adminItems.getSize(),
                adminItems.getTotalElements(),
                adminItems.getTotalPages());

        return response;
    }

    private void checkInputDataConsistency(AdminItemsSearchRequest request) {
        if (request.itemNo() != null && request.itemNo() < 1)
            throw new InvalidRequestException("アイテムナンバーは1以上の値を入力してください");

        if (request.size() != 10 && request.size() != 20 && request.size() != 50 && request.size() != 100)
            throw new InvalidRequestException("表示件数は10・20・50・100を指定してください");

        if (request.itemNo() != null)
            return;

        if (request.buildingId() == null && request.floorId() != null)
            throw new InvalidRequestException("建物を選択してからフロアを選択してください");

        if (request.categoryId() == null
                && request.subcategoryIds() != null
                && !request.subcategoryIds().isEmpty())
            throw new InvalidRequestException("カテゴリを選択してからサブカテゴリを選択してください");

        masters.validateSearchFilters(request.categoryId(), request.subcategoryIds(), request.colorIds(),
                request.buildingId(), request.floorId());
    }

private void convertImagePathToURL(AdminLostItems adminItems) {
    for (ItemWithImagePath item : adminItems.getItems()) {
        URI url = null;
        if (item.getImagePath() != null) {
            url = imageStorageService.getImage(item.getImagePath());
        }
        item.getAdminItemCard().setThumbnailUrl(url);
    }
}
}
