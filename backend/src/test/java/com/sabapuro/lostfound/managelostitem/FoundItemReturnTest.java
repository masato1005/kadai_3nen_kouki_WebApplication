
package com.sabapuro.lostfound.managelostitem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.ReturnRequest;
import com.sabapuro.lostfound.dto.ReturnResponse;
import com.sabapuro.lostfound.mail.NotificationMailService;
import com.sabapuro.lostfound.options.ItemMasterRepository;

class ManageLostItemReturnTest {

    private ManageLostItemRepository repository;
    private PlatformTransactionManager transactionManager;
    private ManageLostItemService service;

    private final Integer itemId = 1;

    private final ReturnRequest validRequest = new ReturnRequest(
            "0000000001",
            "テスト太郎",
            "担当者");

    @BeforeEach
    void setUp() {
        repository = mock(ManageLostItemRepository.class);
        transactionManager = mock(PlatformTransactionManager.class);

        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());

        service = new ManageLostItemService(
                repository,
                mock(ImageStorageService.class),
                transactionManager,
                mock(NotificationMailService.class),
                mock(ItemMasterRepository.class));
    }

    // 返却リクエスト自体がnullの場合、エラーになることを確認する
    @Test
    void rejectsMissingReturnRequest() {
        assertThatThrownBy(() -> service.returnFoundItem(itemId, null))
                .isInstanceOf(InvalidRequestException.class);

        verifyNoInteractions(repository);
    }

    // 返却リクエストの必須項目がnullの場合、エラーになることを確認する
    @Test
    void rejectsMissingRequiredField() {
        ReturnRequest request = new ReturnRequest(
                "0000000001",
                null,
                "担当者");

        assertThatThrownBy(() -> service.returnFoundItem(itemId, request))
                .isInstanceOf(InvalidRequestException.class);

        verifyNoInteractions(repository);
    }

    // 指定された学生IDが学生テーブルに登録されていない場合、エラーになることを確認する
    @Test
    void rejectsUnregisteredStudent() {
        when(repository.getItemStatus(itemId)).thenReturn("保管中");
        when(repository.getStudentId("0000000001")).thenReturn(null);

        assertThatThrownBy(() -> service.returnFoundItem(itemId, validRequest))
                .isInstanceOf(InvalidRequestException.class);

        verify(repository).lockItem(itemId);
        verify(repository).getStudentId("0000000001");
        verify(repository, never()).returnFoundItem(anyInt(), any());
        verify(transactionManager).rollback(any());
    }

    // すでに返却記録が存在する拾得物を、再度返却しようとした場合にエラーになることを確認する
    @Test
    void rejectsDuplicateReturnRecord() {
        when(repository.getItemStatus(itemId)).thenReturn("保管中");
        when(repository.getStudentId("0000000001")).thenReturn("0000000001");
        when(repository.existsReturnRecord(itemId)).thenReturn(true);

        assertThatThrownBy(() -> service.returnFoundItem(itemId, validRequest))
                .isInstanceOf(InvalidStateException.class)
                .hasMessage("この拾得物はすでに返却記録が存在します");

        verify(repository).lockItem(itemId);
        verify(repository).existsReturnRecord(itemId);
        verify(repository, never()).returnFoundItem(anyInt(), any());
        verify(transactionManager).rollback(any());
    }

    // 拾得物が返却可能なステータスではない場合、エラーになることを確認する
    @Test
    void rejectsItemThatCannotBeReturned() {
        when(repository.getItemStatus(itemId)).thenReturn("返却済み");
        when(repository.getStudentId("0000000001")).thenReturn("0000000001");
        when(repository.existsReturnRecord(itemId)).thenReturn(false);

        assertThatThrownBy(() -> service.returnFoundItem(itemId, validRequest))
                .isInstanceOf(InvalidStateException.class)
                .hasMessage("拾得物は現在保管されていないため、返却できません");

        verify(repository).lockItem(itemId);
        verify(repository, never()).returnFoundItem(anyInt(), any());
        verify(transactionManager).rollback(any());
    }

    // 返却可能な拾得物に対して正常に返却処理が実行されることを確認する
    @Test
    void returnsFoundItemSuccessfully() {
        ReturnResponse expectedResponse = mock(ReturnResponse.class);

        when(repository.getItemStatus(itemId)).thenReturn("保管中");
        when(repository.getStudentId("0000000001")).thenReturn("0000000001");
        when(repository.existsReturnRecord(itemId)).thenReturn(false);
        when(repository.returnFoundItem(itemId, validRequest)).thenReturn(expectedResponse);

        ReturnResponse actualResponse = service.returnFoundItem(itemId, validRequest);

        assertThat(actualResponse).isSameAs(expectedResponse);

        verify(repository).lockItem(itemId);
        verify(repository).getItemStatus(itemId);
        verify(repository).getStudentId("0000000001");
        verify(repository).existsReturnRecord(itemId);
        verify(repository).returnFoundItem(itemId, validRequest);
        verify(transactionManager).commit(any());
    }

    // DB操作中に例外が発生した場合、トランザクションがロールバックされることを確認する
    @Test
    void rollsBackWhenDatabaseOperationFails() {
        when(repository.getItemStatus(itemId)).thenReturn("保管中");
        when(repository.getStudentId("0000000001")).thenReturn("0000000001");
        when(repository.existsReturnRecord(itemId)).thenReturn(false);
        when(repository.returnFoundItem(itemId, validRequest))
                .thenThrow(new RuntimeException("DB error"));

        assertThatThrownBy(() -> service.returnFoundItem(itemId, validRequest))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("DB error");

        verify(repository).returnFoundItem(itemId, validRequest);
        verify(transactionManager).rollback(any());
        verify(transactionManager, never()).commit(any());
    }
}
