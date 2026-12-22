import './AdminSearchScreen.css';
import { AdminSearchBrand } from './AdminSearchBrand';
// src/pages/admin/AdminSearchDummyPage.tsx
import { useState, useMemo } from 'react';
// import { useNavigate } from 'react-router-dom';
import { AdminHeader } from '../../components/layout/AdminHeader';
import { SearchFilter } from '../../components/items/SearchFilter';
import type { SearchFilterValue } from '../../components/items/searchModel';
import { ItemTable } from '../../components/admin/ItemTable';
import type { AdminItemRow } from '../../components/admin/ItemTable';
import { Pagination } from '../../components/ui/Pagination';
import type { MultiSelectOption } from '../../components/ui/MultiSelect';
import type { CascadingOption } from '../../components/ui/CascadingSelect';
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog';

export default function AdminSearchDummyPage() {
//   const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const [filterValue, setFilterValue] = useState<SearchFilterValue>({
    itemNo: '', 
    categoryId: '', 
    subcategoryIds: [], 
    colorIds: [], 
    foundDay: '', 
    buildingId: '', 
    floorId: '', 
    status: ['保管中']
  });

  // 選択肢データの定義
  const statuses: readonly MultiSelectOption[] = [
    { value: '保管中', label: '保管中' },
    { value: '処分予定', label: '処分予定' },
    { value: '返却済み', label: '返却済み' },
    { value: '処分済み', label: '処分済み' },
  ];

  const categories: readonly MultiSelectOption[] = [
    { value: 'イヤホン', label: 'イヤホン' },
    { value: '書籍', label: '書籍' },
    { value: '衣類', label: '衣類' },
    { value: '充電器', label: '充電器' },
  ];

  const subcategories: readonly CascadingOption[] = [
    { value: 'ワイヤレス', label: 'ワイヤレス', parentValue: 'イヤホン' },
    { value: '教科書', label: '教科書', parentValue: '書籍' },
    { value: 'パーカー', label: 'パーカー', parentValue: '衣類' },
    { value: 'type-C', label: 'type-C', parentValue: '充電器' },
  ];

  const colors: readonly MultiSelectOption[] = [
    { value: '黒', label: '黒' },
    { value: '白', label: '白' },
    { value: '青', label: '青' },
  ];

  const buildings: readonly MultiSelectOption[] = [
    { value: '1号館', label: '1号館' },
    { value: '2号館', label: '2号館' },
    { value: '3号館', label: '3号館' },
    { value: '4号館', label: '4号館' },
  ];

  const floors: readonly CascadingOption[] = [
    { value: '1階', label: '1階', parentValue: '1号館' },
    { value: '3階', label: '3階', parentValue: '1号館' },
    { value: '101講義室', label: '101講義室', parentValue: '1号館' },
    { value: '2階', label: '2階', parentValue: '2号館' },
    { value: '5階', label: '5階', parentValue: '2号館' },
    { value: '202教室', label: '202教室', parentValue: '2号館' },
    { value: '1階', label: '1階', parentValue: '3号館' },
    { value: '2階', label: '2階', parentValue: '3号館' },
    { value: '3階', label: '3階', parentValue: '3号館' },
    { value: '4階', label: '4階', parentValue: '4号館' },
  ];

  // ご提示いただいたダミーデータに、検索用のプロパティ（statusなど）を付与
  const dummyRows = [
    { itemId: 1, itemNo: 1001, academicYear: 2026, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['黒'], location: '1号館 3階', foundDay: '2026-11-01', status: '保管中' },
    { itemId: 2, itemNo: 1002, academicYear: 2026, category: '書籍', subcategory: '教科書', colors: ['青', '白'], location: '2号館 5階', foundDay: '2026-11-02', status: '保管中' },
    { itemId: 3, itemNo: 1003, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['黒'], location: '3号館 2階', foundDay: '2026-11-04', status: '処分予定' },
    { itemId: 4, itemNo: 1004, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['白'], location: '学生食堂', foundDay: '2026-11-04', status: '返却済み' },
    { itemId: 5, itemNo: 1005, academicYear: 2026, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['黒', '白'], location: '図書館 2階', foundDay: '2026-11-05', status: '保管中' },
    { itemId: 6, itemNo: 1006, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['青'], location: '正門エントランス', foundDay: '2026-11-05', status: '保管中' },
    { itemId: 7, itemNo: 1007, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['黒'], location: '体育館 アリーナ', foundDay: '2026-11-05', status: '保管中' },
    { itemId: 8, itemNo: 1008, academicYear: 2026, category: '書籍', subcategory: '教科書', colors: ['白'], location: '1号館 101講義室', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 9, itemNo: 1009, academicYear: 2026, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['青'], location: '情報処理室', foundDay: '2026-11-06', status: '処分済み' },
    { itemId: 10, itemNo: 1010, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['黒', '青'], location: '4号館 4階', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 11, itemNo: 1011, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['白'], location: '中庭ベンチ', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 12, itemNo: 1012, academicYear: 2026, category: '書籍', subcategory: '教科書', colors: ['青'], location: '図書館 3階', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 13, itemNo: 1013, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['黒'], location: '2号館 202教室', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 14, itemNo: 1014, academicYear: 2026, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['白'], location: '生協売店前', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 15, itemNo: 1015, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['青', '白'], location: 'グラウンド', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 16, itemNo: 1016, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['黒'], location: '駐輪場', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 17, itemNo: 1017, academicYear: 2026, category: '書籍', subcategory: '教科書', colors: ['白'], location: '学生会館', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 18, itemNo: 1018, academicYear: 2026, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['青'], location: '研究棟 6階', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 19, itemNo: 1019, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['黒', '青'], location: '3号館 3階', foundDay: '2026-11-06', status: '保管中' },
    { itemId: 20, itemNo: 1020, academicYear: 2026, category: '充電器', subcategory: 'type-C', colors: ['白'], location: 'バスロータリー', foundDay: '2026-11-06', status: '保管中' },
  ];

  // 検索・絞り込みのロジック
  const filteredRows = useMemo(() => {
    return dummyRows.filter(row => {
      // 1. 拾得物No
      if (filterValue.itemNo && !row.itemNo.toString().includes(filterValue.itemNo)) {
        return false;
      }
      // 2. カテゴリ
      if (filterValue.categoryId && row.category !== filterValue.categoryId) {
        return false;
      }
      // 3. サブカテゴリ
      if (filterValue.subcategoryIds.length > 0 && !filterValue.subcategoryIds.includes(row.subcategory)) {
        return false;
      }
      // 4. 色
      if (filterValue.colorIds.length > 0) {
        const hasColor = filterValue.colorIds.some(c => row.colors.includes(c));
        if (!hasColor) return false;
      }
      // 5. 拾得日
      if (filterValue.foundDay && row.foundDay !== filterValue.foundDay) {
        return false;
      }
      // 6. 号館（location文字列に号館が含まれているかで判定）
      if (filterValue.buildingId && !row.location.includes(filterValue.buildingId)) {
        return false;
      }
      // 7. 階（location文字列に階・教室名などが含まれているかで判定）
      if (filterValue.floorId && !row.location.includes(filterValue.floorId)) {
        return false;
      }
      // 8. ステータス
    if (filterValue.status.length > 0 && !filterValue.status.includes(row.status)) {
    return false;   
    }
      return true;
    });
  }, [filterValue]);

  const pagedRows = useMemo(() => {
    const start = page * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const handleSearch = (value: SearchFilterValue) => {
    setFilterValue(value);
    setPage(0);
  };

  const handleReset = () => {
    setFilterValue({
    itemNo: '', 
    categoryId: '', 
    subcategoryIds: [], 
    colorIds: [], 
    foundDay: '', 
    buildingId: '', 
    floorId: '', 
    status: ['保管中']
    });
    setPage(0);
  };

  const handleRowAction = (row: AdminItemRow) => {
    alert(`行ID ${row.itemId} (No.${row.itemNo}) がクリックされました`);
  };

  return (
    <div className="a02-screen ui-theme" data-ui-theme="admin" style={{ minHeight: "100vh" }}>
      <AdminHeader brand={<AdminSearchBrand />} userLabel="管理者（ダミー検索確認用）" onLogout={() => setLogoutConfirmOpen(true)} />

      <main className="a02-main">
        <div className="a02-search">
          <div className="a02-search__content" style={{ maxWidth: "1760px", margin: "0 auto", width: "100%" }}>
            
            <h1 className="fs-3 fw-bold mb-2">
              拾得物検索（ダミーデータ確認用）
            </h1>
            
            <div className="a02-filter">
              <SearchFilter
                variant="admin" locationPair
                value={filterValue}
                onChange={(val) => setFilterValue(val)}
                onSearch={handleSearch}
                onReset={handleReset}
                categories={categories}
                subcategories={subcategories}
                colors={colors}
                buildings={buildings}
                floors={floors}
                statuses={statuses}
                theme="admin"
              />
            </div>
          </div>
        </div>

        <div className="a02-results">
          <div className="a02-toolbar" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <h2 className="fs-3 fw-bold mb-0">
              検索結果
            </h2>
            <div className="a02-count">
              <span className="a02-count__text">全{filteredRows.length}件中</span>
              <div className="a02-count__select">
                <select 
                  value={pageSize} 
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  aria-label="1ページの表示件数"
                >
                  <option value={10}>10件</option>
                  <option value={20}>20件</option>
                  <option value={50}>50件</option>
                </select>
              </div>
              <span className="a02-count__text">表示</span>
            </div>
          </div>

          <div className="self-stretch w-100" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <ItemTable 
              rows={pagedRows} 
              onRowAction={handleRowAction}
              actionLabel="編集・返却"
              caption=""
              theme="admin"
              emptyMessage="該当する拾得物がありません"
            />
          </div>

          <div className="self-stretch d-flex justify-content-center mt-4 w-100" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <Pagination
              page={page}
              totalPages={Math.ceil(filteredRows.length / pageSize) || 1}
              onPageChange={(newPage) => setPage(newPage)}
              theme="admin"
            />
          </div>
        </div>
      </main>

      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        busy={false}
        errorMessage=""
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}