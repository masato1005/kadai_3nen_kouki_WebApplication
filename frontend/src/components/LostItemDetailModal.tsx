import React, { useState } from "react";
import rectangle2 from "./rectangle-2.png";

// バックエンド（Spring Boot）の LostItemDTO に合わせた型定義
export interface LostItemDetail {
  id: number;
  itemNumber: string;
  academicYear: string;
  categoryName: string;
  subCategoryName: string;
  color: string;
  imageUrl?: string;
  pickupTitle: string;
  pickupDescription: string;
  isBookmarked: boolean;
}

export interface LostItemDetailModalProps {
  item: LostItemDetail;
  onClose: () => void;
  onBookmarkToggle?: (itemId: number, newStatus: boolean) => Promise<void> | void;
}

export const LostItemDetailModal: React.FC<LostItemDetailModalProps> = ({
  item,
  onClose,
  onBookmarkToggle,
}) => {
  const [isBookmarked, setIsBookmarked] = useState<boolean>(item.isBookmarked);
  const [isQrVisible, setIsQrVisible] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // ブックマーク状態の切り替え（Spring Boot APIとの連携を想定）
  const handleBookmarkClick = async () => {
    try {
      setIsLoading(true);
      const nextStatus = !isBookmarked;
      
      if (onBookmarkToggle) {
        await onBookmarkToggle(item.id, nextStatus);
      } else {
        // デモ用 / 単体動作時のフォールバック（Spring BootのAPIエンドポイント叩く例）
        // await fetch(`/api/lost-items/${item.id}/bookmark`, {
        //   method: nextStatus ? "POST" : "DELETE",
        //   headers: { "Content-Type": "application/json" },
        // });
      }
      
      setIsBookmarked(nextStatus);
    } catch (error) {
      console.error("ブックマークの更新に失敗しました", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main
      className="card border-0 rounded-4 overflow-hidden shadow-lg position-relative bg-white"
      style={{ maxWidth: "720px", width: "100%" }}
      aria-label="落し物の詳細"
    >
      <article className="d-flex flex-column flex-md-row bg-white position-relative">
        {/* 画像エリア */}
        <div className="position-relative bg-light d-flex align-items-center justify-content-center" style={{ minWidth: "280px", flex: "1" }}>
          <img
            className="img-fluid w-100 h-100 object-fit-cover"
            alt={`落し物の画像: ${item.categoryName}`}
            src={item.imageUrl || rectangle2}
          />
        </div>

        {/* コンテンツエリア */}
        <div className="d-flex flex-column p-4 p-md-5 justify-content-between flex-grow-1" style={{ gap: "30px" }}>
          <div className="d-flex flex-column gap-4 w-100">
            {/* ヘッダー情報 */}
            <header className="d-flex flex-column gap-3 w-100">
              <div className="d-flex justify-content-between align-items-center w-100">
                <h1 className="h3 fw-bold text-dark mb-0">
                  {item.itemNumber}
                </h1>
                <div className="border border-dark rounded-3 px-3 py-1">
                  <span className="small fw-semibold text-dark">
                    {item.academicYear}
                  </span>
                </div>
              </div>

              <h2 className="h4 text-dark mb-0 fw-semibold">
                {item.categoryName} / {item.subCategoryName}
              </h2>

              <div className="d-flex align-items-center gap-2">
                <span
                  className="d-inline-block bg-dark rounded-circle border border-secondary"
                  style={{ width: "16px", height: "16px" }}
                  aria-hidden="true"
                />
                <span className="text-secondary small fw-medium">
                  {item.color}
                </span>
              </div>
            </header>

            {/* 受け取り案内セクション */}
            <section className="bg-light p-3 rounded-3 d-flex flex-column gap-2" aria-labelledby="collection-instructions">
              <h3 id="collection-instructions" className="h6 fw-bold text-dark mb-1">
                {item.pickupTitle}
              </h3>
              <p className="text-secondary small mb-0" style={{ lineHeight: "1.6" }}>
                {item.pickupDescription}
              </p>
            </section>
          </div>

          {/* アクションボタン */}
          <div className="d-flex flex-column flex-sm-row gap-2 w-100">
            <button
              type="button"
              onClick={handleBookmarkClick}
              disabled={isLoading}
              aria-pressed={isBookmarked}
              className={`btn w-100 py-3 rounded-3 fw-semibold border ${
                isBookmarked 
                  ? "btn-dark text-white border-dark" 
                  : "btn-outline-dark text-dark"
              }`}
            >
              {isBookmarked ? "ブックマークから削除" : "ブックマークに追加"}
            </button>

            <button
              type="button"
              onClick={() => setIsQrVisible(true)}
              aria-haspopup="dialog"
              aria-expanded={isQrVisible}
              className="btn btn-primary w-100 py-3 rounded-3 fw-semibold text-white"
              style={{ backgroundColor: "#9B00E8", borderColor: "#9B00E8" }}
            >
              QRコードを表示
            </button>
          </div>
        </div>
      </article>

      {/* 閉じるボタン（×） */}
      <button
        type="button"
        onClick={onClose}
        aria-label="詳細を閉じる"
        className="position-absolute top-0 end-0 m-3 btn-close bg-white p-2 rounded-circle shadow-sm"
        style={{ zIndex: 5 }}
      />

      {/* QRコード表示モーダル */}
      {isQrVisible && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-50"
          style={{ zIndex: 1050 }}
          onClick={() => setIsQrVisible(false)}
          role="presentation"
        >
          <div
            className="bg-white rounded-4 p-4 p-md-5 d-flex flex-column align-items-center gap-4 position-relative shadow-lg"
            style={{ maxWidth: "360px", width: "90%" }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-dialog-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsQrVisible(false)}
              aria-label="QRコードを閉じる"
              className="position-absolute top-0 end-0 m-3 btn-close"
            />
            <h2 id="qr-dialog-title" className="h5 fw-bold text-dark mb-0">
              マイQRコード
            </h2>
            
            {/* 本人確認用QRコードのプレースホルダー（SVGやQRライブラリに置き換え可能） */}
            <div
              className="bg-white p-2 border border-2 border-dark rounded-3 d-grid"
              style={{
                width: "192px",
                height: "192px",
                gridTemplateColumns: "repeat(9, 1fr)",
                gridTemplateRows: "repeat(9, 1fr)",
                gap: "4px",
              }}
              role="img"
              aria-label="本人確認用QRコード"
            >
              {Array.from({ length: 81 }, (_, index) => (
                <span
                  key={index}
                  className={`rounded-1 ${
                    (index * 17 + index * index) % 5 < 2 ? "bg-dark" : "bg-white"
                  }`}
                />
              ))}
            </div>

            <p className="text-muted small text-center mb-0">
              窓口のタブレットにかざしてご本人確認を行います
            </p>
          </div>
        </div>
      )}
    </main>
  );
};

export default LostItemDetailModal;