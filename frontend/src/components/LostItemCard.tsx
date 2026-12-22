//909-落とし物カード

import React from "react";
import vector from "./vector.svg";

// バックエンド（Spring BootのREST API）からのレスポンスや親コンポーネントから受け取る型定義
export interface ProductDetails {
  code: string;
  category: string;
  color: string;
  status: string;
}

export interface ElementSubsectionProps {
  productDetails?: ProductDetails;
}

export const ElementSubsection: React.FC<ElementSubsectionProps> = ({
  productDetails = {
    code: "No.xxxx",
    category: "カテゴリ / サブカテゴリ",
    color: "色",
    status: "取扱終了",
  },
}) => {
  return (
    <article
      className="card border border-secondary rounded-4 overflow-hidden position-absolute"
      style={{ width: "380px", top: "790px", left: "1173px" }}
      aria-label={`${productDetails.category} ${productDetails.status}`}
    >
      <header className="card-header bg-secondary bg-opacity-25 py-5 px-5 d-flex flex-column align-items-center justify-center border-bottom-0">
        <div className="position-relative" style={{ width: "80px", height: "80px" }} aria-hidden="true">
          <img
            className="position-absolute w-100 h-100"
            style={{ width: "91.67%", height: "91.67%", top: "8.33%", left: "8.33%" }}
            alt=""
            src={vector}
          />
        </div>
        <h1 className="h3 fw-semibold text-dark mb-0 mt-3" style={{ fontSize: "32px" }}>
          {productDetails.status}
        </h1>
      </header>

      <section className="card-body bg-white d-flex flex-column align-items-start gap-2 p-4">
        <p className="text-secondary mb-1" style={{ fontSize: "var(--section-h2-font-size, 1rem)" }}>
          {productDetails.code}
        </p>
        <h2 className="h5 text-dark fw-bold mb-2">
          {productDetails.category}
        </h2>
        <div className="d-flex align-items-center gap-2">
          <span
            className="d-inline-block bg-secondary bg-opacity-25 border border-secondary rounded-circle"
            style={{ width: "20px", height: "20px" }}
            role="img"
            aria-label={productDetails.color}
          />
          <span className="text-secondary text-xl">
            {productDetails.color}
          </span>
        </div>
      </section>
    </article>
  );
};

export default ElementSubsection;