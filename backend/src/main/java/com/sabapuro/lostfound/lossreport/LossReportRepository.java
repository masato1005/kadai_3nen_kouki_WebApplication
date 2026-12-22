package com.sabapuro.lostfound.lossreport;

import java.util.List;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.LinkedHashSet;
import java.time.LocalDate;
import java.net.URI;
import java.sql.SQLException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.ClosureReasonOption;
import com.sabapuro.lostfound.dto.ClosureReasonsResponse;
import com.sabapuro.lostfound.dto.LossReportCreateRequest;
import com.sabapuro.lostfound.dto.LossReportCreatedResponse;
import com.sabapuro.lostfound.dto.LossReportDetail;
import com.sabapuro.lostfound.dto.LossReportReplaceRequest;
import com.sabapuro.lostfound.dto.LossReportsPage;
import com.sabapuro.lostfound.dto.ReportStatus;
import com.sabapuro.lostfound.dto.SimilarItemsResponse;
import com.sabapuro.lostfound.dto.LossReportCard;
import com.sabapuro.lostfound.dto.RelatedItemCard;
import com.sabapuro.lostfound.dto.PublicRelatedCard;
import com.sabapuro.lostfound.dto.PrivateRelatedCard;
import com.sabapuro.lostfound.dto.NotHeldRelatedCard;

@Repository
public class LossReportRepository {
    private final JdbcClient jdbc;
    private final ImageStorageService imageStorageService;

    public LossReportRepository(JdbcClient jdbc, ImageStorageService imageStorageService) {
        this.jdbc = jdbc;
        this.imageStorageService = imageStorageService;
    }

    public LossReportCreatedResponse createLossReport(LossReportCreateRequest lossReportCreateRequest, String studentId) {
        LossReportCreatedResponse response = jdbc.sql("""
            INSERT INTO loss_reports (
                student_id,
                category_id,
                subcategory_id,
                building_id,
                floor_id,
                lost_place,
                lost_day,
                memo
            )
            VALUES (
                :studentId,
                :categoryId,
                :subcategoryId,
                :buildingId,
                :floorId,
                :lostPlace,
                :lostDay,
                :memo
            )
            RETURNING id, status
        """)
        .param("studentId", studentId)
        .param("categoryId", lossReportCreateRequest.getCategoryId())
        .param("subcategoryId", lossReportCreateRequest.getSubcategoryId())
        .param("buildingId", lossReportCreateRequest.getBuildingId())
        .param("floorId", lossReportCreateRequest.getFloorId())
        .param("lostPlace", lossReportCreateRequest.getLostPlace())
        .param("lostDay", lossReportCreateRequest.getLostDay())
        .param("memo", lossReportCreateRequest.getMemo())
        .query((rs, rowNum) -> new LossReportCreatedResponse(
            rs.getObject("id", Integer.class),
            LossReportCreatedResponse.StatusEnum.fromValue(
                rs.getString("status")
            )
        ))
        .single();

        replaceLossReportColors(response.getReportId(),lossReportCreateRequest.getColorIds());

        return response;
    }


    public LossReportsPage getLossReports(ReportStatus status, Integer page, String studentId) {
        int size = 12;
        int currentPage = page == null ? 0 : page;
        long offset = (long) currentPage * size;
        String statusValue = status == null ? null : status.getValue();

        // 総件数を取得
        Long totalElements = jdbc.sql("""
            SELECT COUNT(*)
            FROM loss_reports lr
            WHERE lr.student_id = :studentId
            AND (
                CAST(:status AS VARCHAR) IS NULL
                OR lr.status = :status
            )
            """)
            .param("studentId", studentId)
            .param("status", statusValue)
            .query(Long.class)
            .single();

        // 遺失物届一覧を取得
        List<LossReportCard> lossReports = jdbc.sql("""
            SELECT
                lr.id AS report_id,
                c.name AS category,
                sc.name AS subcategory,
                b.name AS building_name,
                f.name AS floor_name,
                lr.status,
                lr.created_at,
                ARRAY(
                    SELECT col.name
                    FROM loss_report_colors lrc
                    INNER JOIN colors col ON col.id = lrc.color_id
                    WHERE lrc.loss_report_id = lr.id
                    ORDER BY col.name
                ) AS colors,
                (
                    SELECT COUNT(*)
                    FROM similar_lost_items sli
                    WHERE sli.loss_report_id = lr.id
                ) AS similar_count
            FROM loss_reports lr
            INNER JOIN categories c ON c.id = lr.category_id
            LEFT JOIN subcategories sc ON sc.id = lr.subcategory_id AND sc.category_id = lr.category_id
            LEFT JOIN buildings b ON b.id = lr.building_id
            LEFT JOIN floors f ON f.id = lr.floor_id AND f.building_id = lr.building_id
            WHERE lr.student_id = :studentId
            AND (
                CAST(:status AS VARCHAR) IS NULL
                OR lr.status = :status
            )
            ORDER BY lr.created_at DESC, lr.id DESC
            LIMIT :size
            OFFSET :offset
            """)
            .param("studentId", studentId)
            .param("status", statusValue)
            .param("size", size)
            .param("offset", offset)
            .query((rs, rowNum) -> {
                LossReportCard card = new LossReportCard();
                card.setReportId(rs.getInt("report_id"));
                card.setCategory(rs.getString("category"));
                card.setSubcategory(rs.getString("subcategory"));
                card.setBuildingName(rs.getString("building_name"));
                card.setFloorName(rs.getString("floor_name"));
                card.setStatus(ReportStatus.fromValue(rs.getString("status")));
                card.setCreatedAt(rs.getObject("created_at", OffsetDateTime.class));
                card.setColors(getColorNames(rs.getArray("colors")));
                card.setSimilarCount(rs.getInt("similar_count"));
                return card;
            })
            .list();

        int totalPages = (int) ((totalElements + size - 1) / size);

        return new LossReportsPage(
                lossReports,
                currentPage,
                LossReportsPage.SizeEnum.NUMBER_12,
                totalElements,
                totalPages
        );

    }

    public ClosureReasonsResponse getClosureReasons() {
        List<ClosureReasonOption> options = jdbc.sql("""
                SELECT id, reason AS name
                FROM closure_reasons
                """)
                .query((rs, row) -> {
                    ClosureReasonOption option = new ClosureReasonOption(rs.getObject("id", Integer.class),
                            rs.getObject("name", String.class));
                    return option;
                })
                .list();
        return new ClosureReasonsResponse(options);
    }

    public LossReportDetail getLossReport(Integer reportId) {
        return jdbc.sql("""
            SELECT
                lr.id AS report_id,
                lr.category_id,
                lr.subcategory_id,
                ARRAY(
                    SELECT lrc.color_id
                    FROM loss_report_colors lrc
                    WHERE lrc.loss_report_id = lr.id
                    ORDER BY lrc.color_id
                ) AS color_ids,
                lr.lost_day,
                lr.building_id,
                lr.floor_id,
                lr.lost_place,
                lr.memo,
                lr.status,
                cr.id AS closure_reason_id
            FROM loss_reports lr
            LEFT JOIN closure_reasons cr ON cr.id = lr.closure_reason_id
            WHERE lr.id = :reportId
            """)
            .param("reportId", reportId)
            .query((rs, rowNum) -> {
                
                return new LossReportDetail(
                    rs.getInt("report_id"),
                    rs.getInt("category_id"),
                    rs.getObject("subcategory_id", Integer.class),
                    getColorIds(rs.getArray("color_ids")),
                    rs.getObject("lost_day", LocalDate.class),
                    rs.getObject("building_id", Integer.class),
                    rs.getObject("floor_id", Integer.class),
                    rs.getString("lost_place"),
                    rs.getString("memo"),
                    ReportStatus.fromValue(rs.getString("status")),
                    rs.getObject("closure_reason_id", Integer.class)
                );
            })
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public boolean closeLossReport(Integer reportId, Integer reasonId, String studentId) {
        return jdbc.sql("""
                UPDATE loss_reports
                SET status = '捜索終了', closure_reason_id = :reasonId
                WHERE id = :reportId AND student_id = :studentId
                  AND status = '捜索中'
                """)
                .param("reasonId", reasonId)
                .param("reportId", reportId)
                .param("studentId", studentId)
                .update() == 1;
    }

    public void validateClosureReason(Integer closeReasonId) {
        boolean exist = jdbc.sql("""
                SELECT EXISTS(
                    SELECT 1
                    FROM closure_reasons
                    WHERE id = :reasonId
                )
                """)
                .param("reasonId", closeReasonId)
                .query(boolean.class)
                .single();
        if (exist) {
            return;
        } else {
            throw new InvalidRequestException("選択された終了理由は存在しません");
        }

    }

    public boolean reopenLossReport(Integer reportId, String studentId) {
        return jdbc.sql("""
            UPDATE loss_reports
            SET status = '捜索中',
                closure_reason_id  = NULL
            WHERE id = :reportId AND student_id = :studentId
                AND status = '捜索終了'
            """)
            .param("reportId", reportId)
            .param("studentId", studentId)
            .update() == 1;
    }

    public SimilarItemsResponse getSimilarItems(Integer reportId) {
        // 類似拾得物を取得
        List<RelatedItemCard> similItems = jdbc.sql("""
                SELECT
                    li.id AS item_id,
                    li.item_no,
                    li.academic_year,
                    li.item_status,
                    li.is_public,
                    c.name AS category,
                    sc.name AS subcategory,
                    ARRAY(
                        SELECT col.name
                        FROM lost_item_colors lic
                        JOIN colors col ON col.id = lic.color_id
                        WHERE lic.lost_item_id = li.id
                        ORDER BY col.id
                    ) AS colors,
                    img.image_id,
                    img.image_path
                FROM similar_lost_items sli
                JOIN lost_items li ON li.id = sli.lost_item_id
                JOIN categories c ON c.id = li.category_id
                LEFT JOIN subcategories sc ON sc.id = li.subcategory_id
                LEFT JOIN LATERAL (
                    SELECT
                        ip.id AS image_id,
                        ip.path AS image_path
                    FROM image_paths ip
                    WHERE ip.lost_item_id = li.id
                    ORDER BY ip.id
                    LIMIT 1
                ) img ON true
                WHERE sli.loss_report_id = :reportId
                """)
                .param("reportId", reportId)
                .query((rs, rowNum) -> {
                    Integer itemId = rs.getInt("item_id");
                    Integer itemNo = rs.getInt("item_no");
                    Integer academicYear = rs.getInt("academic_year");
                    String itemStatus = rs.getString("item_status");
                    boolean isPublic = rs.getBoolean("is_public");

                    if ("保管中".equals(itemStatus) && isPublic) {
                        Integer imageId = rs.getObject("image_id", Integer.class);
                        String imagePath = rs.getString("image_path");

                        if (imageId == null || imagePath == null) {
                            throw new IllegalStateException(
                                    "公開中の拾得物に代表画像が登録されていません。itemId=" + itemId);
                        }

                        URI thumbnailUrl = imageStorageService.getImage(imagePath);

                        return new PublicRelatedCard(
                                itemId,
                                itemNo,
                                academicYear,
                                rs.getString("category"),
                                rs.getString("subcategory"),
                                getColorNames(rs.getArray("colors")),
                                PublicRelatedCard.DisplayStateEnum.PUBLIC_HELD,
                                true,
                                imageId,
                                thumbnailUrl
                        );
                    }

                    if ("保管中".equals(itemStatus)) {
                        return new PrivateRelatedCard(
                                itemId,
                                itemNo,
                                academicYear,
                                null,
                                null,
                                null,
                                PrivateRelatedCard.DisplayStateEnum.PRIVATE_HELD,
                                false,
                                null,
                                null
                        );
                    }

                    return new NotHeldRelatedCard(
                            itemId,
                            itemNo,
                            academicYear,
                            null,
                            null,
                            null,
                            NotHeldRelatedCard.DisplayStateEnum.NOT_HELD,
                            false,
                            null,
                            null
                    );
                })
                .list();

        return new SimilarItemsResponse(similItems);
    }

    public int deleteSimilarItem(Integer reportId, Integer itemId) {
        return jdbc.sql("""
            DELETE FROM similar_lost_items WHERE loss_report_id = :reportId AND lost_item_id = :itemId
        """)
        .param("reportId", reportId)
        .param("itemId", itemId)
        .update();
    }

    public int replaceLossReport(Integer reportId, LossReportReplaceRequest lossReportReplaceRequest) {
        int count = jdbc.sql("""
            UPDATE loss_reports
            SET
                category_id = :categoryId,
                subcategory_id = :subcategoryId,
                lost_day = :lostDay,
                building_id = :buildingId,
                floor_id = :floorId,
                lost_place = :lostPlace,
                memo = :memo
            WHERE
                id = :reportId
                AND status = '捜索中'
        """)
        .param("categoryId", lossReportReplaceRequest.getCategoryId())
        .param("subcategoryId", lossReportReplaceRequest.getSubcategoryId())
        .param("lostDay", lossReportReplaceRequest.getLostDay())
        .param("buildingId", lossReportReplaceRequest.getBuildingId())
        .param("floorId", lossReportReplaceRequest.getFloorId())
        .param("lostPlace", lossReportReplaceRequest.getLostPlace())
        .param("memo", lossReportReplaceRequest.getMemo())
        .param("reportId", reportId)
        .update();

        if(count > 0){
            replaceLossReportColors(reportId,lossReportReplaceRequest.getColorIds());
        }

        return count;
    }

    // 本人が所有する遺失物届か判断
    public boolean existsLossReportByStudent(Integer reportId, String studentId) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1
                    FROM loss_reports
                    WHERE id = :reportId AND student_id = :studentId
                )
                """)
                .param("reportId", reportId)
                .param("studentId", studentId)
                .query(Boolean.class)
                .single();
    }

    // 行ロック
    public void lockLossReport(Integer reportId) {
        if (reportId == null) {
            throw new InvalidRequestException("遺失物届IDが指定されていません");
        }

        jdbc.sql("""
            SELECT id
            FROM loss_reports
            WHERE id = :reportId
            FOR UPDATE
            """)
            .param("reportId", reportId)
            .query(Integer.class)
            .optional()
            .orElseThrow(() ->
                new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "遺失物届が見つかりません"
                )
            );
    }


    // 色の登録・編集
    public void replaceLossReportColors(Integer lossReportId, Set<Integer> colorIds) {
        jdbc.sql("""
            DELETE FROM loss_report_colors
            WHERE loss_report_id = :lossReportId
        """)
        .param("lossReportId", lossReportId)
        .update();

        for (Integer colorId : colorIds) {
            jdbc.sql("""
                INSERT INTO loss_report_colors (
                    loss_report_id,
                    color_id
                )
                VALUES (
                    :lossReportId,
                    :colorId
                )
            """)
            .param("lossReportId", lossReportId)
            .param("colorId", colorId)
            .update();
        }
    }

    // 遺失物届が捜索中か
    public boolean isLossReportSearching(Integer reportId) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1
                    FROM loss_reports
                    WHERE id = :reportId
                    AND status = '捜索中'
                )
                """)
                .param("reportId", reportId)
                .query(Boolean.class)
                .single();
    }

    // SQLで取り出したColorName配列をset型に置換
    private Set<String> getColorNames(java.sql.Array sqlArray){
        Set<String> colors = new LinkedHashSet<>();
        if (sqlArray != null) {
            try {
                Object[] colorArray = (Object[]) sqlArray.getArray();
                for (Object color : colorArray) {
                    colors.add((String) color);
                }
            } catch (SQLException e) {
                throw new IllegalStateException("色名の取得に失敗しました", e);
            } finally {
                try {
                    sqlArray.free();
                } catch (SQLException e) {
                    throw new IllegalStateException("SQL Arrayの解放に失敗しました", e);
                }
            }
        }
        return colors;
    }

    // SQLで取り出したColorIds配列をset型に置換
    private Set<Integer> getColorIds(java.sql.Array sqlArray){
        Set<Integer> colorIds = new LinkedHashSet<>();
        if (sqlArray != null) {
            try {
                Object[] colorArray = (Object[]) sqlArray.getArray();
                for (Object colorId : colorArray) {
                    colorIds.add(((Number) colorId).intValue());
                }
            } catch (SQLException e) {
                throw new IllegalStateException("色IDの取得に失敗しました", e);
            } finally {
                try {
                    sqlArray.free();
                } catch (Exception e) {
                    throw new IllegalStateException("SQL Arrayの解放に失敗しました", e);
                }
            }
        }
        return colorIds;
    }

}
