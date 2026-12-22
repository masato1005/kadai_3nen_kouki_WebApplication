import React, { useState } from "react";

// ==========================================
// 1. デザインシステムのカラー定義・トークン
// ==========================================
export const designTokens = {
  colors: {
    textPrimary: "#000000",
    textSecondary: "#676767",
    textTertiary: "#A4A4A4",
    textMuted: "#718096",
    textPlaceholder: "#A0AEC0",
    textInverse: "#FFFFFF",
    studentMain: "#2B6CB0",
    studentDark: "#2C5282",
    studentLight: "#EBF8FF",
    adminMain: "#DD6B20",
    adminDark: "#C05621",
    adminLight: "#FFFAF0",
    danger: "#E53E3E",
    surfaceDark: "#2D3748",
    surfaceLightGray: "#F0F0F0",
    borderOutline: "#78716c", // stone-500相当
  },
};

// ==========================================
// 2. 検索条件の型定義
// ==========================================
export interface SearchConditions {
  itemNumber: string;
  category: string;
  subCategory: string;
  color: string;
  pickupDate: string;
  building: string;
  floor: string;
  status: string;
}

export interface ComprehensiveSearchFilterProps {
  categories?: string[];
  subCategories?: string[];
  colors?: string[];
  pickupDates?: string[];
  buildings?: string[];
  floors?: string[];
  statuses?: string[];
  onSearch: (conditions: SearchConditions) => void;
  onClear: () => void;
}

// ==========================================
// 3. 検索エリア・フィルターコンポーネント本体
// ==========================================
export const ComprehensiveSearchFilter: React.FC<ComprehensiveSearchFilterProps> = ({
  categories = ["全てのカテゴリ", "電子機器", "書籍", "文房具", "衣類", "貴金属", "日用品", "その他"],
  subCategories = ["未選択", "スマートフォン", "ワイヤレスイヤホン", "PC周辺機器", "ノート"],
  colors = ["未選択", "黒", "白", "ネイビー", "グレー", "レッド", "ブルー"],
  pickupDates = ["未選択", "本日", "過去1週間", "過去1ヶ月"],
  buildings = ["未選択", "1号館", "2号館", "3号館", "4号館", "5号館"],
  floors = ["未選択", "1階", "2階", "3階", "4階", "5階"],
  statuses = ["保管中", "返却済み", "取扱終了", "期限切れ"],
  onSearch,
  onClear,
}) => {
  const [itemNumber, setItemNumber] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("全てのカテゴリ");
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>("未選択");
  const [selectedColor, setSelectedColor] = useState<string>("未選択");
  const [selectedDate, setSelectedDate] = useState<string>("未選択");
  const [selectedBuilding, setSelectedBuilding] = useState<string>("未選択");
  const [selectedFloor, setSelectedFloor] = useState<string>("未選択");
  const [selectedStatus, setSelectedStatus] = useState<string>("保管中");

  const handleSearchClick = () => {
    onSearch({
      itemNumber,
      category: selectedCategory,
      subCategory: selectedSubCategory === "未選択" ? "" : selectedSubCategory,
      color: selectedColor === "未選択" ? "" : selectedColor,
      pickupDate: selectedDate === "未選択" ? "" : selectedDate,
      building: selectedBuilding === "未選択" ? "" : selectedBuilding,
      floor: selectedFloor === "未選択" ? "" : selectedFloor,
      status: selectedStatus,
    });
  };

  const handleClearClick = () => {
    setItemNumber("");
    setSelectedCategory("全てのカテゴリ");
    setSelectedSubCategory("未選択");
    setSelectedColor("未選択");
    setSelectedDate("未選択");
    setSelectedBuilding("未選択");
    setSelectedFloor("未選択");
    setSelectedStatus("保管中");
    onClear();
  };

  return (
    <div
      className="card rounded-4 p-4 p-md-5 bg-white shadow-sm w-100 position-relative"
      style={{
        outline: `1px solid ${designTokens.colors.borderOutline}`,
        outlineOffset: "-1px",
      }}
    >
      <div className="d-flex flex-column gap-4">
        
        {/* 拾得物ナンバー検索 */}
        <div className="d-flex flex-column gap-2">
          <label
            htmlFor="itemNumberSearch"
            className="text-xl fw-medium"
            style={{ color: designTokens.colors.textSecondary, fontFamily: "Noto Sans JP, sans-serif" }}
          >
            拾得物ナンバー検索
          </label>
          <div
            className="input-group bg-white rounded-xl overflow-hidden"
            style={{
              maxWidth: "597px",
              outline: `1px solid ${designTokens.colors.borderOutline}`,
              outlineOffset: "-1px",
            }}
          >
            <span className="input-group-text bg-white border-0 ps-4">
              <img src="https://placehold.co/32x32" alt="検索アイコン" width="28" height="28" />
            </span>
            <input
              id="itemNumberSearch"
              type="text"
              className="form-control border-0 py-3 fs-5 shadow-none"
              style={{
                color: designTokens.colors.textPrimary,
                backgroundColor: "transparent",
              }}
              placeholder="拾得物ナンバーを入力"
              value={itemNumber}
              onChange={(e) => setItemNumber(e.target.value)}
            />
          </div>
        </div>

        <div className="w-100" style={{ height: "1px", backgroundColor: designTokens.colors.textPrimary }} />

        {/* カテゴリ絞り込み */}
        <div className="d-flex flex-column gap-3">
          <span
            className="text-xl fw-medium"
            style={{ color: designTokens.colors.textPrimary, fontFamily: "Noto Sans JP, sans-serif" }}
          >
            カテゴリ絞り込み
          </span>
          <div className="d-flex flex-wrap gap-2 pb-2">
            {categories.map((cat, index) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className="btn rounded-pill px-4 py-2 fs-5 border-0 transition"
                  style={{
                    backgroundColor: isSelected ? designTokens.colors.adminMain : designTokens.colors.textInverse,
                    color: isSelected ? designTokens.colors.textInverse : designTokens.colors.textPrimary,
                    outline: `1px solid ${designTokens.colors.borderOutline}`,
                    outlineOffset: "-1px",
                    fontFamily: "Noto Sans JP, sans-serif",
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="w-100" style={{ height: "1px", backgroundColor: designTokens.colors.textPrimary }} />

        {/* 詳細条件（サブカテゴリ・色・拾得日・場所） */}
        <div className="row g-3">
          
          {/* サブカテゴリ */}
          <div className="col-12 col-md-6 col-lg-3">
            <label className="form-label fs-5 fw-medium mb-2" style={{ color: designTokens.colors.textSecondary }}>
              サブカテゴリ
            </label>
            <select
              className="form-select py-3 fs-5 rounded-xl shadow-none bg-white"
              style={{
                outline: `1px solid ${designTokens.colors.borderOutline}`,
                outlineOffset: "-1px",
                color: designTokens.colors.textPrimary,
              }}
              value={selectedSubCategory}
              onChange={(e) => setSelectedSubCategory(e.target.value)}
            >
              {subCategories.map((sub, i) => (
                <option key={i} value={sub}>{sub}</option>
              ))}
            </select>
          </div>

          {/* 色 */}
          <div className="col-12 col-md-6 col-lg-3">
            <label className="form-label fs-5 fw-medium mb-2" style={{ color: designTokens.colors.textSecondary }}>
              色
            </label>
            <select
              className="form-select py-3 fs-5 rounded-xl shadow-none bg-white"
              style={{
                outline: `1px solid ${designTokens.colors.borderOutline}`,
                outlineOffset: "-1px",
                color: designTokens.colors.textPrimary,
              }}
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
            >
              {colors.map((c, i) => (
                <option key={i} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* 拾得日 */}
          <div className="col-12 col-md-6 col-lg-3">
            <label className="form-label fs-5 fw-medium mb-2" style={{ color: designTokens.colors.textSecondary }}>
              拾得日
            </label>
            <select
              className="form-select py-3 fs-5 rounded-xl shadow-none bg-white"
              style={{
                outline: `1px solid ${designTokens.colors.borderOutline}`,
                outlineOffset: "-1px",
                color: designTokens.colors.textPrimary,
              }}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            >
              {pickupDates.map((date, i) => (
                <option key={i} value={date}>{date}</option>
              ))}
            </select>
          </div>

          {/* 場所（号館・階） */}
          <div className="col-12 col-md-6 col-lg-3">
            <label className="form-label fs-5 fw-medium mb-2" style={{ color: designTokens.colors.textSecondary }}>
              場所
            </label>
            <div className="d-flex gap-2">
              <select
                className="form-select py-3 fs-5 rounded-xl shadow-none bg-white flex-grow-1"
                style={{
                  outline: `1px solid ${designTokens.colors.borderOutline}`,
                  outlineOffset: "-1px",
                  color: designTokens.colors.textPrimary,
                }}
                value={selectedBuilding}
                onChange={(e) => setSelectedBuilding(e.target.value)}
              >
                {buildings.map((b, i) => (
                  <option key={i} value={b}>{b}</option>
                ))}
              </select>
              <select
                className="form-select py-3 fs-5 rounded-xl shadow-none bg-white"
                style={{
                  maxWidth: "110px",
                  outline: `1px solid ${designTokens.colors.borderOutline}`,
                  outlineOffset: "-1px",
                  color: designTokens.colors.textPrimary,
                }}
                value={selectedFloor}
                onChange={(e) => setSelectedFloor(e.target.value)}
              >
                {floors.map((f, i) => (
                  <option key={i} value={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>

        </div>

        {/* ステータス・検索ボタン・条件クリア */}
        <div className="row g-3 align-items-end mt-2">
          
          <div className="col-12 col-md-4">
            <label className="form-label fs-5 fw-medium mb-2" style={{ color: designTokens.colors.textSecondary }}>
              ステータス
            </label>
            <select
              className="form-select py-3 fs-5 rounded-xl shadow-none bg-white"
              style={{
                outline: `1px solid ${designTokens.colors.borderOutline}`,
                outlineOffset: "-1px",
                color: designTokens.colors.textPrimary,
              }}
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              {statuses.map((st, i) => (
                <option key={i} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div className="col-12 col-md-8 d-flex gap-3 align-items-center">
            {/* 検索ボタン（Brand/Admin/Main: #DD6B20 などを想定） */}
            <button
              type="button"
              onClick={handleSearchClick}
              className="btn px-5 py-3 fs-4 fw-bold text-white rounded-xl flex-grow-1 border-0"
              style={{
                backgroundColor: designTokens.colors.adminMain,
                outline: `1px solid ${designTokens.colors.borderOutline}`,
                outlineOffset: "-1px",
              }}
            >
              検索
            </button>
            <button
              type="button"
              onClick={handleClearClick}
              className="btn btn-link fs-5 text-decoration-underline p-3 text-nowrap"
              style={{ color: designTokens.colors.textPrimary }}
            >
              条件をクリア
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};

export default ComprehensiveSearchFilter;