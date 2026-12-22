package com.sabapuro.lostfound.adminsearchiitem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.dto.AdminLostItems;
import com.sabapuro.lostfound.dto.ItemStatus;

class AdminSearchItemRepositoryTest {
    private JdbcClient jdbc;
    private AdminSearchItemRepository repository;

    @BeforeEach
    void setUp() {
        jdbc = JdbcClient.create(new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        repository = new AdminSearchItemRepository(jdbc, mock(ImageStorageService.class));
        jdbc.sql("CREATE TABLE categories (id INT PRIMARY KEY, name VARCHAR(20))").update();
        jdbc.sql("CREATE TABLE subcategories (id INT PRIMARY KEY, name VARCHAR(50))").update();
        jdbc.sql("CREATE TABLE colors (id INT PRIMARY KEY, name VARCHAR(20))").update();
        jdbc.sql("CREATE TABLE lost_item_colors (lost_item_id INT, color_id INT)").update();
        jdbc.sql("CREATE TABLE image_paths (id INT PRIMARY KEY, lost_item_id INT, path VARCHAR(200))").update();
        jdbc.sql("""
                CREATE TABLE lost_items (
                    id INT PRIMARY KEY, item_no INT, academic_year INT, category_id INT,
                    subcategory_id INT, is_public BOOLEAN, item_status VARCHAR(20),
                    found_day DATE, building_id INT, floor_id INT, found_time_slot INT,
                    found_place VARCHAR(50))
                """).update();
        jdbc.sql("INSERT INTO categories VALUES (1, 'かばん')").update();
    }

    @AfterEach
    void tearDown() {
        jdbc.sql("SHUTDOWN").update();
    }

    @ParameterizedTest
    @ValueSource(booleans = { false, true })
    void omittedStatusIncludesAllStatusesAndPrivateItems(boolean byNumber) {
        String[] statuses = { "保管中", "処分予定", "返却済み", "処分済み" };
        for (int i = 0; i < statuses.length; i++) {
            item(i + 1, 7, 2023 + i, statuses[i]);
        }
        var result = search(byNumber, null, 0);
        assertThat(result.getItems()).extracting(item -> item.getAdminItemCard().getItemId())
                .containsExactly(4, 3, 2, 1);
        assertThat(result.getItems()).anyMatch(item -> !item.getAdminItemCard().getIsPublic());
        assertThat(result.getTotalElements()).isEqualTo(4);
        assertThat(result.getTotalPages()).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(booleans = { false, true })
    void specifiedStatusFiltersBothItemsAndCount(boolean byNumber) {
        item(1, 7, 2025, "保管中");
        item(2, 7, 2026, "返却済み");
        var result = search(byNumber, ItemStatus.fromValue("返却済み"), 0);
        assertThat(result.getItems()).extracting(item -> item.getAdminItemCard().getItemId())
                .containsExactly(2);
        assertThat(result.getTotalElements()).isEqualTo(1);
        assertThat(result.getTotalPages()).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(booleans = { false, true })
    void pagesStartAtZeroAndKeepTheSameTotal(boolean byNumber) {
        for (int id = 1; id <= 12; id++) {
            item(id, 7, 2000 + id, "保管中");
        }
        var first = search(byNumber, null, 0);
        assertThat(first.getItems()).extracting(item -> item.getAdminItemCard().getItemId())
                .containsExactly(12, 11, 10, 9, 8, 7, 6, 5, 4, 3);
        assertThat(first.getPage()).isZero();
        assertThat(first.getTotalElements()).isEqualTo(12);
        assertThat(first.getTotalPages()).isEqualTo(2);
        var second = search(byNumber, null, 1);
        assertThat(second.getItems()).extracting(item -> item.getAdminItemCard().getItemId())
                .containsExactly(2, 1);
        assertThat(second.getPage()).isEqualTo(1);
        assertThat(second.getTotalElements()).isEqualTo(12);
        assertThat(second.getTotalPages()).isEqualTo(2);
        assertThat(search(byNumber, null, 2).getItems()).isEmpty();
    }

    @Test
    void conditionSearchSortsByYearThenNumberThenId() {
        item(1, 9, 2025, "保管中");
        item(2, 1, 2026, "保管中");
        item(3, 2, 2026, "保管中");
        // 同順位の内部IDによる順序も確認するため、テスト用DBでは年度別No.の重複を許可。
        item(4, 2, 2026, "保管中");
        assertThat(search(false, null, 0).getItems())
                .extracting(item -> item.getAdminItemCard().getItemId()).containsExactly(4, 3, 2, 1);
    }

    @ParameterizedTest
    @ValueSource(booleans = { false, true })
    void noMatchesReturnEmptyItemsAndZeroPages(boolean byNumber) {
        var result = search(byNumber, null, 0);
        assertThat(result.getItems()).isEmpty();
        assertThat(result.getTotalElements()).isZero();
        assertThat(result.getTotalPages()).isZero();
    }

    private AdminLostItems search(boolean byNumber, ItemStatus status, int page) {
        if (byNumber) {
            return repository.searchAdminItems(7, status, page, 10);
        }
        return repository.searchAdminItems(1, null, null, null, null, null, status, page, 10);
    }

    private void item(int id, int itemNo, int academicYear, String status) {
        jdbc.sql("""
                INSERT INTO lost_items (id, item_no, academic_year, category_id, is_public,
                    item_status, found_day, building_id)
                VALUES (:id, :itemNo, :year, 1, :public, :status, DATE '2026-11-01', 1)
                """).param("id", id).param("itemNo", itemNo).param("year", academicYear)
                .param("public", id % 2 == 0).param("status", status).update();
        jdbc.sql("INSERT INTO image_paths VALUES (:id, :id, :path)")
                .param("id", id).param("path", "image-" + id).update();
    }
}
