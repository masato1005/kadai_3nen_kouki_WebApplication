package com.sabapuro.lostfound.managelostitem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.DisposalsRequest;
import com.sabapuro.lostfound.dto.DisposalsResponse;
import com.sabapuro.lostfound.mail.NotificationMailService;
import com.sabapuro.lostfound.options.ItemMasterRepository;

class FoundItemDisposalsTest {

    private final ImageStorageService storage = mock(ImageStorageService.class);
    private final ManageLostItemRepository repository = mock(ManageLostItemRepository.class);
    private final ItemMasterRepository masters = mock(ItemMasterRepository.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final SimpleTransactionStatus transaction = new SimpleTransactionStatus();

    private ManageLostItemService service;

    @BeforeEach
    void setUp() {
        when(transactions.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(transaction);
        service = new ManageLostItemService(
                repository,
                storage,
                transactions,
                mock(NotificationMailService.class),
                masters
        );
    }

    // 正常な処分確定
    @Test
    void disposesAllScheduledItems() {
        var request = request(1, 2);

        when(repository.getItemStatus(1)).thenReturn("処分予定");
        when(repository.getItemStatus(2)).thenReturn("処分予定");
        var response = new DisposalsResponse(2, Set.of(1, 2));
        when(repository.dispose(request)).thenReturn(response);
        var result = service.disposeItems(request);
        assertThat(result.getUpdatedCount()).isEqualTo(2);
        assertThat(result.getUpdatedItemIds()).containsExactlyInAnyOrder(1, 2);
        verify(transactions).commit(transaction);
        verify(repository).dispose(request);
    }

    // itemIdsが空の場合
    @Test
    void rejectsEmptyItemIds() {
        var request = request();
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(repository);
        verify(transactions, never()).commit(any());
    }

    // 処分予定ではない拾得物が含まれている場合
    @Test
    void rejectsItemThatIsNotScheduledForDisposal() {
        var request = request(1, 2);
        when(repository.getItemStatus(1)).thenReturn("処分予定");
        when(repository.getItemStatus(2)).thenReturn("保管中");
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(InvalidStateException.class);
        verify(repository, never()).dispose(any());
        verify(transactions).rollback(transaction);
        verify(transactions, never()).commit(any());
    }

    // 返却済みの拾得物が含まれている場合
    @Test
    void rejectsReturnedItem() {
        var request = request(1);
        when(repository.getItemStatus(1)).thenReturn("返却済み");
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(InvalidStateException.class);
        verify(repository, never()).dispose(any());
        verify(transactions).rollback(transaction);
    }

    // 処分済みの拾得物が含まれている場合（二重処分）
    @Test
    void rejectsAlreadyDisposedItem() {
        var request = request(1);
        when(repository.getItemStatus(1)).thenReturn("処分済み");
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(InvalidStateException.class);
        verify(repository, never()).dispose(any());
        verify(transactions).rollback(transaction);
    }

    // 存在しない拾得物が含まれている場合
    @Test
    void rejectsNonexistentItem() {
        var request = request(999999);
        when(repository.getItemStatus(999999)).thenReturn(null);
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(RuntimeException.class);
        verify(repository, never()).dispose(any());
        verify(transactions).rollback(transaction);
        verify(transactions, never()).commit(any());
    }

    // 正常な拾得物と処分予定ではない拾得物が混在する場合
    @Test
    void rollsBackWhenOneOfMultipleItemsIsNotScheduledForDisposal() {
        var request = request(1, 2);
        when(repository.getItemStatus(1)).thenReturn("処分予定");
        when(repository.getItemStatus(2)).thenReturn("保管中");
        assertThatThrownBy(() -> service.disposeItems(request))
                .isInstanceOf(InvalidStateException.class);
        verify(repository, never()).dispose(any());
        verify(transactions).rollback(transaction);
        verify(transactions, never()).commit(any());
    }

    // DB更新処理が失敗した場合
    @Test
    void rollsBackWhenDatabaseUpdateFails() {
        var request = request(1, 2);
        when(repository.getItemStatus(1)).thenReturn("処分予定");
        when(repository.getItemStatus(2)).thenReturn("処分予定");
        var error = new IllegalStateException("DB update failed");
        when(repository.dispose(request)).thenThrow(error);
        assertThatThrownBy(() -> service.disposeItems(request))
                .isSameAs(error);
        verify(repository).dispose(request);
        verify(transactions).rollback(transaction);
        verify(transactions, never()).commit(any());
    }

    private DisposalsRequest request(Integer... itemIds) {
        return new DisposalsRequest().itemIds(Set.of(itemIds));
    }
}