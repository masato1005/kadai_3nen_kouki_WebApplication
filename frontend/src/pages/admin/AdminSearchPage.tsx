import { useAdminSearchMemory } from './adminSearchMemory'
import './AdminSearchScreen.css';
import { AdminSearchBrand } from './AdminSearchBrand';
import { useState, useLayoutEffect, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AdminHeader } from '../../components/layout/AdminHeader';
import { SearchFilter } from '../../components/items/SearchFilter';
import type { SearchFilterValue } from '../../components/items/searchModel';
import { ItemTable } from '../../components/admin/ItemTable';
import type { AdminItemRow } from '../../components/admin/ItemTable';
import { Pagination } from '../../components/ui/Pagination';
import type { MultiSelectOption } from '../../components/ui/MultiSelect';
import type { CascadingOption } from '../../components/ui/CascadingSelect';
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog';
import { useAdminAuth } from '../../auth/AdminAuthContext';
import { adminErrorMessage } from '../../api/adminAuth';
import { searchAdminItems, getItemOptions } from '../../api/adminAuth.ts';
import type { ItemOptions } from '../../api/adminAuth.ts';
import { emptySearchValue } from '../../components/items/searchModel';
import { ADMIN_ITEM_STATUSES } from '../../api/adminSearchQuery';
import type { AdminFoundItem, AdminSearchParams } from '../../api/adminSearchQuery';
import { reissueImageUrl } from '../../api/studentItems';

const designTokens = {
  colors: {
    textPrimary: "#000000",
    textSecondary: "#676767",
    adminMain: "#DD6B20",
    borderOutline: "#78716c",
  },
};

export default function AdminSearchPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAdminAuth();

  const memory = useAdminSearchMemory();
  const [restored] = useState(() => memory.restore());
  const restorePosition = useRef(restored);
  const cachedQuery = useRef(restored ? { filter: restored.filter, page: restored.page, size: restored.size } : undefined);
  const scrollToResults = useRef(false);
  const draft = useRef(restored?.draft ?? { ...emptySearchValue(), status: [] });
  const collapsed = useRef(restored?.collapsed ?? false);
  const [formValue, setFormValue] = useState(restored?.draft ?? { ...emptySearchValue(), status: [] });
  const [page, setPage] = useState(restored?.page ?? 0);
  const [pageSize, setPageSize] = useState<number>(restored?.size ?? 10);
  const [loading, setLoading] = useState(!restored || memory.hasPending());
  const [error, setError] = useState<string | undefined>(undefined);

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);

  const initialFilters = () => ({ ...emptySearchValue(), status: [] })
  const [filterValue, setFilterValue] = useState<SearchFilterValue>(restored?.filter ?? initialFilters)
  const requestSequence = useRef(0)
  const [imageStates, setImageStates] = useState<Record<number, { url: string; retryKey: number; error: boolean }>>({})
  const attemptedImages = useRef(new Set<number>())
  async function retryImage(imageId: number) {
    if (attemptedImages.current.has(imageId)) return
    attemptedImages.current.add(imageId)
    try {
      const url = await reissueImageUrl(imageId)
      setImageStates(current => ({ ...current, [imageId]: { url, retryKey: 1, error: false } }))
    } catch {
      setImageStates(current => ({ ...current, [imageId]: { url: '', retryKey: 0, error: true } }))
    }
  }

const [apiItems, setApiItems] = useState<AdminFoundItem[]>(restored?.items ?? []);
const [options, setOptions] = useState<ItemOptions | null>(restored?.options ?? null);
const [optionsError, setOptionsError] = useState<string | undefined>(undefined);

useEffect(() => {
  if (restored?.options) return;
  let ignore = false;
  getItemOptions()
    .then(value => { if (!ignore) setOptions(value); })
    .catch(() => {
      if (!ignore) setOptionsError('選択肢の取得に失敗しました。画面を再読み込みしてください。');
    });
  return () => { ignore = true; };
}, [restored]);

const statuses: readonly MultiSelectOption[] = ADMIN_ITEM_STATUSES.map(value => ({ value, label: value }));
const categories = useMemo<readonly MultiSelectOption[]>(
  () => (options?.categories ?? []).map(c => ({ value: String(c.id), label: c.name })), [options]);
const subcategories = useMemo<readonly CascadingOption[]>(
  () => (options?.subcategories ?? []).map(s => ({ value: String(s.id), label: s.name, parentValue: String(s.categoryId) })), [options]);
const colors = useMemo<readonly MultiSelectOption[]>(
  () => (options?.colors ?? []).map(c => ({ value: String(c.id), label: c.name })), [options]);
const buildings = useMemo<readonly MultiSelectOption[]>(
  () => (options?.buildings ?? []).map(b => ({ value: String(b.id), label: b.name })), [options]);
const floors = useMemo<readonly CascadingOption[]>(
  () => (options?.floors ?? []).map(f => ({ value: String(f.id), label: f.name, parentValue: String(f.buildingId) })), [options]);

// 号館・階の名称はAPI-05で解決する（IDを場所の表示に使わない）
const rows = useMemo<AdminItemRow[]>(() => {
  const buildingName = new Map((options?.buildings ?? []).map(b => [b.id, b.name]));
  const floorName = new Map((options?.floors ?? []).map(f => [f.id, f.name]));
  return apiItems.map(item => ({
    itemId: item.itemId,
    itemNo: item.itemNo,
    academicYear: item.academicYear,
    category: item.category,
    subcategory: item.subcategory,
    colors: item.colors,
    location: [buildingName.get(item.buildingId), item.floorId != null ? floorName.get(item.floorId) : undefined, item.foundPlace]
      .filter(Boolean).join(' '),
    foundDay: item.foundDay,
    itemStatus: item.itemStatus, isPublic: item.isPublic,
    photo: { src: imageStates[item.thumbnailImageId]?.url || item.thumbnailUrl, alt: `No.${item.itemNo}の代表写真` },
    imageRetryKey: imageStates[item.thumbnailImageId]?.retryKey,
    imageState: imageStates[item.thumbnailImageId]?.error ? 'error' : undefined,
    onImageError: () => { void retryImage(item.thumbnailImageId) },
  }));
}, [apiItems, options, imageStates]);  const [totalCount, setTotalCount] = useState(restored?.total ?? 0);
  const [totalPages, setTotalPages] = useState(restored?.pages ?? 0);

  // API-22 を用いた検索・一覧取得処理
  const fetchSearchResults = useCallback(async (currentFilter: SearchFilterValue, currentPage: number, size: number) => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(undefined);
    let adjusted = false;
    try {
      const params: AdminSearchParams = {
        page: currentPage, size, itemNo: currentFilter.itemNo.trim() || undefined,
        categoryId: currentFilter.categoryId || undefined, subcategoryIds: currentFilter.subcategoryIds,
        colorIds: currentFilter.colorIds, foundDay: currentFilter.foundDay || undefined,
        buildingId: currentFilter.buildingId || undefined, floorId: currentFilter.floorId || undefined,
        status: currentFilter.status[0],
      }
      const response = await searchAdminItems(params)
      if (sequence !== requestSequence.current) return
      if (currentPage > 0 && currentPage >= response.totalPages) {
        adjusted = true; setPage(Math.max(0, response.totalPages - 1)); return;
      }
      setApiItems(response.items);
      setTotalCount(response.totalElements || 0);
      setTotalPages(response.totalPages || 0);
    } catch {
      if (sequence !== requestSequence.current) return
      setApiItems([]); setTotalCount(0); setTotalPages(0);
      setError('拾得物一覧の取得に失敗しました。時間をおいて再度お試しください。');
    } finally {
      if (sequence === requestSequence.current && !adjusted) setLoading(false);
    }
  }, [setApiItems]);

  // 成功後の詳細取得がまだ完了していない場合のみ、対象行の情報を補完する。
  const [reconcileRevision, setReconcileRevision] = useState(0);
  useEffect(() => {
    if (!restored) return;
    let active = true;
    void memory.refreshUpdatedItems().then(snapshot => {
      if (!active || !snapshot) return;
      setApiItems(snapshot.items); setTotalCount(snapshot.total); setTotalPages(snapshot.pages);
      setError(undefined);
    }).catch(() => {
      if (active) setError('更新した拾得物の情報を取得できませんでした。再試行してください。');
    }).finally(() => { if (active) setLoading(false) });
    return () => { active = false };
  }, [memory, restored, reconcileRevision]);

  // フィルタ条件、ページ、表示件数が変更されたときにAPIを呼び出し
  useEffect(() => {
    const sequenceRef = requestSequence;
    const cached = cachedQuery.current;
    // Keep this guard across StrictMode effect replay; explicit query changes leave the cache.
    if (cached && cached.filter === filterValue && cached.page === page && cached.size === pageSize) return;
    cachedQuery.current = undefined;
    if (location.pathname === '/admin/search') void fetchSearchResults(filterValue, page, pageSize);
    return () => { sequenceRef.current++; };
  }, [filterValue, page, pageSize, fetchSearchResults, location.key, location.pathname]);

  useLayoutEffect(() => {
    if (loading || (!options && !optionsError)) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const saved = restorePosition.current;
        if (saved) {
          const scroller = document.querySelector('.a02-screen .lf-admin-table__scroll');
          if (scroller) scroller.scrollLeft = saved.horizontal;
          const anchor = document.querySelector<HTMLElement>('.a02-screen [data-item-id="' + saved.itemId + '"]');
          const y = anchor ? window.scrollY + anchor.getBoundingClientRect().top - saved.top : saved.y;
          window.scrollTo({ left: saved.x, top: Math.max(0, y), behavior: 'instant' });
          restorePosition.current = undefined;
        } else if (scrollToResults.current) {
          const results = document.querySelector('.a02-results');
          const header = document.querySelector('.a02-screen .lf-header')?.getBoundingClientRect().height ?? 0;
          if (results) window.scrollTo({ top: Math.max(0, window.scrollY + results.getBoundingClientRect().top - header - 16), behavior: 'instant' });
          scrollToResults.current = false;
        }
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) };
  }, [loading, options, optionsError, apiItems]);

  // 検索ボタン押下時：条件をセットし、先頭ページ（0）にリセット
  const handleSearch = (value: SearchFilterValue) => {
    restorePosition.current = undefined; memory.clear(); scrollToResults.current = true;
    draft.current = value; setFormValue(value); setFilterValue({ ...value });
    setPage(0);
  };

  // 条件クリア時：条件を初期化し、先頭ページ（0）にリセット
  const handleReset = () => {
    restorePosition.current = undefined; memory.clear(); scrollToResults.current = true;
    draft.current = initialFilters(); setFormValue(draft.current); setFilterValue(initialFilters());
    setPage(0);
  };

  const handleRowAction = (row: AdminItemRow) => {
    const element = document.querySelector<HTMLElement>('.a02-screen [data-item-id="' + row.itemId + '"]');
    memory.save({ filter: filterValue, draft: draft.current, page, size: pageSize,
      options: options ?? undefined, items: apiItems, total: totalCount, pages: totalPages, collapsed: collapsed.current,
      x: window.scrollX, y: window.scrollY, horizontal: document.querySelector('.a02-screen .lf-admin-table__scroll')?.scrollLeft ?? 0,
      itemId: row.itemId, top: element?.getBoundingClientRect().top ?? 0 });
    navigate('/admin/manage?itemId=' + row.itemId);
  };

  const handleOpenLogout = () => {
    setMessage('');
    setLogoutConfirmOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      await logout();
      setLogoutConfirmOpen(false);
    } catch (error) {
      setMessage(adminErrorMessage(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <div
      className="a02-screen ui-theme" data-ui-theme="admin"
      style={{ minHeight: "100vh", color: designTokens.colors.textPrimary }}
    >
      <AdminHeader brand={<AdminSearchBrand />} userLabel="管理者" onLogout={handleOpenLogout} />
      <main className="a02-main">
        {/* 検索フィルターエリア */}
        <div className="a02-search">
          <div className="a02-search__content" style={{ maxWidth: "1760px", margin: "0 auto", width: "100%" }}>
            
            <h1 className="fw-bold mb-2" style={{ fontFamily: "Noto Sans JP, sans-serif" }}>
              拾得物検索
            </h1>
            {optionsError && <p role="alert" className="text-danger">{optionsError}</p>}
            <div className="a02-filter">
              <SearchFilter
                variant="admin" locationPair singleStatus
                value={formValue}
                defaultCollapsed={restored?.collapsed}
                onDraftChange={value => { draft.current = value }}
                onCollapsedChange={value => { collapsed.current = value }}
                onChange={(value: SearchFilterValue) => { draft.current = value; setFormValue(value) }}
                onSearch={handleSearch}
                onReset={handleReset}
                categories={categories}
                subcategories={subcategories}
                colors={colors}
                buildings={buildings}
                floors={floors}
                statuses={statuses}
                theme="admin"
                loading={loading}
                optionsLoading={!options && !optionsError}
                optionsError={optionsError}
              />
            </div>
          </div>
        </div>

        {/* 検索結果エリア */}
        <div className="a02-results">
          <div className="a02-toolbar" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <h2 className="fw-bold mb-0" style={{ fontFamily: "Noto Sans JP, sans-serif" }}>
              検索結果
            </h2>
            <div className="a02-count">
              <span className="a02-count__text" style={{ fontFamily: "Noto Sans JP, sans-serif" }}>
                全{totalCount}件中
              </span>
              <div className="a02-count__select">
                <select 
                  value={pageSize} 
                  onChange={(e) => {
                    // 表示件数変更時は先頭ページ（0）へリセット
                    restorePosition.current = undefined; scrollToResults.current = true;
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  aria-label="1ページの表示件数"
                  style={{ fontFamily: "Noto Sans JP, sans-serif" }}
                >
                  <option value={10}>10件</option>
                  <option value={20}>20件</option>
                  <option value={50}>50件</option>
                  <option value={100}>100件</option>
                </select>
              </div>
              <span className="a02-count__text" style={{ fontFamily: "Noto Sans JP, sans-serif" }}>
                表示
              </span>
            </div>
          </div>

          {error && memory.hasPending() && <button type="button" disabled={loading} onClick={() => { setLoading(true); setReconcileRevision(value => value + 1) }}>更新情報を再取得</button>}
          {/* 検索結果テーブル */}
          <div className="self-stretch w-100" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <ItemTable 
              rows={rows} showManagementInfo
              onRowAction={handleRowAction}
              actionLabel="編集・返却"
              caption=""
              theme="admin"
              loading={loading && !apiItems.length}
              disabled={loading}
              error={error}
              emptyMessage="該当する拾得物がありません"
            />
          </div>

          {/* ページネーション */}
          <div className="self-stretch d-flex justify-content-center mt-4 w-100" style={{ maxWidth: "1760px", margin: "0 auto" }}>
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={(newPage: number) => { restorePosition.current = undefined; scrollToResults.current = true; setPage(newPage) }}
              theme="admin"
              disabled={loading}
            />
          </div>
        </div>
      </main>

      {/* ログアウト確認ダイアログ */}
      <LogoutConfirmDialog
        open={logoutConfirmOpen}
        busy={busy}
        errorMessage={message}
        onCancel={() => {
          if (!inFlight.current) setLogoutConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmLogout()}
      />
    </div>
  );
}
