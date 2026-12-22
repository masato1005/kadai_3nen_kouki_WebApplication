
package com.sabapuro.lostfound.lossreport;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.function.Consumer;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.dto.LossReportReplaceRequest;
import com.sabapuro.lostfound.options.ItemMasterRepository;

@ExtendWith(MockitoExtension.class)
class LossReportReplaceTest {

    @Mock
    private LossReportRepository repository;

    @Mock
    private ItemMasterRepository masters;

    @Mock
    private TransactionTemplate transactionTemplate;

    @InjectMocks
    private LossReportService service;

    private static final Integer REPORT_ID = 1;
    private static final String STUDENT_ID = "student001";

    @BeforeEach
    void setUp() {
        // ログイン中の学生を設定
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        STUDENT_ID,
                        "password"
                )
        );

        // トランザクション内の処理を実行する
        lenient().doAnswer(invocation -> {
            Consumer<TransactionStatus> action =
                    invocation.getArgument(0);

            action.accept(mock(TransactionStatus.class));
            return null;

        }).when(transactionTemplate).executeWithoutResult(any());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    // 正常な編集リクエスト
    private LossReportReplaceRequest createValidRequest() {
        return new LossReportReplaceRequest(
                1,
                1,
                Set.of(1, 2),
                LocalDate.of(2026, 11, 20),
                1,
                1,
                "図書館",
                "黒い財布をなくしました"
        );
    }

    // 本人の遺失物届として設定
    private void setOwnerExists() {
        when(repository.existsLossReportByStudent(
                REPORT_ID,
                STUDENT_ID
        )).thenReturn(true);
    }

    // 捜索中として設定
    private void setSearching() {
        when(repository.isLossReportSearching(REPORT_ID))
                .thenReturn(true);
    }

    // 正常系：遺失物届を編集できる
    @Test
    void replaceLossReport成功() {
        LossReportReplaceRequest request = createValidRequest();

        setOwnerExists();
        setSearching();

        when(repository.replaceLossReport(REPORT_ID, request))
                .thenReturn(1);

        assertDoesNotThrow(() ->
                service.replaceLossReport(REPORT_ID, request)
        );

        verify(repository).lockLossReport(REPORT_ID);

        verify(repository).existsLossReportByStudent(
                REPORT_ID,
                STUDENT_ID
        );

        verify(masters).validateLossReportMasters(
                request.getCategoryId(),
                request.getSubcategoryId(),
                request.getColorIds(),
                request.getBuildingId(),
                request.getFloorId()
        );

        verify(repository).replaceLossReport(REPORT_ID, request);
    }

    // 400：遺失物届IDがnull
    @Test
    void replaceLossReport遺失物届IDがnull() {
        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(null, createValidRequest())
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：遺失物届IDが1未満
    @Test
    void replaceLossReport遺失物届IDが不正() {
        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(0, createValidRequest())
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：リクエストがnull
    @Test
    void replaceLossReportリクエストがnull() {
        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, null)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：カテゴリIDがnull
    @Test
    void replaceLossReportカテゴリIDがnull() {
        LossReportReplaceRequest request = createValidRequest();
        request.setCategoryId(null);

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：カテゴリIDが1未満
    @Test
    void replaceLossReportカテゴリIDが不正() {
        LossReportReplaceRequest request = createValidRequest();
        request.setCategoryId(0);

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：色IDのSetがnull
    @Test
    void replaceLossReport色IDがnull() {
        LossReportReplaceRequest request = createValidRequest();
        request.setColorIds(null);

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：色IDの中にnullが含まれている
    @Test
    void replaceLossReport色IDにnullが含まれる() {
        LossReportReplaceRequest request = createValidRequest();

        Set<Integer> colorIds = new LinkedHashSet<>();
        colorIds.add(1);
        colorIds.add(null);

        request.setColorIds(colorIds);

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：階が指定されているのに号館がnull
    @Test
    void replaceLossReport号館なしで階を指定() {
        LossReportReplaceRequest request = createValidRequest();
        request.setBuildingId(null);
        request.setFloorId(1);

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verifyNoInteractions(masters);
    }

    // 400：関連マスタの検証エラー
    @Test
    void replaceLossReport関連マスタが不正() {
        LossReportReplaceRequest request = createValidRequest();

        doThrow(new InvalidRequestException("関連マスタが不正です"))
                .when(masters).validateLossReportMasters(
                        any(),
                        any(),
                        any(),
                        any(),
                        any()
                );

        assertThrows(
                InvalidRequestException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verifyNoInteractions(repository);
        verify(masters).validateLossReportMasters(
                request.getCategoryId(),
                request.getSubcategoryId(),
                request.getColorIds(),
                request.getBuildingId(),
                request.getFloorId()
        );
    }

    // 404：本人の遺失物届ではない
    @Test
    void replaceLossReport他人の遺失物届() {
        LossReportReplaceRequest request = createValidRequest();

        when(repository.existsLossReportByStudent(
                REPORT_ID,
                STUDENT_ID
        )).thenReturn(false);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        assertEquals(
                HttpStatus.NOT_FOUND,
                exception.getStatusCode()
        );

        verify(repository, never()).replaceLossReport(any(), any());
    }

    // 404：遺失物届が存在しない
    @Test
    void replaceLossReport遺失物届が存在しない() {
        LossReportReplaceRequest request = createValidRequest();

        doThrow(new ResponseStatusException(HttpStatus.NOT_FOUND))
                .when(repository).lockLossReport(REPORT_ID);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        assertEquals(
                HttpStatus.NOT_FOUND,
                exception.getStatusCode()
        );

        verify(repository, never())
                .existsLossReportByStudent(any(), any());
    }

    // 409：すでに捜索終了している
    @Test
    void replaceLossReport捜索終了済み() {
        LossReportReplaceRequest request = createValidRequest();

        setOwnerExists();

        when(repository.isLossReportSearching(REPORT_ID))
                .thenReturn(false);

        assertThrows(
                InvalidStateException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );

        verify(repository, never()).replaceLossReport(any(), any());
    }

    // 409：更新件数が0件（終了処理との競合）
    @Test
    void replaceLossReport更新時に競合() {
        LossReportReplaceRequest request = createValidRequest();

        setOwnerExists();
        setSearching();

        when(repository.replaceLossReport(REPORT_ID, request))
                .thenReturn(0);

        assertThrows(
                InvalidStateException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );
    }

    // 500：DBなどで想定外の例外が発生
    @Test
    void replaceLossReport想定外の例外() {
        LossReportReplaceRequest request = createValidRequest();

        setOwnerExists();
        setSearching();

        when(repository.replaceLossReport(REPORT_ID, request))
                .thenThrow(new RuntimeException("DB connection error"));

        assertThrows(
                RuntimeException.class,
                () -> service.replaceLossReport(REPORT_ID, request)
        );
    }
}
