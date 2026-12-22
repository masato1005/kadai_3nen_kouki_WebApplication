//ボタン

import React from "react";
import "./CustomButton.css";

// デザインシステムのカラー定義をインラインスタイルやクラスで反映
export const designTokens = {
  colors: {
    textPrimary: "#000000",
    textSecondary: "#676767",
    textTertiary: "#A4A4A4",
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

export type ButtonVariant =
  | "primary" | "outline" | "black"
  | "dark" | "light" | "studentPrimary" | "adminPrimary" | "secondary" | "danger";
export type ButtonSize = "lg" | "md" | "regular" | "compact" | "login" | "close";
export type ButtonTheme = "student" | "admin";

export interface AppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  theme?: ButtonTheme;
  loading?: boolean;
  fullWidth?: boolean;
  textStyle?: "default" | "latinSemibold";
}

export const AppButton: React.FC<AppButtonProps> = ({
  label,
  variant = "primary",
  size = "lg",
  theme,
  loading = false,
  fullWidth = false,
  textStyle = "default",
  type = "button",
  disabled = false,
  className = "",
  style,
  ...props
}) => {
  return (
    <button
      {...props}
      type={type}
      className={`app-button app-button--${variant} app-button--${size}${fullWidth ? " app-button--full" : ""}${textStyle === "latinSemibold" ? " app-button--latinSemibold" : ""} ${className}`.trim()}
      data-button-theme={theme}
      style={style}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"]}
    >
      {loading && <span className="app-button__spinner" aria-hidden="true" />}
      <span className="app-button__label">{label}</span>
      {loading && <span className="visually-hidden" role="status">処理中</span>}
    </button>
  );
};

// ==========================================
// ボタンパターン一覧プレビュー
// ==========================================
export const ButtonVariantsPreview: React.FC = () => {
  return (
    <div className="container py-5" style={{ backgroundColor: designTokens.colors.surfaceLightGray, minHeight: "100vh" }}>
      <h1 className="h2 fw-bold mb-4" style={{ color: designTokens.colors.textPrimary }}>
        落とし物管理システム - ボタンパターン一覧
      </h1>
      <p className="mb-4" style={{ color: designTokens.colors.textSecondary }}>
        Figma 914の色・サイズを比較する既存の見本です。操作状態の確認は開発用UIプレビューを使用してください。
      </p>

      <div className="d-flex flex-wrap gap-3">
        <AppButton label="登録する" variant="black" />
        <AppButton label="更新する" variant="black" />
        <AppButton label="取り消す" variant="black" />
        <AppButton label="閉じる" variant="light" size="close" />
        <AppButton label="キャンセル" variant="light" />
        <AppButton label="戻る" variant="light" textStyle="latinSemibold" />
        <AppButton label="変更を取り消す" variant="light" textStyle="latinSemibold" />
        <AppButton label="情報を更新する" variant="studentPrimary" />
        <AppButton label="捜索を終了する" variant="secondary" />
        <AppButton label="捜索を再開する" variant="studentPrimary" />
        <AppButton label="除外する" variant="secondary" />
        <AppButton label="ブックマークに登録" variant="studentPrimary" size="md" />
        <AppButton label="ブックマークから削除" variant="secondary" size="md" />
        <AppButton label="QRコードを表示" variant="studentPrimary" size="md" />
        <AppButton label="マイQRコードを表示" variant="studentPrimary" />
        <AppButton label="返却手続きへ" variant="adminPrimary" />
        <AppButton label="次へ" variant="adminPrimary" />
        <AppButton label="返却を完了する" variant="adminPrimary" />
        <AppButton label="処分する" variant="dark" />
        <AppButton label="情報を更新する (白)" variant="light" />
      </div>
    </div>
  );
};

export default ButtonVariantsPreview;