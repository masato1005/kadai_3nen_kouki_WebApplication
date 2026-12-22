package com.sabapuro.lostfound.bookmark;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.BookmarksPage;
import com.sabapuro.lostfound.dto.NotHeldRelatedCard;
import com.sabapuro.lostfound.dto.PrivateRelatedCard;
import com.sabapuro.lostfound.dto.PublicRelatedCard;
import com.sabapuro.lostfound.dto.RelatedItemCard;

@Repository
public class BookmarkRepository {
    private static final int PAGE_SIZE = 20;

    private final JdbcClient jdbc;
    private final ImageStorageService images;

    private record ItemRow(int id, int itemNo, int academicYear, String status, boolean isPublic,
            String category, String subcategory, Integer imageId, String imagePath) {
        boolean isPublicHeld() {
            return isPublic && "保管中".equals(status);
        }
    }

    private record ItemState(boolean isPublic, String status) {
    }

    public BookmarkRepository(JdbcClient jdbc, ImageStorageService images) {
        this.jdbc = jdbc;
        this.images = images;
    }

    // COUNT・ページ抽出・色の取得で同じ時点の関連と公開状態を参照する。
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public BookmarksPage getBookmarks(String studentId, BookmarkSearchRequest request) {
        if (request.page() < 0) {
            throw new InvalidRequestException("ページは0以上を指定してください");
        }
        List<Integer> subcategories = normalizedIds(request.subcategoryIds());
        List<Integer> colors = normalizedIds(request.colorIds());
        validateFilters(request.categoryId(), subcategories, colors);

        StringBuilder from = new StringBuilder("""
                FROM bookmarks b
                JOIN lost_items li ON li.id = b.lost_item_id
                WHERE b.student_id = :studentId
                """);
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("studentId", studentId);

        // 分類指定がないときは非公開・非保管中も残す。カテゴリ自体は必須ではない。
        if (request.categoryId() != null || !subcategories.isEmpty() || !colors.isEmpty()) {
            from.append(" AND li.is_public = TRUE AND li.item_status = '保管中'");
        }
        if (request.categoryId() != null) {
            from.append(" AND li.category_id = :categoryId");
            parameters.put("categoryId", request.categoryId());
        }
        if (!subcategories.isEmpty()) {
            from.append(" AND li.subcategory_id IN (:subcategoryIds)");
            parameters.put("subcategoryIds", subcategories);
        }
        if (!colors.isEmpty()) {
            from.append("""
                     AND EXISTS (SELECT 1 FROM lost_item_colors lic
                                 WHERE lic.lost_item_id = li.id AND lic.color_id IN (:colorIds))
                    """);
            parameters.put("colorIds", colors);
        }

        long total = jdbc.sql("SELECT COUNT(*) " + from).params(parameters).query(Long.class).single();
        // 件数取得にも同じWHEREを使い、空・範囲外ページでも正しい総件数を返す。
        String pageSql = """
                SELECT li.id, li.item_no, li.academic_year, li.item_status, li.is_public,
                       c.name AS category, sc.name AS subcategory,
                       ip.id AS image_id, ip.path AS image_path
                FROM (
                    SELECT li.*, b.created_at AS bookmarked_at
                """ + from + """
                    ORDER BY b.created_at DESC, li.id DESC
                    LIMIT :size OFFSET :offset
                ) li
                JOIN categories c ON c.id = li.category_id
                LEFT JOIN subcategories sc ON sc.id = li.subcategory_id
                LEFT JOIN image_paths ip ON ip.id = (
                    SELECT MIN(p.id) FROM image_paths p WHERE p.lost_item_id = li.id
                ) AND li.is_public = TRUE AND li.item_status = '保管中'
                ORDER BY li.bookmarked_at DESC, li.id DESC
                """;
        Map<String, Object> pageParameters = new HashMap<>(parameters);
        pageParameters.put("size", PAGE_SIZE);
        pageParameters.put("offset", (long) request.page() * PAGE_SIZE);
        List<ItemRow> rows = jdbc.sql(pageSql).params(pageParameters).query((rs, rowNum) -> new ItemRow(
                rs.getInt("id"), rs.getInt("item_no"), rs.getInt("academic_year"),
                rs.getString("item_status"), rs.getBoolean("is_public"), rs.getString("category"),
                rs.getString("subcategory"), rs.getObject("image_id", Integer.class), rs.getString("image_path")))
                .list();

        Map<Integer, Set<String>> itemColors = getPublicColors(rows);
        List<RelatedItemCard> cards = rows.stream().map(row -> toCard(row, itemColors)).toList();
        return new BookmarksPage(cards, request.page(), BookmarksPage.SizeEnum.NUMBER_20,
                total, (int) ((total + PAGE_SIZE - 1) / PAGE_SIZE));
    }

    // Serviceの既存インターフェースを保ち、状態確認からINSERTまでロックを保持する。
    @Transactional
    public void createBookmark(String studentId, int itemId) {
        ItemState state = jdbc.sql("""
                SELECT is_public, item_status FROM lost_items WHERE id = :itemId FOR UPDATE
                """).param("itemId", itemId)
                .query((rs, rowNum) -> new ItemState(rs.getBoolean("is_public"), rs.getString("item_status")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!state.isPublic() || !"保管中".equals(state.status())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        // 重複は複合PKで検出し、既存の共通例外処理が409へ変換する。
        jdbc.sql("INSERT INTO bookmarks (student_id, lost_item_id) VALUES (:studentId, :itemId)")
                .param("studentId", studentId).param("itemId", itemId).update();
    }

    public void deleteBookmark(String studentId, int itemId) {
        int deleted = jdbc.sql("DELETE FROM bookmarks WHERE student_id = :studentId AND lost_item_id = :itemId")
                .param("studentId", studentId).param("itemId", itemId).update();
        if (deleted == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    private Map<Integer, Set<String>> getPublicColors(List<ItemRow> rows) {
        List<Integer> ids = rows.stream().filter(ItemRow::isPublicHeld).map(ItemRow::id).toList();
        Map<Integer, Set<String>> result = new HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.sql("""
                    SELECT lic.lost_item_id, c.name
                    FROM lost_item_colors lic JOIN colors c ON c.id = lic.color_id
                    WHERE lic.lost_item_id IN (:ids) ORDER BY lic.lost_item_id, c.id
                    """).param("ids", ids).query((rs, rowNum) -> {
                        result.computeIfAbsent(rs.getInt("lost_item_id"), key -> new LinkedHashSet<>())
                                .add(rs.getString("name"));
                        return rs.getInt("lost_item_id");
                    }).list();
        }
        return result;
    }

    private RelatedItemCard toCard(ItemRow row, Map<Integer, Set<String>> colors) {
        // 非保管中を非公開より優先し、制限カードの分類・画像はすべてnullにする。
        if (!"保管中".equals(row.status())) {
            return new NotHeldRelatedCard(row.id(), row.itemNo(), row.academicYear(), null, null, null,
                    NotHeldRelatedCard.DisplayStateEnum.NOT_HELD, false, null, null);
        }
        if (!row.isPublic()) {
            return new PrivateRelatedCard(row.id(), row.itemNo(), row.academicYear(), null, null, null,
                    PrivateRelatedCard.DisplayStateEnum.PRIVATE_HELD, false, null, null);
        }
        if (row.imageId() == null || row.imagePath() == null) {
            throw new IllegalStateException("公開拾得物の代表画像がありません");
        }
        return new PublicRelatedCard(row.id(), row.itemNo(), row.academicYear(), row.category(), row.subcategory(),
                colors.getOrDefault(row.id(), Set.of()), PublicRelatedCard.DisplayStateEnum.PUBLIC_HELD, true,
                row.imageId(), images.getImage(row.imagePath()));
    }

    private List<Integer> normalizedIds(List<Integer> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        if (ids.stream().anyMatch(id -> id == null || id < 1)) {
            throw invalidFilter();
        }
        return List.copyOf(new LinkedHashSet<>(ids));
    }

    private void validateFilters(Integer categoryId, List<Integer> subcategories, List<Integer> colors) {
        if (categoryId != null && (categoryId < 1 || !jdbc.sql("SELECT EXISTS (SELECT 1 FROM categories WHERE id = :id)")
                .param("id", categoryId).query(Boolean.class).single())) {
            throw invalidFilter();
        }
        if (!subcategories.isEmpty()) {
            String sql = "SELECT COUNT(*) FROM subcategories WHERE id IN (:ids)";
            Map<String, Object> parameters = new HashMap<>();
            parameters.put("ids", subcategories);
            if (categoryId != null) {
                sql += " AND category_id = :categoryId";
                parameters.put("categoryId", categoryId);
            }
            if (jdbc.sql(sql).params(parameters).query(Integer.class).single() != subcategories.size()) {
                throw invalidFilter();
            }
        }
        if (!colors.isEmpty() && jdbc.sql("SELECT COUNT(*) FROM colors WHERE id IN (:ids)")
                .param("ids", colors).query(Integer.class).single() != colors.size()) {
            throw invalidFilter();
        }
    }

    private InvalidRequestException invalidFilter() {
        return new InvalidRequestException("分類・色の選択肢または所属関係が不正です");
    }
}
