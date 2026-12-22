
package com.sabapuro.lostfound.lossreport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.*;

import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.LossReportCreateRequest;
import com.sabapuro.lostfound.dto.LossReportCreatedResponse;
import com.sabapuro.lostfound.options.ItemMasterRepository;

class LossReportRegiTest {

    private final LossReportRepository repository = mock(LossReportRepository.class);
    private final ItemMasterRepository masters = mock(ItemMasterRepository.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final SimpleTransactionStatus transaction = new SimpleTransactionStatus();
    private LossReportService service;
    private static final String STUDENT_ID = "student001";
    private LossReportCreatedResponse response;

    @BeforeEach
    void setUp() {
        when(transactions.getTransaction(any(TransactionDefinition.class))).thenReturn(transaction);
        service = new LossReportService(
                repository,
                masters,
                new TransactionTemplate(transactions)
        );

        // ログイン済み学生を設定
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        STUDENT_ID, null
                )
        );
        response = new LossReportCreatedResponse()
                .reportId(1)
                .status(LossReportCreatedResponse.StatusEnum.u);
        when(repository.createLossReport(any(), any()))
                .thenReturn(response);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    // 正常な遺失物登録
    @Test
    void createsLossReportSuccessfully() {
        var request = createRequest();
        var result = service.createLossReport(request);
        assertThat(result).isSameAs(response);
        verify(masters).validateLossReportMasters(
                1, 2, Set.of(1), null, null
        );
        verify(repository).createLossReport(
                request, STUDENT_ID
        );
        verify(transactions).commit(transaction);
    }

    // categoryIdがnullの場合
    @Test
    void rejectsMissingCategoryId() {
        var request = createRequest().categoryId(null);
        assertThatThrownBy(() -> service.createLossReport(request))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, repository, transactions);
    }

    // categoryIdが0以下の場合
    @Test
    void rejectsInvalidCategoryId() {
        var request = createRequest().categoryId(0);
        assertThatThrownBy(() -> service.createLossReport(request))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, repository, transactions);
    }

    // colorIdsにnullが含まれている場合
    @Test
    void rejectsNullColorId() {
        var request = createRequest()
                .colorIds(Set.of(1, 2));
        var colors = new java.util.HashSet<Integer>();
        colors.add(1);
        colors.add(null);
        request.colorIds(colors);
        assertThatThrownBy(() -> service.createLossReport(request))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, repository, transactions);
    }

    // floorIdが指定されているのにbuildingIdがnullの場合
    @Test
    void rejectsFloorWithoutBuilding() {
        var request = createRequest()
                .buildingId(null)
                .floorId(1);
        assertThatThrownBy(() -> service.createLossReport(request))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(masters, repository, transactions);
    }

    // マスタの整合性が不正な場合
    @Test
    void rejectsInvalidMasterSelection() {
        var request = createRequest();
        var error = new InvalidRequestException(
                "invalid master selection"
        );
        doThrow(error).when(masters).validateLossReportMasters(
                1, 2, Set.of(1), null, null
        );
        assertThatThrownBy(() -> service.createLossReport(request))
                .isSameAs(error);
        verify(masters).validateLossReportMasters(
                1, 2, Set.of(1), null, null
        );
        verifyNoInteractions(repository, transactions);
    }

    // 色を1つも選択しない場合
    @Test
    void allowsNoColors() {
        var request = createRequest()
                .colorIds(Set.of());
        service.createLossReport(request);
        verify(masters).validateLossReportMasters(
                1, 2, Set.of(), null, null
        );
        verify(repository).createLossReport(
                request, STUDENT_ID
        );
    }

    // 色を4つ以上選択した場合
    @Test
    void allowsMoreThanThreeColors() {
        var colors = Set.of(1, 2, 3, 4);
        var request = createRequest()
                .colorIds(colors);
        service.createLossReport(request);
        verify(masters).validateLossReportMasters(
                1, 2, colors, null, null
        );
        verify(repository).createLossReport(
                request, STUDENT_ID
        );
    }

    // DB登録に失敗した場合のロールバック
    @Test
    void rollsBackWhenDatabaseRegistrationFails() {
        var request = createRequest();
        var error = new IllegalStateException("DB insert failed");
        doThrow(error).when(repository).createLossReport(
                request, STUDENT_ID
        );
        assertThatThrownBy(() -> service.createLossReport(request))
                .isSameAs(error);
        verify(transactions).rollback(transaction);
        verify(repository).createLossReport(
                request, STUDENT_ID
        );
    }

    // 登録に学生IDが正しく渡されること
    @Test
    void registersWithAuthenticatedStudentId() {
        var request = createRequest();
        service.createLossReport(request);
        verify(repository).createLossReport(
                request, STUDENT_ID
        );
    }

    private LossReportCreateRequest createRequest() {
        return new LossReportCreateRequest()
                .categoryId(1)
                .subcategoryId(2)
                .colorIds(Set.of(1))
                .lostDay(null)
                .buildingId(null)
                .floorId(null)
                .lostPlace(null)
                .memo(null);
    }
}
