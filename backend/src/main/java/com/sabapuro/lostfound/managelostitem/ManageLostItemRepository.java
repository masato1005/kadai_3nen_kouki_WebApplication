package com.sabapuro.lostfound.managelostitem;

import java.util.List;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Arrays;
import java.util.LinkedHashSet;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.FoundItemCreateData;
import com.sabapuro.lostfound.dto.FoundItemCreatedResponse;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.ReturnRequest;
import com.sabapuro.lostfound.dto.ReturnResponse;
import com.sabapuro.lostfound.dto.CategoryOption;
import com.sabapuro.lostfound.dto.SubcategoryOption;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.sabapuro.lostfound.dto.ColorOption;
import com.sabapuro.lostfound.dto.DisposalCandidatesResponse;
import com.sabapuro.lostfound.dto.DisposalsRequest;
import com.sabapuro.lostfound.dto.DisposalsResponse;
import com.sabapuro.lostfound.dto.DisposalCandidate;

@Repository
public class ManageLostItemRepository {
    private final JdbcClient jdbc;

    private record InsertedLostItem(Integer id, String itemStatus, LocalDate createdDay) {
    }

    // sqlの実行結果を一行ずつ格納
    private record LossReportJoinRow(Integer id, String studentId, CategoryOption category,
            SubcategoryOption subcategory, ColorOption color) {
    }

    // 遺失物届情報を格納
    private record LossReportCandidate(Integer id, String studentId, CategoryOption category,
            SubcategoryOption subcategory, List<ColorOption> colors) {
    }

    // 新規拾得物のcateogry,subcategory情報を格納
    private record FoundItemOptions(CategoryOption category, SubcategoryOption subcategory) {
    }

    // // 処分予定一覧情報を格納
    // private record disposeItemList(){
    // }

    public ManageLostItemRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public FoundItemCreatedResponse addLostItem(FoundItemCreateData lostItemData, List<String> imagesPath) {

        LocalDate createdDay = jdbc.sql("SELECT CAST(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tokyo' AS DATE)")
                .query(LocalDate.class).single();
        Integer academicYear = academicYear(createdDay);
        Integer itemNo = getItemNo(academicYear);

        // lost_itemsにinsert
        // RETURNINGはinsertしながら指定した引数を取得可能
        InsertedLostItem inserted = jdbc
                .sql("""
                            INSERT INTO lost_items (item_no,category_id,subcategory_id,building_id,floor_id,found_place,found_day,found_time_slot,is_public,academic_year,item_status)
                            VALUES (:itemNo,:categoryId,:subcategoryId,:buildingId,:floorId,:foundPlace,:foundDay,:foundTimeSlot,:isPublic,:academicYear,'保管中')
                            RETURNING id, item_status, created_day
                        """)
                .param("itemNo", itemNo)
                .param("categoryId", lostItemData.getCategoryId())
                .param("subcategoryId", lostItemData.getSubcategoryId())
                .param("buildingId", lostItemData.getBuildingId())
                .param("floorId", lostItemData.getFloorId())
                .param("foundPlace", lostItemData.getFoundPlace())
                .param("foundDay", lostItemData.getFoundDay())
                .param("foundTimeSlot", lostItemData.getFoundTimeSlot())
                .param("isPublic", lostItemData.getIsPublic())
                .param("academicYear", academicYear)
                .query((rs, row) -> new InsertedLostItem(rs.getObject("id", Integer.class), rs.getString("item_status"),
                        rs.getObject("created_day", LocalDate.class)))
                .single();

        insertImages(inserted.id(), imagesPath);
        if (lostItemData.getColorIds() != null) {
            insertColors(inserted.id(), lostItemData.getColorIds());
        }

        // レスポンスに含まれるitemId,itemNo,academicYear,createdDay,itemStatusを返す
        return new FoundItemCreatedResponse(inserted.id(), itemNo, academicYear, inserted.createdDay(),
                FoundItemCreatedResponse.ItemStatusEnum.fromValue(inserted.itemStatus()));
    }

    // 類似物判定とデータ入力
    public List<SimilarData> checkSimilarItem(Integer lostItemId, Integer categoryId, Integer subcategoryId,
            List<Integer> colorIds) {
        List<SimilarData> similarDatas = new ArrayList<>();

        // 捜索中の遺失物届をjoinして取得
        List<LossReportJoinRow> rows = jdbc
                .sql("""
                            SELECT lr.id AS loss_report_id, lr.student_id, c.id AS category_id, c.name AS category_name,
                                sc.id AS subcategory_id, sc.name AS subcategory_name, sc.category_id AS subcategory_category_id, co.id AS color_id, co.name AS color_name
                            FROM loss_reports lr
                            JOIN categories c ON lr.category_id = c.id
                            LEFT JOIN subcategories sc ON lr.category_id = sc.category_id AND lr.subcategory_id = sc.id
                            LEFT JOIN loss_report_colors lrc ON lr.id = lrc.loss_report_id
                            LEFT JOIN colors co ON lrc.color_id = co.id
                            WHERE lr.status = '捜索中'
                            ORDER BY lr.id,co.id
                        """)
                .query((rs, row) -> {
                    // 各DTOに生成
                    CategoryOption category = new CategoryOption(rs.getObject("category_id", Integer.class),
                            rs.getString("category_name"));

                    Integer subcategoryIdFromDB = rs.getObject("subcategory_id", Integer.class);
                    SubcategoryOption subcategory = null;
                    if (subcategoryIdFromDB != null) {
                        subcategory = new SubcategoryOption(subcategoryIdFromDB, rs.getString("subcategory_name"),
                                rs.getObject("subcategory_category_id", Integer.class));
                    }

                    Integer colorId = rs.getObject("color_id", Integer.class);
                    ColorOption color = null;
                    if (colorId != null) {
                        color = new ColorOption(colorId, rs.getString("color_name"));
                    }

                    return new LossReportJoinRow(rs.getObject("loss_report_id", Integer.class),
                            rs.getString("student_id"), category, subcategory, color);
                })
                .list();

        // joinの結果を遺失物届ごとにまとめる
        Map<Integer, LossReportCandidate> candidateMap = new LinkedHashMap<>();

        for (LossReportJoinRow row : rows) {
            LossReportCandidate candidate = candidateMap.get(row.id());

            if (candidate == null) {
                candidate = new LossReportCandidate(row.id(), row.studentId(), row.category(), row.subcategory(),
                        new ArrayList<>());
                candidateMap.put(row.id(), candidate);
            }

            if (row.color() != null) {
                candidate.colors().add(row.color());
            }
        }

        // MapのValuesの中身をすべてLossReportCandidate型のリストとして格納
        List<LossReportCandidate> candidates = new ArrayList<>(candidateMap.values());

        // 新しく登録した拾得物のカテゴリ・サブカテゴリ名を取得
        FoundItemOptions foundOptions = getFoundItemOptions(categoryId, subcategoryId);

        // 新しく登録した拾得物の色名を取得
        Set<Integer> foundColorIds = new HashSet<>(
                colorIds == null ? List.of() : colorIds);

        List<ColorOption> foundColors = new ArrayList<>();

        if (!foundColorIds.isEmpty()) {
            foundColors = jdbc.sql("""
                    SELECT id, name FROM colors WHERE id IN (:colorIds) ORDER BY id
                    """)
                    .param("colorIds", foundColorIds)
                    .query((rs, row) -> new ColorOption(rs.getObject("id", Integer.class), rs.getString("name")))
                    .list();
        }

        // 新規拾得物と遺失物届を比較
        for (LossReportCandidate candidate : candidates) {
            Set<Integer> candidateColorIds = new HashSet<>();
            for (ColorOption color : candidate.colors()) {
                candidateColorIds.add(color.getId());
            }
            if (!isSimilar(candidate.category().getId(),
                    candidate.subcategory() == null ? null : candidate.subcategory().getId(), candidateColorIds,
                    categoryId, subcategoryId, foundColorIds)) {
                continue;
            }
            List<ColorOption> matchedColors = foundColors.stream()
                    .filter(color -> candidateColorIds.contains(color.getId()))
                    .toList();

            // DBに類似物登録
            // ON CONFLICT DO NOTHINGは「INSERT時に主キーやUNIQUE制約に違反した場合、そのINSERT処理を無視する」
            int insertedRows = jdbc.sql("""
                        INSERT INTO similar_lost_items (loss_report_id, lost_item_id)
                        VALUES (:lossReportId, :lostItemId)
                        ON CONFLICT (loss_report_id, lost_item_id) DO NOTHING
                    """)
                    .param("lossReportId", candidate.id())
                    .param("lostItemId", lostItemId)
                    .update();

            if (insertedRows == 0) {
                continue;
            }

            // レスポンス用DTOを生成
            SimilarData similarData = new SimilarData();
            similarData.setStudentId(candidate.studentId());
            similarData.setSimilarCategory(foundOptions.category());
            similarData.setSimilarSubcategory(foundOptions.subcategory());
            similarData.setSearchingItemCategory(candidate.category());
            similarData.setSearchingSubcategory(candidate.subcategory());
            similarData.setSearchingColor(candidate.colors());
            similarData.setSimilarColor(matchedColors);
            similarDatas.add(similarData);
        }
        return similarDatas;
    }

    private FoundItemOptions getFoundItemOptions(Integer categoryId, Integer subcategoryId) {
        return jdbc.sql("""
                SELECT
                    c.id AS category_id,
                    c.name AS category_name,
                    sc.id AS subcategory_id,
                    sc.name AS subcategory_name,
                    sc.category_id AS subcategory_category_id
                FROM categories c
                LEFT JOIN subcategories sc ON c.id = sc.category_id AND sc.id = :subcategoryId
                WHERE c.id = :categoryId
                """)
                .param("categoryId", categoryId)
                .param("subcategoryId", subcategoryId)
                .query((rs, row) -> {
                    CategoryOption category = new CategoryOption(rs.getObject("category_id", Integer.class),
                            rs.getString("category_name"));

                    Integer subcategoryIdFromDB = rs.getObject("subcategory_id", Integer.class);
                    SubcategoryOption subcategory = null;

                    if (subcategoryIdFromDB != null) {
                        subcategory = new SubcategoryOption(subcategoryIdFromDB, rs.getString("subcategory_name"),
                                rs.getObject("subcategory_category_id", Integer.class));
                    }

                    return new FoundItemOptions(category, subcategory);
                })
                .single();
    }

    static int academicYear(LocalDate createdDay) {
        return createdDay.getMonthValue() < 4 ? createdDay.getYear() - 1 : createdDay.getYear();
    }

    static boolean isSimilar(int reportCategory, Integer reportSubcategory, Set<Integer> reportColors,
            int foundCategory, Integer foundSubcategory, Set<Integer> foundColors) {
        return reportCategory == foundCategory
                && (reportSubcategory == null || reportSubcategory.equals(foundSubcategory))
                && (reportColors.isEmpty() || reportColors.stream().anyMatch(foundColors::contains));
    }

    // 忘れ物Noの計算
    Integer getItemNo(int academicYear) {
        return jdbc.sql("""
                SELECT COALESCE(MAX(item_no), 0) + 1
                FROM lost_items
                WHERE academic_year = :academicYear
                """)
                .param("academicYear", academicYear)
                .query(Integer.class)
                .single();
    }

    public void lockItem(Integer itemId) {
        if (itemId == null) {
            throw new InvalidRequestException("拾得物IDが指定されていません");
        }

        jdbc.sql("SELECT id FROM lost_items WHERE id = :itemId FOR UPDATE")
                .param("itemId", itemId)
                .query(Integer.class)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public String getItemStatus(Integer itemId) {
        return jdbc.sql("SELECT item_status FROM lost_items WHERE id = :itemId")
                .param("itemId", itemId)
                .query(String.class)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public List<String> getImagePath(Integer itemId, Set<Integer> removedImageIds) {
        if (removedImageIds.isEmpty()) {
            return List.of();
        }

        return jdbc.sql("SELECT path FROM image_paths WHERE lost_item_id = :itemId AND id IN (:ids)")
                .param("itemId", itemId)
                .param("ids", removedImageIds)
                .query(String.class)
                .list();
    }

    public int countImages(Integer itemId) {
        return jdbc.sql("SELECT COUNT(*) FROM image_paths WHERE lost_item_id = :itemId")
                .param("itemId", itemId)
                .query(Integer.class)
                .single();
    }

    public void replaceItem(Integer itemId, FoundItemReplaceData data, List<String> imagePaths) {
        String newStatus = data.getItemStatus().getValue();
        if (getItemStatus(itemId).equals("返却済み") && !newStatus.equals("返却済み")) {
            jdbc.sql("DELETE FROM return_lists WHERE lost_item_id = :itemId")
                    .param("itemId", itemId)
                    .update();
        }

        int updated = jdbc.sql("""
                UPDATE lost_items
                SET category_id = :categoryId,
                    subcategory_id = :subcategoryId,
                    building_id = :buildingId,
                    floor_id = :floorId,
                    found_place = :foundPlace,
                    found_day = :foundDay,
                    found_time_slot = :foundTimeSlot,
                    is_public = :isPublic,
                    item_status = :itemStatus,
                    disposed_at = CASE
                        WHEN item_status = '処分済み' AND :itemStatus <> '処分済み' THEN NULL
                        ELSE disposed_at
                    END
                WHERE id = :itemId
                """)
                .param("categoryId", data.getCategoryId())
                .param("subcategoryId", data.getSubcategoryId())
                .param("buildingId", data.getBuildingId())
                .param("floorId", data.getFloorId())
                .param("foundPlace", data.getFoundPlace())
                .param("foundDay", data.getFoundDay())
                .param("foundTimeSlot", data.getFoundTimeSlot())
                .param("isPublic", data.getIsPublic())
                .param("itemStatus", newStatus)
                .param("itemId", itemId)
                .update();
        if (updated != 1) {
            throw new InvalidRequestException("変更内容がありません");
        }

        if (!data.getRemovedImageIds().isEmpty()) {
            jdbc.sql("DELETE FROM image_paths WHERE lost_item_id = :itemId AND id IN (:ids)")
                    .param("itemId", itemId)
                    .param("ids", data.getRemovedImageIds())
                    .update();
        }
        insertImages(itemId, imagePaths);

        jdbc.sql("DELETE FROM lost_item_colors WHERE lost_item_id = :itemId")
                .param("itemId", itemId)
                .update();
        insertColors(itemId, data.getColorIds());
    }

    private void insertImages(int itemId, List<String> paths) {
        for (String path : paths) {
            jdbc.sql("INSERT INTO image_paths (lost_item_id, path) VALUES (:itemId, :path)")
                    .param("itemId", itemId)
                    .param("path", path)
                    .update();
        }
    }

    private void insertColors(int itemId, Set<Integer> colorIds) {
        for (Integer colorId : colorIds) {
            jdbc.sql("INSERT INTO lost_item_colors (lost_item_id, color_id) VALUES (:itemId, :colorId)")
                    .param("itemId", itemId)
                    .param("colorId", colorId)
                    .update();
        }
    }

    public ReturnResponse returnFoundItem(Integer itemId, ReturnRequest returnRequest) {
        jdbc.sql("""
                INSERT INTO return_lists (
                    lost_item_id, receiver_student_id, receiver_student_name, handler
                )
                VALUES (:itemId, :receiverStudentId, :receiverStudentName, :handler)
                """)
                .param("itemId", itemId)
                .param("receiverStudentId", returnRequest.getReceiverStudentId())
                .param("receiverStudentName", returnRequest.getReceiverStudentName())
                .param("handler", returnRequest.getHandler())
                .update();

        jdbc.sql("UPDATE lost_items SET item_status = '返却済み' WHERE id = :itemId")
                .param("itemId", itemId)
                .update();

        OffsetDateTime receivedAt = jdbc.sql("SELECT received_at FROM return_lists WHERE lost_item_id = :itemId")
                .param("itemId", itemId)
                .query(OffsetDateTime.class)
                .single();

        return new ReturnResponse(itemId, ReturnResponse.ItemStatusEnum.fromValue(getItemStatus(itemId)), receivedAt);
    }

    public String getStudentId(String receiverStudentId) {
        return jdbc.sql("SELECT id FROM students WHERE id = :receiverStudentId")
                .param("receiverStudentId", receiverStudentId)
                .query(String.class)
                .optional()
                .orElse(null);
    }

    public boolean existsReturnRecord(Integer itemId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM return_lists WHERE lost_item_id = :itemId)")
                .param("itemId", itemId)
                .query(Boolean.class)
                .single();
    }

    public DisposalCandidatesResponse getDisposalCandidates(String sort) {
        String orderBy;
        if ("itemNoAsc".equals(sort)) {
            orderBy = "ORDER BY li.academic_year ASC, li.item_no ASC, li.id ASC";
        }else{
            orderBy = "ORDER BY li.academic_year DESC, li.item_no DESC, li.id DESC";
        }

        String sql = """
            SELECT
                li.id AS item_id,
                li.item_no,
                li.academic_year,
                c.name AS category,
                sc.name AS subcategory,
                ARRAY(
                    SELECT co.name
                    FROM lost_item_colors lic
                    JOIN colors co ON lic.color_id = co.id
                    WHERE lic.lost_item_id = li.id
                    ORDER BY co.name
                ) AS colors,
                li.found_day,
                li.building_id,
                li.floor_id,
                li.found_place
            FROM lost_items li
            JOIN categories c ON li.category_id = c.id
            LEFT JOIN subcategories sc ON li.subcategory_id = sc.id AND li.category_id = sc.category_id
            WHERE li.item_status = '処分予定'
            """ + orderBy;

        List<DisposalCandidate> candidates =  jdbc.sql(sql)
            .query((rs, rowNum) -> {
                java.sql.Array sqlArray = rs.getArray("colors");
                Set<String> colors = new LinkedHashSet<>();
                if (sqlArray != null) {
                    String[] colorArray = (String[]) sqlArray.getArray();
                    colors.addAll(Arrays.asList(colorArray));
                }

                return new DisposalCandidate(
                    rs.getObject("item_id", Integer.class),
                    rs.getObject("item_no", Integer.class),
                    rs.getObject("academic_year", Integer.class),
                    rs.getString("category"),
                    rs.getString("subcategory"),
                    colors,
                    rs.getObject("found_day", LocalDate.class),
                    rs.getObject("building_id", Integer.class),
                    rs.getObject("floor_id", Integer.class),
                    rs.getString("found_place")
                );
            })
            .list();

        return new DisposalCandidatesResponse(candidates);
    }

    public DisposalsResponse dispose(DisposalsRequest disposalsRequest) {
        Set<Integer> itemIds = disposalsRequest.getItemIds();
        Set<Integer> updatedItemIds = new LinkedHashSet<>();
        Integer updatedCount = 0;

        for(Integer itemId : itemIds){
            int count = jdbc.sql("""
                UPDATE lost_items
                SET item_status = '処分済み', disposed_at = CURRENT_TIMESTAMP
                WHERE id = :itemId AND item_status = '処分予定'
            """)
            .param("itemId", itemId)
            .update();

            if(count > 0){
                updatedCount += count;
                updatedItemIds.add(itemId);
            }
        }

        return new DisposalsResponse(updatedCount, updatedItemIds);
    }

    public void markDisposalCandidates(LocalDate minusDays) {
        jdbc.sql("""
                UPDATE lost_items
                SET item_status = '処分予定'
                WHERE item_status = '保管中'
                AND created_day = :cutoffDay
                """)
                .param("cutoffDay", minusDays)
                .update();
    }
}
