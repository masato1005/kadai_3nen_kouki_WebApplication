package com.sabapuro.lostfound.adminsearchiitem;

import java.time.LocalDate;
import java.util.List;
import java.util.ArrayList;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.HashSet;
import java.util.HashMap;
import java.util.Map;
import java.net.URI;

import org.springframework.stereotype.Repository;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.sabapuro.lostfound.dto.AdminItemDetail;
import com.sabapuro.lostfound.dto.AdminItemsPage;
import com.sabapuro.lostfound.dto.AdminLostItems;
import com.sabapuro.lostfound.dto.ItemStatus;
import com.sabapuro.lostfound.dto.AdminItemDetailReturnInfo;
import com.sabapuro.lostfound.dto.SignedImage;
import com.sabapuro.lostfound.dto.AdminItemCard;
import com.sabapuro.lostfound.common.Image.ImageStorageService;

@Repository
public class AdminSearchItemRepository {
    private final JdbcClient jdbc;
    private final ImageStorageService service;

    record BaseItemDetail(
        Integer id,
        Integer itemNo,
        Integer academicYear,
        Integer categoryId,
        Integer subcategoryId,
        LocalDate foundDay,
        Integer foundTimeSlot,
        Integer buildingId,
        Integer floorId,
        String foundPlace,
        Boolean isPublic,
        ItemStatus itemStatus,
        LocalDate createdDay,
        OffsetDateTime disposedAt,
        AdminItemDetailReturnInfo returnInfo
    ) {}

    record SearchItemData(
        Integer itemId,
        Integer itemNo,
        Integer academicYear,
        String category,
        String subcategory,
        Boolean isPublic,
        String itemStatus,
        LocalDate foundDay,
        Integer buildingId,
        Integer floorId,
        Integer foundTimeSlot,
        String foundPlace,
        Integer imageId,
        String imagePath
    ) {}

    record ColorData(
        Integer lostItemId,
        String colorName
    ){}

    record Thumbnail(
        Integer id, 
        String path
    ) {}

    public AdminSearchItemRepository(JdbcClient jdbc, ImageStorageService service){
        this.jdbc = jdbc;
        this.service = service;
    }

    //拾得物の詳細
    public AdminItemDetail getAdminItem(Integer itemId) {

        //拾得物基本情報(色、画像情報は別途取得)、返却情報
        BaseItemDetail baseItemDetail = jdbc.sql("""
            SELECT li.*, rl.receiver_student_id, rl.receiver_student_name, rl.handler, rl.received_at
            FROM lost_items li
            LEFT JOIN return_lists rl ON li.id = rl.lost_item_id
            WHERE li.id = :itemId
            ORDER BY li.id
        """)
        .param("itemId", itemId)
        .query((rs, rowNum) -> {
            AdminItemDetailReturnInfo returnInfo = null;

            if (rs.getString("receiver_student_id") != null) {
                returnInfo = new AdminItemDetailReturnInfo (
                    rs.getString("receiver_student_id"),
                    rs.getString("receiver_student_name"),
                    rs.getString("handler"),
                    rs.getObject("received_at", OffsetDateTime.class)
                );
            }

            return new BaseItemDetail(
                rs.getObject("id", Integer.class),
                rs.getObject("item_no", Integer.class),
                rs.getObject("academic_year", Integer.class),
                rs.getObject("category_id", Integer.class),
                rs.getObject("subcategory_id", Integer.class),
                rs.getObject("found_day", LocalDate.class),
                rs.getObject("found_time_slot", Integer.class),
                rs.getObject("building_id", Integer.class),
                rs.getObject("floor_id", Integer.class),
                rs.getString("found_place"),
                rs.getObject("is_public", Boolean.class),
                ItemStatus.fromValue(rs.getString("item_status")),
                rs.getObject("created_day", LocalDate.class),
                rs.getObject("disposed_at", OffsetDateTime.class),
                returnInfo
            );
        })
        .single();

        //画像情報
        List<SignedImage> images = jdbc.sql("""
            SELECT id, path
            FROM image_paths
            WHERE lost_item_id = :itemId
            """)
            .param("itemId", itemId)
            .query((rs, rowNum) -> {

                String path = rs.getString("path");

                URI url = service.getImage(path);

                return new SignedImage(
                    rs.getObject("id", Integer.class),
                    url
                );
            })
            .list();

            //色情報
        Set<Integer> colorIds = new HashSet<>(
            jdbc.sql("""
                SELECT color_id
                FROM lost_item_colors
                WHERE lost_item_id = :itemId
                """)
                .param("itemId", itemId)
                .query(Integer.class)
                .list()
        );

        //AdminItemDetailのインスタンスを生成
        return new AdminItemDetail(
            baseItemDetail.id(),
            baseItemDetail.itemNo(),
            baseItemDetail.academicYear(),
            baseItemDetail.categoryId(),
            baseItemDetail.subcategoryId(),
            colorIds,
            baseItemDetail.foundDay(),
            baseItemDetail.foundTimeSlot(),
            baseItemDetail.buildingId(),
            baseItemDetail.floorId(),
            baseItemDetail.foundPlace(),
            baseItemDetail.isPublic(),
            baseItemDetail.itemStatus(),
            baseItemDetail.createdDay(),
            images,
            baseItemDetail.returnInfo(),
            baseItemDetail.disposedAt()
        );
    }

    //拾得物Noを使用した拾得物検索
    public AdminLostItems searchAdminItems(Integer itemNo, ItemStatus status, Integer page, Integer size) {
        AdminLostItems result = new AdminLostItems();
        List<AdminLostItems.ItemWithImagePath> items = new ArrayList<>();
        StringBuilder whereSql = new StringBuilder(" WHERE li.item_no = :itemNo");
        Map<String, Object> params = new HashMap<>();
        params.put("itemNo", itemNo);
        if (status != null) {
            whereSql.append(" AND li.item_status = :status");
            params.put("status", status.getValue());
        }

        //検索実行
        List<SearchItemData> foundItems = jdbc.sql("""
            SELECT
                li.id AS item_id,
                li.item_no,
                li.academic_year,
                c.name AS category,
                sc.name AS subcategory,
                li.is_public,
                li.item_status,
                li.found_day,
                li.building_id,
                li.floor_id,
                li.found_time_slot,
                li.found_place,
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
            """ + whereSql + "\n" + """
            ORDER BY li.academic_year DESC, li.item_no DESC, li.id DESC
            LIMIT :size OFFSET :offset
        """)
        .params(params)
        .param("size", size)
        .param("offset", (long) page * size)
        .query((rs, rowNum) -> new SearchItemData(
            rs.getObject("item_id", Integer.class),
            rs.getObject("item_no", Integer.class),
            rs.getObject("academic_year", Integer.class),
            rs.getString("category"),
            rs.getString("subcategory"),
            rs.getBoolean("is_public"),
            rs.getString("item_status"),
            rs.getObject("found_day", LocalDate.class),
            rs.getObject("building_id", Integer.class),
            rs.getObject("floor_id", Integer.class),
            rs.getObject("found_time_slot", Integer.class),
            rs.getString("found_place"),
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

        //検索結果をからdtoへ格納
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

            //AdminItemCard生成
            AdminItemCard card = new AdminItemCard(
                item.itemId(),
                item.itemNo(),
                item.academicYear(),
                item.category(),
                item.subcategory(),
                itemColors,
                item.isPublic(),
                ItemStatus.fromValue(item.itemStatus()),
                item.foundDay(),
                item.buildingId(),
                item.floorId(),
                item.foundTimeSlot(),
                item.foundPlace(),
                thumbnailImageId,
                null
            );

            // ItemWithImagePathを生成
            AdminLostItems.ItemWithImagePath itemWithImagePath =
                new AdminLostItems.ItemWithImagePath();

            itemWithImagePath.setAdminItemCard(card);
            itemWithImagePath.setImagePath(imagePath);

            items.add(itemWithImagePath);
        }

        //検索件数を取得
        Long totalElements = jdbc.sql("""
            SELECT COUNT(*)
            FROM lost_items li
            """ + whereSql)
        .params(params)
        .query(Long.class)
        // .single();
        .optional()
        .orElse(null);

        //setterの設定
        result.setItems(items);
        result.setPage(page);
        result.setSize(AdminItemsPage.SizeEnum.fromValue(size));
        result.setTotalElements(totalElements);
        result.setTotalPages((int) Math.ceil((double) totalElements / size));

        return result;
    }

    //その他条件を使用し拾得物検索
    public AdminLostItems searchAdminItems(Integer categoryId, List<Integer> subcategoryIds,
            List<Integer> colorIds, LocalDate foundDay, Integer buildingId, Integer floorId,
            ItemStatus status, Integer page, Integer size) {

        AdminLostItems result = new AdminLostItems();
        List<AdminLostItems.ItemWithImagePath> items = new ArrayList<>();

        // 検索条件を動的に構築
        StringBuilder whereSql = new StringBuilder(" WHERE 1=1");
        Map<String, Object> params = new HashMap<>();

        if (status != null) {
            whereSql.append(" AND li.item_status = :status");
            params.put("status", status.getValue());
        }

        if (categoryId != null) {
            whereSql.append(" AND li.category_id = :categoryId");
        }

        if (subcategoryIds != null && !subcategoryIds.isEmpty()) {
            whereSql.append(" AND li.subcategory_id IN (:subcategoryIds)");
        }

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

        if (foundDay != null) {
            whereSql.append(" AND li.found_day = :foundDay");
        }

        if (buildingId != null) {
            whereSql.append(" AND li.building_id = :buildingId");
        }

        if (floorId != null) {
            whereSql.append(" AND li.floor_id = :floorId");
        }

        // 検索結果を取得
        List<SearchItemData> foundItems = jdbc.sql("""
            SELECT
                li.id AS item_id,
                li.item_no,
                li.academic_year,
                c.name AS category,
                sc.name AS subcategory,
                li.is_public,
                li.item_status,
                li.found_day,
                li.building_id,
                li.floor_id,
                li.found_time_slot,
                li.found_place,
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
            """ + whereSql + "\n" + """
            ORDER BY li.academic_year DESC, li.item_no DESC, li.id DESC
            LIMIT :size OFFSET :offset
            """)
            .params(params)
            .param("categoryId", categoryId)
            .param("subcategoryIds", subcategoryIds)
            .param("colorIds", colorIds)
            .param("foundDay", foundDay)
            .param("buildingId", buildingId)
            .param("floorId", floorId)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((rs, rowNum) -> new SearchItemData(
                rs.getObject("item_id", Integer.class),
                rs.getObject("item_no", Integer.class),
                rs.getObject("academic_year", Integer.class),
                rs.getString("category"),
                rs.getString("subcategory"),
                rs.getBoolean("is_public"),
                rs.getString("item_status"),
                rs.getObject("found_day", LocalDate.class),
                rs.getObject("building_id", Integer.class),
                rs.getObject("floor_id", Integer.class),
                rs.getObject("found_time_slot", Integer.class),
                rs.getString("found_place"),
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

        // 検索結果をDTOへ格納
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

            // AdminItemCard生成
            AdminItemCard card = new AdminItemCard(
                item.itemId(),
                item.itemNo(),
                item.academicYear(),
                item.category(),
                item.subcategory(),
                itemColors,
                item.isPublic(),
                ItemStatus.fromValue(item.itemStatus()),
                item.foundDay(),
                item.buildingId(),
                item.floorId(),
                item.foundTimeSlot(),
                item.foundPlace(),
                thumbnailImageId,
                null
            );

            // ItemWithImagePathを生成
            AdminLostItems.ItemWithImagePath itemWithImagePath =
                new AdminLostItems.ItemWithImagePath();

            itemWithImagePath.setAdminItemCard(card);
            itemWithImagePath.setImagePath(imagePath);

            items.add(itemWithImagePath);
        }

        // 検索件数を取得
        Long totalElements = jdbc.sql("""
            SELECT COUNT(*)
            FROM lost_items li
            """ + whereSql)
            .params(params)
            .param("categoryId", categoryId)
            .param("subcategoryIds", subcategoryIds)
            .param("colorIds", colorIds)
            .param("foundDay", foundDay)
            .param("buildingId", buildingId)
            .param("floorId", floorId)
            .query(Long.class)
            .single();

        // setterの設定
        result.setItems(items);
        result.setPage(page);
        result.setSize(AdminItemsPage.SizeEnum.fromValue(size));
        result.setTotalElements(totalElements);
        result.setTotalPages((int) Math.ceil((double) totalElements / size));

        return result;
    }
}
