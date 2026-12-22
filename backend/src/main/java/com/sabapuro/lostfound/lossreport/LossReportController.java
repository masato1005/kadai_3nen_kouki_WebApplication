package com.sabapuro.lostfound.lossreport;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Controller;

import com.sabapuro.lostfound.api.SearchingItemApi;
import com.sabapuro.lostfound.dto.CloseReportRequest;
import com.sabapuro.lostfound.dto.ClosureReasonsResponse;
import com.sabapuro.lostfound.dto.LossReportCreateRequest;
import com.sabapuro.lostfound.dto.LossReportCreatedResponse;
import com.sabapuro.lostfound.dto.LossReportDetail;
import com.sabapuro.lostfound.dto.LossReportReplaceRequest;
import com.sabapuro.lostfound.dto.LossReportsPage;
import com.sabapuro.lostfound.dto.ReportStatus;
import com.sabapuro.lostfound.dto.SimilarItemsResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;

@Controller
public class LossReportController implements SearchingItemApi {
    private final LossReportService service;

    public LossReportController(LossReportService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<Void> closeLossReport(@Min(1) Integer reportId,
            @Valid CloseReportRequest closeReportRequest) {
        service.closeLossReport(reportId, closeReportRequest.getClosureReasonId());
        return ResponseEntity.status(204).cacheControl(CacheControl.noStore()).build();
    }

    @Override
    public ResponseEntity<LossReportCreatedResponse> createLossReport(
            @Valid LossReportCreateRequest lossReportCreateRequest) {
        return ResponseEntity.status(201).cacheControl(CacheControl.noStore())
                .body(service.createLossReport(lossReportCreateRequest));
    }

    @Override
    public ResponseEntity<Void> deleteSimilarItem(@Min(1) Integer reportId, @Min(1) Integer itemId) {
        service.deleteSimilarItem(reportId, itemId);
        return ResponseEntity.status(204).cacheControl(CacheControl.noStore()).build();
    }

    @Override
    public ResponseEntity<ClosureReasonsResponse> getClosureReasons() {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore()).body(service.getClosureReasons());
    }

    @Override
    public ResponseEntity<LossReportDetail> getLossReport(@Min(1) Integer reportId) {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore()).body(service.getLossReport(reportId));
    }

    @Override
    public ResponseEntity<LossReportsPage> getLossReports(@Nullable @Valid ReportStatus status,
            @Min(0) @Valid Integer page) {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore())
                .body(service.getLossReports(status, page));
    }

    @Override
    public ResponseEntity<SimilarItemsResponse> getSimilarItems(@Min(1) Integer reportId) {
        return ResponseEntity.status(200).cacheControl(CacheControl.noStore()).body(service.getSimilarItems(reportId));
    }

    @Override
    public ResponseEntity<Void> reopenLossReport(@Min(1) Integer reportId) {
        service.reopenLossReport(reportId);
        return ResponseEntity.status(204).cacheControl(CacheControl.noStore()).build();
    }

    @Override
    public ResponseEntity<Void> replaceLossReport(@Min(1) Integer reportId,
            @Valid LossReportReplaceRequest lossReportReplaceRequest) {
        service.replaceLossReport(reportId, lossReportReplaceRequest);
        return ResponseEntity.status(204).cacheControl(CacheControl.noStore()).build();
    }

}
