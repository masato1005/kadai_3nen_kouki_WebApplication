package com.sabapuro.lostfound.studentsearchitem;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.sabapuro.lostfound.dto.PublicItemCard;
import com.sabapuro.lostfound.dto.PublicItemDetail;
import com.sabapuro.lostfound.dto.PublicItemDetailWithImagePaths;
import com.sabapuro.lostfound.dto.PublicItemsPage;
import com.sabapuro.lostfound.dto.StudentLostItems;

@Repository
public class StudentSearchItemRepository {

    private final JdbcClient jdbc;

    private record SearchItemData(
        Integer itemId,
        Integer itemNo,
        Integer academicYear,
        String category,
        String subcategory,
        Boolean isBookmarked,
        Integer imageId,
        String imagePath
    ) {}

    record ColorData(
        Integer lostItemId,
        String colorName
    ){}

    public StudentSearchItemRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public PublicItemDetailWithImagePaths getPublicItem(
            Integer itemId, String studentId) {

        //拾得物の基本情報を取得
        String sql = """
                SELECT
                    li.id,
                    li.item_no,
                    li.academic_year,
                    c.name AS category,
                    sc.name AS subcategory,
                    EXISTS (
                        SELECT 1
                        FROM bookmarks bm
                        WHERE bm.lost_item_id = li.id
                          AND bm.student_id = :studentId
                    ) AS is_bookmarked
                FROM lost_items li
                INNER JOIN categories c
                    ON c.id = li.category_id
                LEFT JOIN subcategories sc
                    ON sc.id = li.subcategory_id
                   AND sc.category_id = li.category_id
                WHERE li.id = :itemId
                  AND li.is_public = TRUE
                  AND li.item_status = '保管中'
                """;

        PublicItemDetail detail = jdbc.sql(sql)
                .param("itemId", itemId)
                .param("studentId", studentId, java.sql.Types.VARCHAR)
                .query((rs, rowNum) -> new PublicItemDetail(
                        rs.getInt("id"),
                        rs.getInt("item_no"),
                        rs.getInt("academic_year"),
                        rs.getString("category"),
                        rs.getString("subcategory"),
                        new LinkedHashSet<>(),
                        new LinkedHashSet<>(),
                        new ArrayList<>(),
                        studentId == null ? null : rs.getBoolean("is_bookmarked")
                ))
                .optional()
                .orElse(null);

        //公開されていない、または存在しない場合
        if (detail == null) {
            return null;
        }

        //色の一覧を取得
        String colorSql = """
                SELECT c.name
                FROM lost_item_colors lic
                INNER JOIN colors c
                    ON c.id = lic.color_id
                WHERE lic.lost_item_id = :itemId
                ORDER BY c.id
                """;

        Set<String> colors = jdbc.sql(colorSql)
                .param("itemId", itemId)
                .query(String.class)
                .set()
                .stream()
                .collect(java.util.stream.Collectors.toCollection(
                        LinkedHashSet::new));

        detail.setColors(colors);

        //画像IDと画像パスを取得
        String imageSql = """
                SELECT id, path
                FROM image_paths
                WHERE lost_item_id = :itemId
                ORDER BY id
                """;

        Map<Integer, String> imagePathsById = new LinkedHashMap<>();

        jdbc.sql(imageSql)
                .param("itemId", itemId)
                .query((rs, rowNum) -> {
                    imagePathsById.put(
                            rs.getInt("id"),
                            rs.getString("path")
                    );
                    return null;
                })
                .list();

        //画像IDをPublicItemDetailに設定
        detail.setImageIds(new LinkedHashSet<>(imagePathsById.keySet()));

        //詳細情報と画像パスを返す
        return new PublicItemDetailWithImagePaths(
                detail,
                imagePathsById
        );
    }

    public StudentLostItems searchStudentItems(Integer itemNo, Integer page, String studentId) {
        StudentLostItems result = null;
        List<StudentLostItems.ItemWithImagePath> items = new ArrayList<>();

        //1ページあたりの表示件数
        Integer size = 20;

        // 検索実行
        List<SearchItemData> foundItems = jdbc.sql("""
            SELECT
                li.id AS item_id,
                li.item_no,
                li.academic_year,
                c.name AS category,
                sc.name AS subcategory,
                EXISTS (
                    SELECT 1
                    FROM bookmarks bm
                    WHERE bm.lost_item_id = li.id
                    AND bm.student_id = :studentId
                ) AS is_bookmarked,
                ip.id AS image_id,
                ip.path AS image_path
            FROM lost_items li
            JOIN categories c ON li.category_id = c.id
            LEFT JOIN subcategories sc ON li.subcategory_id = sc.id
            LEFT JOIN LATERAL (
                    SELECT id, path
                    FROM image_paths
                    WHERE lost_item_id = li.id
                    ORDER BY id
                    LIMIT 1
                ) ip ON TRUE
            WHERE li.is_public = TRUE
            AND li.item_status = '保管中'
            AND li.item_no = :itemNo
            ORDER BY li.academic_year DESC, li.item_no DESC, li.id DESC
            LIMIT :size OFFSET :offset
        """)
        .param("studentId", studentId, java.sql.Types.VARCHAR)
        .param("itemNo", itemNo)
        .param("size", size)
        .param("offset", (long) page * size)
        .query((rs, rowNum) -> new SearchItemData(
            rs.getObject("item_id", Integer.class),
            rs.getObject("item_no", Integer.class),
            rs.getObject("academic_year", Integer.class),
            rs.getString("category"),
            rs.getString("subcategory"),
            studentId == null ? null : rs.getBoolean("is_bookmarked"),
            rs.getObject("image_id", Integer.class),
            rs.getString("image_path")
        ))
        .list();

        // 色の取得
        List<Integer> itemIds = foundItems.stream()
            .map(SearchItemData::itemId)
            .toList();

        Map<Integer, List<String>> colorMap = new HashMap<>();

        if (!itemIds.isEmpty()) {
            List<ColorData> colors = jdbc.sql("""
                SELECT
                    lic.lost_item_id,
                    col.name AS color_name
                FROM lost_item_colors lic
                JOIN colors col
                    ON lic.color_id = col.id
                WHERE lic.lost_item_id IN (:itemIds)
                """)
            .param("itemIds", itemIds)
            .query((rs, rowNum) -> new ColorData(
                rs.getInt("lost_item_id"),
                rs.getString("color_name")
            ))
            .list();

            for (ColorData color : colors) {
                colorMap
                    .computeIfAbsent(color.lostItemId(), key -> new ArrayList<>())
                    .add(color.colorName());
            }
        }

        // 検索結果からDTOへ格納
        for (SearchItemData item : foundItems) {

            // 色を取得
            Set<String> itemColors = new HashSet<>(
                colorMap.getOrDefault(
                item.itemId(),
                List.of())
            );

            // 画像情報を取得
            Integer thumbnailImageId = item.imageId() != null ? item.imageId() : null;
            String imagePath = item.imagePath() != null ? item.imagePath() : null;

            // PublicItemCard生成
            PublicItemCard card = new PublicItemCard(
                item.itemId(),
                item.itemNo(),
                item.academicYear(),
                item.category(),
                item.subcategory(),
                itemColors,
                thumbnailImageId,
                null,
                item.isBookmarked()
            );

            // ItemWithImagePath生成
            StudentLostItems.ItemWithImagePath itemWithImagePath =
                new StudentLostItems.ItemWithImagePath(
                    card,
                    imagePath
                );

            items.add(itemWithImagePath);
        }

        // 検索件数を取得
        Long totalElements = jdbc.sql("""
            SELECT COUNT(*)
            FROM lost_items
            WHERE is_public = TRUE
            AND item_status = '保管中'
            AND item_no = :itemNo
        """)
        .param("itemNo", itemNo)
        .query(Long.class)
        .single();

        // DTO生成
        result = new StudentLostItems(
            items,
            page,
            PublicItemsPage.SizeEnum.fromValue(size),
            totalElements,
            (int) Math.ceil((double) totalElements / size)
        );

        return result;
    }

    public StudentLostItems searchStudentItems(
            Integer categoryId,
            List<Integer> subcategoryIds,
            List<Integer> colorIds,
            Integer page,
            String studentId) {
        StudentLostItems result = null;
        List<StudentLostItems.ItemWithImagePath> items = new ArrayList<>();

        // 1ページあたりの表示件数
        Integer size = 20;

        // 検索条件を作成
        StringBuilder whereSql = new StringBuilder("""
            WHERE li.is_public = TRUE
            AND li.item_status = '保管中'
        """);

        // カテゴリIDが指定されている場合
        if (categoryId != null) {
            whereSql.append("""
                AND li.category_id = :categoryId
            """);
        }

        // サブカテゴリIDが指定されている場合
        if (subcategoryIds != null && !subcategoryIds.isEmpty()) {
            whereSql.append("""
                AND li.subcategory_id IN (:subcategoryIds)
            """);
        }

        // 色IDが指定されている場合
        if (colorIds != null && !colorIds.isEmpty()) {
            whereSql.append("""
                AND EXISTS (
                    SELECT 1
                    FROM lost_item_colors lic
                    WHERE lic.lost_item_id = li.id
                    AND lic.color_id IN (:colorIds)
                )
            """);
        }

        // 検索実行
        JdbcClient.StatementSpec searchQuery = jdbc.sql("""
            SELECT
                li.id AS item_id,
                li.item_no,
                li.academic_year,
                c.name AS category,
                sc.name AS subcategory,
                EXISTS (
                    SELECT 1
                    FROM bookmarks bm
                    WHERE bm.lost_item_id = li.id
                    AND bm.student_id = :studentId
                ) AS is_bookmarked,
                ip.id AS image_id,
                ip.path AS image_path
            FROM lost_items li
            JOIN categories c ON li.category_id = c.id
            LEFT JOIN subcategories sc ON li.subcategory_id = sc.id
            LEFT JOIN LATERAL (
                    SELECT id, path
                    FROM image_paths
                    WHERE lost_item_id = li.id
                    ORDER BY id
                    LIMIT 1
                ) ip ON TRUE
            """ + whereSql + """
            ORDER BY li.academic_year DESC, li.item_no DESC, li.id DESC
            LIMIT :size OFFSET :offset
        """)
        .param("studentId", studentId, java.sql.Types.VARCHAR)
        .param("size", size)
        .param("offset", (long) page * size);

        // 検索条件を設定
        if (categoryId != null) {
            searchQuery.param("categoryId", categoryId);
        }

        if (subcategoryIds != null && !subcategoryIds.isEmpty()) {
            searchQuery.param("subcategoryIds", subcategoryIds);
        }

        if (colorIds != null && !colorIds.isEmpty()) {
            searchQuery.param("colorIds", colorIds);
        }

        List<SearchItemData> foundItems = searchQuery
            .query((rs, rowNum) -> new SearchItemData(
                rs.getObject("item_id", Integer.class),
                rs.getObject("item_no", Integer.class),
                rs.getObject("academic_year", Integer.class),
                rs.getString("category"),
                rs.getString("subcategory"),
                studentId == null ? null : rs.getBoolean("is_bookmarked"),
                rs.getObject("image_id", Integer.class),
                rs.getString("image_path")
            ))
            .list();

        // 色の取得
        List<Integer> itemIds = foundItems.stream()
            .map(SearchItemData::itemId)
            .toList();

        Map<Integer, List<String>> colorMap = new HashMap<>();

        if (!itemIds.isEmpty()) {
            List<ColorData> colors = jdbc.sql("""
                SELECT
                    lic.lost_item_id,
                    col.name AS color_name
                FROM lost_item_colors lic
                JOIN colors col
                    ON lic.color_id = col.id
                WHERE lic.lost_item_id IN (:itemIds)
                """)
            .param("itemIds", itemIds)
            .query((rs, rowNum) -> new ColorData(
                rs.getInt("lost_item_id"),
                rs.getString("color_name")
            ))
            .list();

            for (ColorData color : colors) {
                colorMap
                    .computeIfAbsent(color.lostItemId(), key -> new ArrayList<>())
                    .add(color.colorName());
            }
        }

        // 検索結果からDTOへ格納
        for (SearchItemData item : foundItems) {

            // 色を取得
            Set<String> itemColors = new HashSet<>(
                colorMap.getOrDefault(
                item.itemId(),
                List.of())
            );

            // 画像情報を取得
            Integer thumbnailImageId = item.imageId() != null ? item.imageId() : null;
            String imagePath = item.imagePath() != null ? item.imagePath() : null;

            // PublicItemCard生成
            PublicItemCard card = new PublicItemCard(
                item.itemId(),
                item.itemNo(),
                item.academicYear(),
                item.category(),
                item.subcategory(),
                itemColors,
                thumbnailImageId,
                null,
                item.isBookmarked()
            );

            // ItemWithImagePath生成
            StudentLostItems.ItemWithImagePath itemWithImagePath =
                new StudentLostItems.ItemWithImagePath(
                    card,
                    imagePath
                );

            items.add(itemWithImagePath);
        }

        // 検索件数を取得
        JdbcClient.StatementSpec countQuery = jdbc.sql("""
            SELECT COUNT(*)
            FROM lost_items li
            """ + whereSql);

        // 検索条件を設定
        if (categoryId != null) {
            countQuery.param("categoryId", categoryId);
        }

        if (subcategoryIds != null && !subcategoryIds.isEmpty()) {
            countQuery.param("subcategoryIds", subcategoryIds);
        }

        if (colorIds != null && !colorIds.isEmpty()) {
            countQuery.param("colorIds", colorIds);
        }

        Long totalElements = countQuery
            .query(Long.class)
            .single();

        // DTO生成
        result = new StudentLostItems(
            items,
            page,
            PublicItemsPage.SizeEnum.fromValue(size),
            totalElements,
            (int) Math.ceil((double) totalElements / size)
        );

        return result;
    }
}
