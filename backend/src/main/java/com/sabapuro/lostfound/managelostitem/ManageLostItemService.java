package com.sabapuro.lostfound.managelostitem;

import java.io.IOException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.HashSet;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.sabapuro.lostfound.mail.NotificationMailService;
import com.sabapuro.lostfound.options.ItemMasterRepository;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.DisposalCandidatesResponse;
import com.sabapuro.lostfound.dto.DisposalsRequest;
import com.sabapuro.lostfound.dto.DisposalsResponse;
import com.sabapuro.lostfound.dto.FoundItemCreateData;
import com.sabapuro.lostfound.dto.FoundItemCreatedResponse;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.ReturnRequest;
import com.sabapuro.lostfound.dto.ReturnResponse;

@Service
public class ManageLostItemService {
    private static final Logger log = LoggerFactory.getLogger(ManageLostItemService.class);
    private final NotificationMailService mailService;
    private final ManageLostItemRepository repository;
    private final ImageStorageService storage;
    private final TransactionTemplate transactionTemplate;
    private final ItemMasterRepository masters;

    record ResponseAndSimilarData(FoundItemCreatedResponse response, List<SimilarData> similarDatas) {
    }

    public ManageLostItemService(ManageLostItemRepository repository, ImageStorageService storage,
            PlatformTransactionManager transactionManager, NotificationMailService mailService,
            ItemMasterRepository masters) {
        this.mailService = mailService;
        this.repository = repository;
        this.storage = storage;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.masters = masters;
    }

    public FoundItemCreatedResponse addLostItem(FoundItemCreateData lostItemData, List<MultipartFile> images) {
        validateImageCount(images == null ? 0 : images.size());

        checkNullCreateData(lostItemData);

        masters.validateRegistration(lostItemData);

        List<ImageStorageService.PreparedImage> preparedImages = storage.prepareImages(images);
        List<String> imagePaths = storage.saveImages(preparedImages);

        ResponseAndSimilarData responseAndData = registerToDB(lostItemData, imagePaths);

        sendSimilarMails(responseAndData.similarDatas, lostItemData.getIsPublic(), preparedImages.getFirst());

        return responseAndData.response;
    }

    private void validateImageCount(int count) {
        if (count == 0) {
            throw new InvalidRequestException("写真を1枚以上追加してください。");
        }
        validateMaximumImageCount(count);
    }

    private void validateMaximumImageCount(int count) {
        if (count > 3) {
            throw new InvalidRequestException("写真は3枚まで登録できます。");
        }
    }

    // 拾得物データの整合性チェック
    private void checkNullCreateData(FoundItemCreateData lostItemData) {
        if (lostItemData.getCategoryId() == null || lostItemData.getFoundDay() == null
                || lostItemData.getBuildingId() == null || lostItemData.getColorIds() == null
                || lostItemData.getIsPublic() == null) {
            throw new InvalidRequestException("不足している項目があります");
        }
    }

    // DB登録
    private ResponseAndSimilarData registerToDB(FoundItemCreateData lostItemData, List<String> imagePaths) {
        try {
            ResponseAndSimilarData responseAndData = transactionTemplate.execute(status -> {
                FoundItemCreatedResponse createdResponse = repository.addLostItem(lostItemData, imagePaths);
                ResponseAndSimilarData transactoinResponse = new ResponseAndSimilarData(
                        createdResponse,
                        repository.checkSimilarItem(createdResponse.getItemId(), lostItemData.getCategoryId(),
                                lostItemData.getSubcategoryId(), new ArrayList<>(lostItemData.getColorIds())));
                return transactoinResponse;
            });
            return responseAndData;
        } catch (RuntimeException e) {
            try {
                storage.deleteImages(imagePaths);
            } catch (RuntimeException cleanupError) {
                e.addSuppressed(cleanupError);
                log.error("新画像の補償削除失敗: errorType={}", cleanupError.getClass().getSimpleName());
            }
            throw e;
        }
    }

    // メール送信
    private void sendSimilarMails(List<SimilarData> similarDatas, boolean isPublic,
            ImageStorageService.PreparedImage firstImage) {
        byte[] thumbnail = null;
        if (isPublic && !similarDatas.isEmpty()) {
            try {
                thumbnail = storage.createMailThumbnail(firstImage);
            } catch (IOException | RuntimeException e) {
                log.warn("類似物通知の写真生成失敗: errorType={}", e.getClass().getSimpleName());
            }
        }
        for (SimilarData similarData : similarDatas) {
            try {
                mailService.sendSimilarItem(similarData, isPublic, thumbnail);
            } catch (Exception e) {
                log.error("類似物通知の送信失敗: errorType={}", e.getClass().getSimpleName());
            }
        }
    }

    public void replaceFoundItem(Integer itemId, FoundItemReplaceData data, List<MultipartFile> newImages) {
        List<MultipartFile> uploads = newImages == null ? List.of() : newImages;
        validateMaximumImageCount(uploads.size());

        checkNullReplaceData(data);

        masters.validateReplacement(data);

        List<String> imagePaths = storage.saveImages(storage.prepareImages(uploads));

        List<String> deleteImagePaths = replaceToDB(itemId, data, imagePaths);

        try {
            storage.deleteImages(deleteImagePaths);
        } catch (RuntimeException cleanupError) {
            log.error("旧画像の削除失敗: errorType={}", cleanupError.getClass().getSimpleName());
        }
    }

    private void checkNullReplaceData(FoundItemReplaceData lostItemData) {
        if (lostItemData.getCategoryId() == null || lostItemData.getFoundDay() == null
                || lostItemData.getBuildingId() == null || lostItemData.getColorIds() == null
                || lostItemData.getIsPublic() == null || lostItemData.getRemovedImageIds() == null
                || lostItemData.getItemStatus() == null) {
            throw new InvalidRequestException("不足している項目があります");
        }
    }

    private List<String> replaceToDB(Integer itemId, FoundItemReplaceData data, List<String> imagePaths) {
        try {
            List<String> deleteImagePaths = transactionTemplate.execute(status -> {
                repository.lockItem(itemId);
                String currentStatus = repository.getItemStatus(itemId);
                String newStatus = data.getItemStatus().getValue();
                if (!currentStatus.equals(newStatus) && (newStatus.equals("返却済み") || newStatus.equals("処分済み"))) {
                    throw new InvalidStateException("このステータスへの変更はできません");
                }

                List<String> removedPaths = repository.getImagePath(itemId, data.getRemovedImageIds());
                if (removedPaths.size() != data.getRemovedImageIds().size()) {
                    throw new InvalidRequestException("削除対象の写真が存在しないか、対象の拾得物に属していません。");
                }
                validateImageCount(repository.countImages(itemId) - removedPaths.size() + imagePaths.size());

                repository.replaceItem(itemId, data, imagePaths);
                return removedPaths;
            });
            return deleteImagePaths;
        } catch (RuntimeException e) {
            try {
                storage.deleteImages(imagePaths);
            } catch (RuntimeException cleanupError) {
                e.addSuppressed(cleanupError);
                log.error("新画像の補償削除失敗: errorType={}", cleanupError.getClass().getSimpleName());
            }
            throw e;
        }
    }

    public ReturnResponse returnFoundItem(Integer itemId, ReturnRequest returnRequest) {
        checkConsistencyReturnData(itemId, returnRequest);

        ReturnResponse response = returnItem(itemId, returnRequest);

        return response;
    }

    private void checkConsistencyReturnData(Integer itemId, ReturnRequest returnRequest) {
        if (itemId == null || returnRequest == null || returnRequest.getHandler() == null
                || returnRequest.getReceiverStudentId() == null || returnRequest.getReceiverStudentName() == null) {
            throw new InvalidRequestException("不足している項目があります");
        }

        if (itemId < 1 || returnRequest.getHandler().equals("")
                || returnRequest.getReceiverStudentId().equals("") || returnRequest.getReceiverStudentName().equals(""))
            throw new InvalidRequestException("入力内容が正しくありません");
    }

    private ReturnResponse returnItem(Integer itemId, ReturnRequest returnRequest) {
        return transactionTemplate.execute(status -> {
            repository.lockItem(itemId);

            String itemStatus = repository.getItemStatus(itemId);
            if (repository.getStudentId(returnRequest.getReceiverStudentId()) == null) {
                throw new InvalidRequestException("学生が存在しません");
            }

            if (repository.existsReturnRecord(itemId)) {
                throw new InvalidStateException("この拾得物はすでに返却記録が存在します");
            }

            if (!itemStatus.equals("保管中") && !itemStatus.equals("処分予定")) {
                throw new InvalidStateException("拾得物は現在保管されていないため、返却できません");
            }

            return repository.returnFoundItem(itemId, returnRequest);
        });
    }

    public DisposalCandidatesResponse getDisposalCandidates(String sort) {
        if (!(sort.equals("itemNoDesc") || sort.equals("itemNoAsc")))
            throw new InvalidRequestException("並び替えで不正なリクエストが選択されています");
        DisposalCandidatesResponse response = repository.getDisposalCandidates(sort);

        return response;
    }

    public DisposalsResponse disposeItems(DisposalsRequest disposalsRequest) {
        checkConsistencyDisposeItemsData(disposalsRequest);

        DisposalsResponse response = disposeFromDB(disposalsRequest);

        return response;
    }

    private void checkConsistencyDisposeItemsData(DisposalsRequest disposalsRequest) {
        if (disposalsRequest == null || disposalsRequest.getItemIds() == null
                || disposalsRequest.getItemIds().size() < 1)
            throw new InvalidRequestException("必要なパラメータが送信されていません");
    }

    private DisposalsResponse disposeFromDB(DisposalsRequest disposalsRequest) {
        DisposalsResponse response = transactionTemplate.execute(status -> {
            Set<Integer> disposeItems = disposalsRequest.getItemIds();
            for (Integer disposeItem : disposeItems.stream().sorted().toList()) {
                repository.lockItem(disposeItem);
            }
            checkScheduledDispose(disposeItems);

            DisposalsResponse transactionResponse = repository.dispose(disposalsRequest);

            Set<Integer> updatedItemIds = new HashSet<>(transactionResponse.getUpdatedItemIds());
            if (!disposeItems.equals(updatedItemIds)) {
                throw new InvalidStateException(
                        "処分対象の状態が変更されたため、処分を確定できません");
            }

            return transactionResponse;
        });

        return response;
    }

    private void checkScheduledDispose(Set<Integer> disposeItems) {
        for (Integer itemId : disposeItems) {
            String itemStatus = repository.getItemStatus(itemId);
            if (!itemStatus.equals("処分予定")) {
                throw new InvalidStateException("処分予定でない拾得物が選択されています");
            }
        }
    }

    public void checkAndMarkDisposable(LocalDate today) {
        repository.markDisposalCandidates(today.minusDays(90));
    }

}
