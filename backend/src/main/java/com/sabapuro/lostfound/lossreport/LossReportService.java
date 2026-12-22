package com.sabapuro.lostfound.lossreport;

import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.InvalidStateException;
import com.sabapuro.lostfound.dto.ClosureReasonsResponse;
import com.sabapuro.lostfound.dto.LossReportCreateRequest;
import com.sabapuro.lostfound.dto.LossReportCreatedResponse;
import com.sabapuro.lostfound.dto.LossReportDetail;
import com.sabapuro.lostfound.dto.LossReportReplaceRequest;
import com.sabapuro.lostfound.dto.LossReportsPage;
import com.sabapuro.lostfound.dto.NotHeldRelatedCard;
import com.sabapuro.lostfound.dto.PrivateRelatedCard;
import com.sabapuro.lostfound.dto.ReportStatus;
import com.sabapuro.lostfound.dto.SimilarItemsResponse;
import com.sabapuro.lostfound.options.ItemMasterRepository;

@Service
public class LossReportService {
    private final LossReportRepository repository;
    private final ItemMasterRepository masters;
    private final TransactionTemplate transactionTemplate;

    public LossReportService(LossReportRepository repository, ItemMasterRepository masters,
            TransactionTemplate transactionTemplate) {
        this.repository = repository;
        this.masters = masters;
        this.transactionTemplate = transactionTemplate;
    }

    public LossReportCreatedResponse createLossReport(LossReportCreateRequest lossReportCreateRequest) {
        if (lossReportCreateRequest == null)
            throw new InvalidRequestException("データが入っていません");
        checkConsistencyData(lossReportCreateRequest.getCategoryId(), lossReportCreateRequest.getColorIds(),
                lossReportCreateRequest.getBuildingId(), lossReportCreateRequest.getFloorId());

        masters.validateLossReportMasters(lossReportCreateRequest.getCategoryId(),
                lossReportCreateRequest.getSubcategoryId(), lossReportCreateRequest.getColorIds(),
                lossReportCreateRequest.getBuildingId(), lossReportCreateRequest.getFloorId());

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        return registerToDB(lossReportCreateRequest, studentId);
    }

    private void checkConsistencyData(@Nullable Integer categoryId, @Nullable Set<Integer> colorIds,
            @Nullable Integer buildingId, @Nullable Integer floorId) {
        if (categoryId == null || categoryId < 1) {
            throw new InvalidRequestException("カテゴリIDは1以上で指定してください");
        }
        if (colorIds == null || colorIds.stream().anyMatch(id -> id == null)) {
            throw new InvalidRequestException("色IDにnullは指定できません");
        }
        if (floorId != null && buildingId == null) {
            throw new InvalidRequestException("階を指定するには号館が必要です");
        }
    }

    private LossReportCreatedResponse registerToDB(LossReportCreateRequest request, String studentId) {
        LossReportCreatedResponse response = transactionTemplate.execute(status -> {
            return repository.createLossReport(request, studentId);
        });
        return response;
    }

    public LossReportsPage getLossReports(ReportStatus status, Integer page) {
        if (page == null || page < 0)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        return repository.getLossReports(status, page, studentId);
    }

    public ClosureReasonsResponse getClosureReasons() {
        return repository.getClosureReasons();
    }

    public LossReportDetail getLossReport(Integer reportId) {
        if (reportId == null || reportId < 1)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        if (!repository.existsLossReportByStudent(reportId, studentId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);

        return repository.getLossReport(reportId);
    }

    public void closeLossReport(Integer reportId, Integer closeReasonId) {
        if (reportId == null || reportId < 1 || closeReasonId == null || closeReasonId < 1)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        runInTransaction(() -> {
            repository.validateClosureReason(closeReasonId);
            if (repository.closeLossReport(reportId, closeReasonId, studentId)) {
                return;
            }
            if (!repository.existsLossReportByStudent(reportId, studentId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            }
            throw new InvalidStateException("遺失物はすでに捜索終了しているか、別の操作で状態が変更されました");
        });
    }

    public void reopenLossReport(Integer reportId) {
        if (reportId == null || reportId < 1)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        runInTransaction(() -> {
            if (repository.reopenLossReport(reportId, studentId)) {
                return;
            }
            if (!repository.existsLossReportByStudent(reportId, studentId)){
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            }
            throw new InvalidStateException("遺失物はすでに捜索再開しているか、別の操作で状態が変更されました");
        });
    }

    public SimilarItemsResponse getSimilarItems(Integer reportId) {
        if (reportId == null || reportId < 1)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        if (!repository.existsLossReportByStudent(reportId, studentId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);

        SimilarItemsResponse response = repository.getSimilarItems(reportId);
        for (var item : response.getItems()) {
            if (item instanceof PrivateRelatedCard privateCard) {
                privateCard.setCategory(null);
                privateCard.setSubcategory(null);
                privateCard.setColors(null);
                privateCard.setThumbnailImageId(null);
                privateCard.setThumbnailUrl(null);
            } else if (item instanceof NotHeldRelatedCard notHeldCard) {
                notHeldCard.setCategory(null);
                notHeldCard.setSubcategory(null);
                notHeldCard.setColors(null);
                notHeldCard.setThumbnailImageId(null);
                notHeldCard.setThumbnailUrl(null);
            }
        }
        return response;
    }

    public void deleteSimilarItem(Integer reportId, Integer itemId) {
        if (reportId == null || reportId < 1 || itemId == null || itemId < 1)
            throw new InvalidRequestException("必要な項目が入力されていません");

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        if (!repository.existsLossReportByStudent(reportId, studentId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);

        runInTransaction(() -> {
            int deletedCount = repository.deleteSimilarItem(reportId, itemId);
            if(deletedCount == 0)
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        });
    }

    public void replaceLossReport(Integer reportId, LossReportReplaceRequest lossReportReplaceRequest) {
        if (reportId == null || reportId < 1 || lossReportReplaceRequest == null)
            throw new InvalidRequestException("必要な項目が入力されていません");

        checkConsistencyData(lossReportReplaceRequest.getCategoryId(), lossReportReplaceRequest.getColorIds(),
            lossReportReplaceRequest.getBuildingId(), lossReportReplaceRequest.getFloorId());

        masters.validateLossReportMasters(lossReportReplaceRequest.getCategoryId(),
                lossReportReplaceRequest.getSubcategoryId(), lossReportReplaceRequest.getColorIds(),
                lossReportReplaceRequest.getBuildingId(), lossReportReplaceRequest.getFloorId());

        String studentId = SecurityContextHolder.getContext().getAuthentication().getName();

        runInTransaction(() -> {
            repository.lockLossReport(reportId);

            if (!repository.existsLossReportByStudent(reportId, studentId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            }

            if(!repository.isLossReportSearching(reportId)){
                throw new InvalidStateException("捜索終了済みのため編集できません");
            }

            int updatedCount = repository.replaceLossReport(reportId, lossReportReplaceRequest);

            if(updatedCount == 0){
                throw new InvalidStateException("終了処理と競合したため編集できません");
            }
        });
    }

    private void runInTransaction(Runnable action) {
        transactionTemplate.executeWithoutResult(status -> action.run());
    }

}
