package com.sabapuro.lostfound.options;

import java.util.List;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.BuildingOption;
import com.sabapuro.lostfound.dto.CategoryOption;
import com.sabapuro.lostfound.dto.ColorOption;
import com.sabapuro.lostfound.dto.FloorOption;
import com.sabapuro.lostfound.dto.FoundItemCreateData;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.OptionsResponse;
import com.sabapuro.lostfound.dto.SubcategoryOption;

@Repository
public class ItemMasterRepository {
    private final JdbcClient jdbc;

    public ItemMasterRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public OptionsResponse getOptions() {
        return new OptionsResponse(
                jdbc.sql("SELECT id, name FROM categories ORDER BY id")
                        .query((rs, row) -> new CategoryOption(rs.getInt("id"), rs.getString("name"))).list(),
                jdbc.sql("SELECT id, name, category_id FROM subcategories ORDER BY id")
                        .query((rs, row) -> new SubcategoryOption(rs.getInt("id"), rs.getString("name"), rs.getInt("category_id"))).list(),
                jdbc.sql("SELECT id, name FROM colors ORDER BY id")
                        .query((rs, row) -> new ColorOption(rs.getInt("id"), rs.getString("name"))).list(),
                jdbc.sql("SELECT id, name FROM buildings ORDER BY id")
                        .query((rs, row) -> new BuildingOption(rs.getInt("id"), rs.getString("name"))).list(),
                jdbc.sql("SELECT id, name, building_id FROM floors ORDER BY id")
                        .query((rs, row) -> new FloorOption(rs.getInt("id"), rs.getString("name"), rs.getInt("building_id"))).list());
    }

    public void validateSearchFilters(Integer categoryId, List<Integer> subcategoryIds, List<Integer> colorIds,
            Integer buildingId, Integer floorId) {
        if (categoryId != null && !jdbc.sql("SELECT EXISTS (SELECT 1 FROM categories WHERE id = :id)")
                .param("id", categoryId).query(Boolean.class).single()) {
            throw new InvalidRequestException("存在するカテゴリを選択してください");
        }
        if (subcategoryIds != null && !subcategoryIds.isEmpty() && !jdbc.sql("""
                SELECT id FROM subcategories
                WHERE category_id = :categoryId AND id IN (:subcategoryIds)
                """).param("categoryId", categoryId).param("subcategoryIds", subcategoryIds)
                .query(Integer.class).set().containsAll(subcategoryIds)) {
            throw new InvalidRequestException("サブカテゴリは指定したカテゴリに所属するものを選択してください");
        }
        if (colorIds != null && !colorIds.isEmpty() && !jdbc.sql("SELECT id FROM colors WHERE id IN (:ids)")
                .param("ids", colorIds).query(Integer.class).set().containsAll(colorIds)) {
            throw new InvalidRequestException("存在する色を選択してください");
        }
        if (buildingId != null && !jdbc.sql("SELECT EXISTS (SELECT 1 FROM buildings WHERE id = :id)")
                .param("id", buildingId).query(Boolean.class).single()) {
            throw new InvalidRequestException("存在する号館を選択してください");
        }
        if (floorId != null && !jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM floors WHERE id = :floorId AND building_id = :buildingId)
                """).param("floorId", floorId).param("buildingId", buildingId).query(Boolean.class).single()) {
            throw new InvalidRequestException("階は指定した号館に所属するものを選択してください");
        }
    }

    public void validateRegistration(FoundItemCreateData data) {
        validateSelection(data.getCategoryId(), data.getBuildingId(), data.getSubcategoryId(),
                data.getFloorId(), data.getColorIds());
    }

    public void validateLossReportMasters(Integer categoryId, Integer subcategoryId, Set<Integer> colorIds,
            Integer buildingId, Integer floorId) {
        validateSearchFilters(
                categoryId,
                subcategoryId == null ? List.of() : List.of(subcategoryId),
                List.copyOf(colorIds),
                buildingId,
                floorId);
    }

    public void validateReplacement(FoundItemReplaceData data) {
        validateSelection(data.getCategoryId(), data.getBuildingId(), data.getSubcategoryId(),
                data.getFloorId(), data.getColorIds());
    }

    private void validateSelection(int categoryId, int buildingId, Integer subcategoryId, Integer floorId,
            Set<Integer> colorIds) {
        boolean valid = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM categories WHERE id = :categoryId)
                  AND EXISTS (SELECT 1 FROM buildings WHERE id = :buildingId)
                  AND (CAST(:subcategoryId AS INTEGER) IS NULL OR EXISTS (
                    SELECT 1 FROM subcategories WHERE id = :subcategoryId AND category_id = :categoryId))
                  AND (CAST(:floorId AS INTEGER) IS NULL OR EXISTS (
                    SELECT 1 FROM floors WHERE id = :floorId AND building_id = :buildingId))
                """)
                .param("categoryId", categoryId).param("buildingId", buildingId)
                .param("subcategoryId", subcategoryId).param("floorId", floorId)
                .query(Boolean.class).single();
        if (!valid) throw invalidMaster();
        if (!colorIds.isEmpty()) {
            int count = jdbc.sql("SELECT COUNT(*) FROM colors WHERE id IN (:colorIds)")
                    .param("colorIds", colorIds).query(Integer.class).single();
            if (count != colorIds.size()) throw invalidMaster();
        }
    }

    private InvalidRequestException invalidMaster() {
        return new InvalidRequestException("分類・色・場所の選択肢または所属関係が不正です");
    }
}
