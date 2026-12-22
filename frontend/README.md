# フロントエンド：学生ログイン

React / TypeScript / Vite / Bootstrap / React Routerを使用しています。依存関係は既存のpackage.json・package-lock.jsonを維持しています。

バックエンド・DBを含むWindowsでの初回セットアップは、[ルートREADME](../README.md)を参照してください。

## 起動・確認

このfrontendフォルダで実行します。

```powershell
npm.cmd ci --no-audit --no-fund
npm.cmd run dev -- --host localhost --port 5173 --strictPort
npm.cmd run build
npm.cmd run lint
npm.cmd test
```

### S-01をバックエンドなしで操作する

通常の`npm.cmd run dev`は`/api`を`localhost:8080`へ転送します。S-01の画面単体確認には、代わりに以下を起動してください。既に5173番ポートのViteが動いていれば、そのターミナルでCtrl+Cを押してから実行します。

```powershell
npm.cmd run dev:s01
```

Chromeで`http://localhost:5173/student/items`を開きます。`s01-mock`モードのときだけ、架空の学生・拾得物47件を返す開発用モックAPIが動き、画面に「開発用モックAPI」と表示されます。検索、詳細、ブックマーク、QRコード、ページ切り替えを操作できます。No.9999は0件、No.9998は通信エラーの確認用です。写真読み込み失敗の見本も含みます。

この起動モードでは`/api`をバックエンドへ転送せず、レスポンスヘッダー`X-S01-Mock: development-only`で識別できます。ブックマークはViteプロセス内だけで保持され、再起動で初期化されます。ログアウト後に再び見る場合もViteを再起動してください。実APIの結合確認には通常の`npm.cmd run dev`を使ってください。モックは本番ビルドに含まれません。

開発サーバーのURLは `http://localhost:5173/login`。終了は起動したターミナルでCtrl+C。ポートが使用済みなら既存の自分のViteを確認します。別ポートを使う場合は、バックエンドの許可Originも担当者と調整してください。

`npm test` は既存のTypeScriptとNode標準テスト機能で認証クライアントを検証します。通信はすべてモックで、バックエンド・DBには接続しません。既存LintはOxlintです。ESLintは導入されていません。

## API接続設定

必要な場合だけ`.env.example`を参考に、既存の`.env.local`を上書きせず設定を用意し、 `VITE_API_BASE_URL` にバックエンドのHTTPSオリジンを設定してください。末尾の `/api` は付けません。空欄なら同一オリジンの `/api/...` を使います。開発時は `vite.config.ts` の `/api` プロキシが `http://localhost:8080` へ転送します。本番配信では `/api` のルーティングを別途設定してください。

HTTPを許可するのはlocalhost・127.0.0.1・::1だけです。環境設定を変えたらViteを再起動してください。VITE_変数はブラウザへ公開されるため、パスワード・Cookie・DB認証情報・APIキーを置かないでください。接続確認には専用テスト環境と架空データを使い、本番DBへ接続しないでください。

異オリジン構成ではバックエンド側の明示的な許可Originとcredentials許可、Cookie属性の調整が必要です。開発時も実際のOrigin（例：`http://localhost:5173`）をバックエンドで許可してください。ポートやlocalhost/127.0.0.1が異なる場合はOriginも異なります。配置に依存するCookie/CORS設定は独断で確定していません。

## 認証と画面

基準：[最新OpenAPI](../docs/api/openapi.yaml)・[API仕様書](../docs/api/API仕様書.md)。旧設計/openapi.yamlは基準に使いません。

- `/login`：AUTH-01学生ログイン。添付の確定学生UIと外部設計書を基に実装。
- `/student/items`：S-01の一覧・検索・詳細・ブックマーク・QR表示。バックエンドのAPI-08/09/12/13との結合は未実施。
- API-29 `GET /api/auth/csrf` → API-01 `POST /api/auth/students/login` → API-29再取得後に遷移。
- API-01のJSONはstudentId・password。学籍番号は1〜10文字、パスワードは1文字以上。未確定の正規表現・パスワード上限は追加しません。先頭ゼロやパスワードの空白を保持します。
- 起動・再読込ではAPI-29とAPI-04 `GET /api/students/me`で本人セッションを確認します。
- API-03 `POST /api/auth/logout`はCSRF付き・Bodyなし。204で認証状態を破棄しCSRFを再取得します。
- セッションCookieはブラウザが扱います。fetchはcredentials:include、認証情報はlocalStorage/sessionStorageへ保存しません。サーバー側の認証・認可も必須です。
- 403を一律ログアウトと扱いません。ログイン成功後のCSRF取得失敗はGETによる再確認へ進み、POSTを自動再送しません。
- 各通信はJSON Body読込も含め15秒でタイムアウトします。二重送信を防ぎ、完了時にパスワードを入力状態から消去します。
- 今後の業務APIで401を受けたら、共通認証状態へ反映して再確認する処理を接続してください。

## レスポンシブとスタイル

ログイン専用CSSは `src/pages/StudentLoginPage.css` に分離しています。共通のindex.cssは変更していません。starterのroot固定幅だけを、学生認証画面がある間に限定して解除します。学生用クラスと管理者画面のスタイルを共有しません。

モバイルは入力・ボタン44px以上、タッチ端末は横向きでも維持します。PCは確定横画面のコンパクトなカードを基本にします。縦スクロールを許し、長いエラーや拡大時は要素を折り返します。

実バックエンド・DBとの認証は別途接続確認が必要です。モック単体試験の成功を実接続成功として扱いません。

---

以下は元のテンプレートREADMEです。

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
