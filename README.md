# It_was_working_until_yesterday

## 使用技術

- フロントエンド：React / TypeScript / Vite / Bootstrap / CSS / React Router
- バックエンド：Java 21 (LTS) / Spring Boot 4.1.1 / Spring Data JDBC / Flyway / Spring Security
- API：REST API / JSON / OpenAPI / Swagger UI
- データベース：PostgreSQL（設置先は未確定、Neonを候補として検討中）
- メール通知：Spring Mail（JavaMailSender）／SMTP
- ソース・タスク管理：GitHub / GitHub Issues / GitHub Projects
- UI/UX設計：Figma

## ディレクトリ構成

```text
It_was_working_until_yesterday/
├── frontend/                     # フロントエンド用
│   └── .gitkeep
├── backend/                      # 既存のSpring Bootプロジェクト
├── docs/                         # 設計資料・OpenAPI仕様書
│   └── api/
│       ├── openapi.yaml          # 最新OpenAPI仕様書
│       └── API仕様書.md           # API仕様の詳細説明
├── .github/
│   └── PULL_REQUEST_TEMPLATE.md  # PRテンプレート
├── .gitignore
└── README.md
```

## 開発ルール

- 作業ごとにブランチを作成します。
- `main`への変更はPull Requestを通して行います。
- 原則としてメンバー1人以上がレビューします。
- GitHub Issues・Projectsでタスクと進捗を管理します。
- APIキーやDB接続情報などの秘密情報をコミットしません。

## 設計資料・共有リンク

- [既存の設計資料一覧](設計/)

### API仕様
- [最新OpenAPI仕様書](docs/api/openapi.yaml)
- [API仕様書（詳細説明）](docs/api/API仕様書.md)

### データベース関係・ER図・オブジェクトストレージ関係・開発環境
- [ER図](設計/ER.png)

## 技術構成・データベース設計

### 技術選定
![技術選定](設計/gijutu.png)

### ER図
![ER図](設計/ER.png)
