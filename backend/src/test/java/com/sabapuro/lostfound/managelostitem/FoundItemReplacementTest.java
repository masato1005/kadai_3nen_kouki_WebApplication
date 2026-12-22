package com.sabapuro.lostfound.managelostitem;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.ItemStatus;
import com.sabapuro.lostfound.mail.NotificationMailService;
import com.sabapuro.lostfound.options.ItemMasterRepository;

class FoundItemReplacementTest {
    private final ImageStorageService storage = mock(ImageStorageService.class);
    private final ManageLostItemRepository repository = mock(ManageLostItemRepository.class);
    private final ItemMasterRepository masters = mock(ItemMasterRepository.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final SimpleTransactionStatus transaction = new SimpleTransactionStatus();
    private ManageLostItemService service;

    @BeforeEach
    void setUp() {
        when(transactions.getTransaction(any(TransactionDefinition.class))).thenReturn(transaction);
        when(storage.saveImages(anyList())).thenReturn(List.of("new"));
        when(repository.getImagePath(1,Set.of(1))).thenReturn(List.of("old"));
        when(repository.countImages(1)).thenReturn(2);
        when(repository.getItemStatus(1)).thenReturn("保管中");
        service = new ManageLostItemService(repository, storage, transactions,
                mock(NotificationMailService.class), masters);
    }

    @Test
    void rejectsInvalidMasterSelectionBeforePreparingImages() {
        var data = replacement();
        var error = new InvalidRequestException("invalid selection");
        doThrow(error).when(masters).validateReplacement(data);
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of())).isSameAs(error);
        verifyNoInteractions(storage, repository, transactions);
    }

    @Test
    void rejectsMissingRequiredDataBeforePreparingImages() {
        var data = replacement().categoryId(null);
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of()))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, storage, repository, transactions);
    }

    @Test
    void rejectsMoreThanThreeUploads() {
        var image = new MockMultipartFile("newImages", new byte[]{1});
        assertThatThrownBy(() -> service.replaceFoundItem(1, replacement(), List.of(image, image, image, image)))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, storage, repository, transactions);
    }

    @Test
    void deletesOldImagesAfterCommitAndIgnoresDeletionFailure() {
        var data = replacement();
        doThrow(new IllegalStateException("storage unavailable")).when(storage).deleteImages(List.of("old"));
        service.replaceFoundItem(1, data, null);
        var order = inOrder(storage, repository, transactions);
        order.verify(storage).prepareImages(List.of());
        order.verify(storage).saveImages(anyList());
        order.verify(transactions).getTransaction(any(TransactionDefinition.class));
        order.verify(repository).getImagePath(1,Set.of(1));
        order.verify(repository).replaceItem(1, data, List.of("new"));
        order.verify(transactions).commit(transaction);
        order.verify(storage).deleteImages(List.of("old"));
    }

    @Test
    void rollsBackAndDeletesNewImagesWhenPathLookupFails() {
        var error = new UnsupportedOperationException("Unimplemented method 'getImagePath'");
        when(repository.getImagePath(1,Set.of(1))).thenThrow(error);
        assertThatThrownBy(() -> service.replaceFoundItem(1, replacement(), List.of())).isSameAs(error);
        verify(transactions).rollback(transaction);
        verify(storage).deleteImages(List.of("new"));
        verify(repository, never()).replaceItem(any(), any(), anyList());
        verify(storage, never()).deleteImages(List.of("old"));
    }

    @Test
    void preservesUpdateFailureWhenCompensationAlsoFails() {
        var data = replacement();
        var error = new UnsupportedOperationException("Unimplemented method 'replaceItem'");
        var cleanupError = new IllegalStateException("storage unavailable");
        doThrow(error).when(repository).replaceItem(1, data, List.of("new"));
        doThrow(cleanupError).when(storage).deleteImages(List.of("new"));
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of()))
                .isSameAs(error).hasSuppressedException(cleanupError);
        verify(transactions).rollback(transaction);
        verify(storage, never()).deleteImages(List.of("old"));
    }

    // @Test
    // void repositoryUpdateMethodsRemainUnimplemented() {
    //     var realRepository = new ManageLostItemRepository(mock(JdbcClient.class));
    //     assertThatThrownBy(() -> realRepository.getImagePath(1,Set.of(1)))
    //             .isInstanceOf(UnsupportedOperationException.class)
    //             .hasMessage("Unimplemented method 'getImagePath'");
    //     assertThatThrownBy(() -> realRepository.replaceItem(1, replacement(), List.of()))
    //             .isInstanceOf(UnsupportedOperationException.class)
    //             .hasMessage("Unimplemented method 'replaceItem'");
    // }

    // 削除対象の画像が別の拾得物に所属している場合
    @Test
    void rejectsImageThatDoesNotBelongToTargetItem() {
        var data = replacement().removedImageIds(Set.of(99));
        when(repository.getImagePath(1, Set.of(99))).thenReturn(List.of());
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of()))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("削除対象の写真が存在しないか、対象の拾得物に属していません。");
        verify(repository, never()).replaceItem(any(), any(), anyList());
        verify(transactions).rollback(transaction);
        verify(storage).deleteImages(List.of("new"));
    }

    // 編集後の写真が0枚になる場合
    @Test
    void rejectsReplacementWhenFinalImageCountIsZero() {
        var data = replacement().removedImageIds(Set.of(1, 2));
        when(repository.getImagePath(1, Set.of(1, 2)))
                .thenReturn(List.of("old1", "old2"));
        when(storage.saveImages(anyList())).thenReturn(List.of());
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of()))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("写真を1枚以上追加してください。");
        verify(repository, never()).replaceItem(any(), any(), anyList());
        verify(transactions).rollback(transaction);
    }

    // 編集後の写真が4枚以上になる場合
    @Test
    void rejectsReplacementWhenFinalImageCountExceedsThree() {
        var data = replacement().removedImageIds(Set.of());
        when(repository.getImagePath(1, Set.of()))
                .thenReturn(List.of());
        when(storage.saveImages(anyList()))
                .thenReturn(List.of("new1", "new2"));
        var image1 = new MockMultipartFile(
                "newImages", "image1.png", "image/png", new byte[]{1}
        );
        var image2 = new MockMultipartFile(
                "newImages", "image2.png", "image/png", new byte[]{2}
        );
        assertThatThrownBy(() ->
                service.replaceFoundItem(1, data, List.of(image1, image2)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("写真は3枚まで登録できます。");
        verify(repository, never()).replaceItem(any(), any(), anyList());
        verify(transactions).rollback(transaction);
    }

    // 許可されていないステータス変更を行った場合
    @Test
    void rejectsForbiddenStatusTransition() {
        var data = replacement().itemStatus(ItemStatus.fromValue("処分済み"));
        when(repository.getItemStatus(1)).thenReturn("保管中");
        assertThatThrownBy(() -> service.replaceFoundItem(1, data, List.of()))
                .isInstanceOf(InvalidStateException.class)
                .hasMessage("このステータスへの変更はできません");
        verify(repository, never()).getImagePath(any(), any());
        verify(repository, never()).replaceItem(any(), any(), anyList());
        verify(transactions).rollback(transaction);
    }

    // DB更新処理が失敗した場合のロールバック
    @Test
    void rollsBackAndDeletesNewImagesWhenUpdateFails() {
        var data = replacement();
        var error = new IllegalStateException("DB update failed");
        doThrow(error).when(repository)
                .replaceItem(1, data, List.of("new"));
        assertThatThrownBy(() ->
                service.replaceFoundItem(1, data, List.of()))
                .isSameAs(error);
        verify(transactions).rollback(transaction);
        verify(storage).deleteImages(List.of("new"));
        verify(storage, never()).deleteImages(List.of("old"));
    }


    private FoundItemReplaceData replacement() {
        return new FoundItemReplaceData(1, null, Set.of(), LocalDate.of(2026, 11, 10), null, 1, null, null,
                false, ItemStatus.fromValue("保管中"), Set.of(1));
    }
}
