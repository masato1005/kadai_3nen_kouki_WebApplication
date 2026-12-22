# 学内忘れ物管理システム OpenAPI仕様書 補足

更新日: 2026-10-22 / API仕様バージョン: 0.2.0 / 状態: 実装前の設計案

本体は `openapi.yaml`。OpenAPI 3.0.3対応のSwagger Editorなどに読み込める。実装済みAPIを記録したものではなく、資料を基にHTTP契約を具体化したもの。クラス図・PDF・実装コードは変更していない。DB列名に関する従来のメモは再確認事項とし、今回の確定根拠には使用しない。

## 参照資料と優先方針

| 資料 | 使用範囲 |
| --- | --- |
| [OpenAPI 3.0.3仕様](https://spec.openapis.org/oas/v3.0.3.html) | YAMLの構造、スキーマ、multipart、セキュリティ定義 |

業務ルールは要件定義書・外部設計書を優先し、DTOとメソッドは可能な限りクラス図に合わせた。食い違いを黙って解消せず、以下に差分を記載する。各操作の `x-source` は対応メソッド、`x-screens` は対応画面、`x-roles` は必要なロールを示す。これらの拡張項目だけでアクセス制御が実装されるわけではない。

## 本仕様で具体化した設計案

- ベースパスは同一オリジンの `/api`。HTTPメソッド・URL・operationId・ステータスコードは資料に未記載のため本仕様で提案した。
- `@RequestBody` の検索条件はJSONのPOST検索、`@RequestParam` のIDはqueryに保持。登録はPOST、全項目編集はPUT、解除・除外はDELETE。クラス図の`ResponseEntity<Void>`は204、拾得物登録は201とID、取得は200とする。
- データ型はJavaのInteger/intをOpenAPIのinteger/int32、LocalDateをdate、OffsetDateTimeをdate-timeで表現。JSONの任意単項目は省略またはnull、配列の未選択は空配列。レスポンスには定義したキーを常に含め、任意単項目をnullで表す。
- 検索結果はクラス図どおり配列で返す。検索0件は200と空配列。順序は新しい登録順、同時刻はID降順を基本とする。最近の一覧のlimit初期値20はクラス図に準拠し、上限は未確定。
- 学生の通常検索は忘れ物No.未指定ならカテゴリを必須とする（要件F-09）。ブックマーク検索は全条件省略可。管理者検索も全条件省略可。カテゴリ・号館と子項目の所属はサーバーが検証する。
- 学生IDはログインセッションから取得する。本人の遺失届・ブックマーク以外を参照・編集できない。管理者でも学生個人の遺失届を読むAPIは用意しない。
- 同じブックマークの再登録、解除済みブックマークの解除、除外済み候補の除外は204を返す案とした。捜索終了・再開、返却・処分の状態不一致は409。認可は毎回検証する。
- 管理者の学生表示プレビューではブックマーク操作を提供せず、`isBookmarked`はfalse固定とする。
- 学生の詳細ダイアログは検索レスポンスの公開項目で表示する。No.指定の検索を再実行すれば公開条件を再検証できる。専用の学生詳細APIはクラス図にないため追加していない。

## 認証と共通エラー

認証方式は資料で確定していないため、Spring SecurityのサーバーセッションCookie方式を提案する。`JSESSIONID`はSecure・HttpOnly・SameSite=Lax・Path=/で発行し、認証成功時にセッションIDを更新する。学生ログインは学籍番号とパスワード、管理者は6桁の文字列PINのみを送信する。DBのパスワード/PINハッシュはAPIに出さない。

1. `GET /api/auth/csrf` で匿名セッションとCSRFトークンを取得。
2. Cookieを保持し、ログインを含むPOST/PUT/DELETEに `X-CSRF-TOKEN` を付ける。
3. ログイン後にトークンを再取得する。
4. ログアウトはセッションを破棄しCookieを削除する。

ログイン成功時に画面へ302リダイレクトする方式ではなく204を返す契約とした。認証フィルターの成功・失敗応答もAPI形式へ合わせる必要がある。CSRFやログイン応答はキャッシュしない。管理者は無操作1時間でセッション失効（F-02）。学生の有効期限、同一ブラウザーでの学生/管理者の同時ログイン可否は未確定であり、暫定案は1セッション1ロールとする。

| HTTP | 意味 | codeの例 |
| --- | --- | --- |
| 400 | 型・範囲・必須入力・参照ID・所属関係の不正 | VALIDATION_ERROR |
| 401 | 未認証、認証失敗、セッション失効 | UNAUTHENTICATED |
| 403 | ロール不足、CSRF不正 | FORBIDDEN / CSRF_INVALID |
| 404 | 対象なし、または本人に参照権限がない | NOT_FOUND |
| 409 | 対象の現在状態が操作条件に合わない | STATE_CONFLICT |
| 413 | アップロードサイズ上限超過 | PAYLOAD_TOO_LARGE |
| 415 | 未対応のメディア形式 | UNSUPPORTED_MEDIA_TYPE |
| 500 | 内部処理失敗 | INTERNAL_ERROR |

共通応答は `code`、利用者向け`message`、`fieldErrors`配列。フィールドエラーがなければ空配列を返す。SQL・スタックトレース・認証情報を応答へ含めない。例:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "入力内容を確認してください。",
  "fieldErrors": [{"field": "foundTime", "message": "0〜23で指定してください。"}]
}
```

## 画像・時間・更新の送信方法

拾得時間は `foundTime: Integer` を維持し、DBの `found_time_slot` に対応付ける。9は09:00〜10:00、23は23:00〜24:00。未指定はnullであり、0は未指定ではない。フロントが0〜23の表示ラベルを生成する。

画像を含む拾得物登録・編集は `multipart/form-data`。各DTOの項目を同名のフォームパートとして送る。数値・boolean・日付はその文字列表現、配列は同名パートの反復とする。例: `colorIds=1`、`colorIds=3`、`image=<1枚目>`、`image=<2枚目>`。JPEG/PNG対応は提案であり、HEIC等の追加対応・ファイル数/サイズ上限は実装前に決める。

- 数値・日付の未指定はパートを省略する。文字列`null`を送らない。
- 新規登録は写真1枚以上、色は0〜3個。
- 編集時の`image`は追加分だけ。省略は追加なし。`deleteImagePath`は管理者詳細の`imageUrls`から選んだS3署名付きURLを1件指定する設計案。省略は削除なし。更新後も既存＋追加−削除が1枚以上必要。複数画像の同時削除や画像ID指定は現行DTOにないため未採用。
- 編集メタデータは全項目置換。任意単項目の省略は消去、色省略は空配列。`isPublic`と`itemStatus`は編集時必須。
- 削除URLをHTTPで取得しない。許可したS3ホスト・バケット・URL形式だけを解析し、オブジェクトキーと対象lostItemIdの所属をDB照合する。URLの署名や有効期限を識別子にせず、期限切れURLも所属確認を経て扱う。任意のパス・バケットを削除しない。不正な形式は400、対象に属さない画像は404とする案。
- Responseは`imageUrls` / `imageUrl`に統一し、ImageUrlServiceが生成するS3署名付きGET URLを返す。Dataの`imagePaths` / `imagePath`は内部の保存先情報であり、公開スキーマには追加しない。旧案の`GET /images/{imageId}`は削除した。S3バケットは非公開とし、署名URL発行前に学生の公開条件または管理者権限を確認する。
- 署名付きURLは保有者が期限まで使用できるため、発行後の非公開化・状態変更・ログアウトをS3取得時に再検証できない。図の「画像取得時にも公開条件を確認する」という要件との不整合は未解決。TTLを決める必要があり、即時遮断が必須なら認可付きプロキシ方式へ設計変更する。期限切れ時は元の一覧・詳細APIで新しいURLを取得する。
- DBとS3は単一トランザクションではない。提案として、追加画像はDB失敗時に清掃し、削除画像はDB更新時に削除予定キーを永続化してコミット後にS3から削除する。削除失敗は再試行する。204はDB更新と削除予定の確定を意味し、S3物理削除の完了保証とはしない。保存・削除担当クラスは図に未定義。

現在のクラス図の登録・編集は`@ModelAttribute`へ更新済み。これに合わせてmultipart/form-dataを採用する。

## 状態遷移と画面動作

| 操作 | 許可する遷移・条件 |
| --- | --- |
| 遺失届登録 | 捜索中、終了理由nullで作成 |
| 遺失届編集 | 本人かつ捜索中のみ。既存候補は保持、再照合しない |
| 捜索終了 | 捜索中→捜索終了。理由を同時保存 |
| 捜索再開 | 捜索終了→捜索中。終了理由をクリア、既存拾得物との再照合なし |
| 拾得物新規登録 | 保管中で作成。新規登録時だけ類似照合と通知 |
| 拾得物編集 | 同じ状態の維持は全状態で可。状態を変更する場合の変更先は保管中/処分予定のみ |
| 返却 | 保管中/処分予定→返却済み。返却記録と日時を同時保存 |
| 処分 | 処分予定→処分済み。選択全件の状態と日時を一括保存 |
| 状態訂正 | 返却済み→保管中/処分予定では返却記録を消去。処分済みからの訂正では処分日時を消去 |

状態変更と関連記録は同一DBトランザクションで行う。処分対象に1件でも競合があれば全件未変更で409とする。二重返却・二重処分は409であり、物理処分を自動で再実行する意味ではない。

画面の確認・キャンセル・タブ切替・条件クリアはフロントの動作であり、別APIを作らない。保存APIは確認ダイアログ確定時に呼ぶ。キャンセルでは保存APIを呼ばない。

## QRコード

`GET /api/me` は認証中の学生の `studentId` と `name` を返す。クラス図にQR画像生成APIがないため、フロントで以下のJSONをUTF-8でQR化する案とする。読み取りは `name` を返却リクエストの `studentName` に対応付ける。

```json
{"studentId":"24fi001","name":"山田 太郎"}
```

QRは入力補助で、所有者確認・本人確認の代わりにしない。学生は他人の情報を取得できない。読み取り失敗時は手動入力へ戻す。QRのバージョン管理や署名の有無は未確定。

## 資料間の差分と実装前の確認事項

| ID | 対象 | 現在の扱い |
| --- | --- | --- |
| D-01 | floorId | AddLostItemRequestはIntegerへ修正済み。EditLostItemRequestの小文字integerは誤記と解釈し、省略/null可能な整数にする |
| D-02 | 紛失日 | lostDate: LocalDateを任意dateで定義。DBの保存列は未確認。以前の補足にあるloss_reports.lost_date追加案は、現行DBを照合して判断する |
| D-03 | 返却時氏名 | 要件F-20・A-04に従いstudentNameを必須とし返却時の入力氏名を保存。現行DBの保存先は要確認 |
| D-04 | 閲覧不可ブックマーク | S-06と図の注記を満たすため、図にないisAvailable/messageを補完。category/subcategory=null、colors/imageUrls=[]。IDは本人の解除操作用に残すが画面に表示しない。DTO追加が必要 |
| D-05 | 時間選択肢 | 現在の図にあるRegisterLostItemOptionResponse.foundTimeを保持。用途未定のため暫定値nullとし、0〜23の選択肢はフロント生成。削除するなら図とAPIを同時修正する |
| D-06 | 管理者認証 | 画面入力はPINのみ、Repositoryは管理者ID検索。固定ID等の照合対象決定方法が未定。APIへadminIdは追加しない |
| D-07 | ページング | 図のList返却に合わせ、フロントでページ分割する暫定案。サーバーページングは別途引数・DTOが必要 |
| D-08 | 画像送信 | 現在の図は@ModelAttribute。multipartで送信する。画像上限・形式、保存/削除担当クラス、失敗時の再試行実装は要決定 |
| D-09 | 名前と型 | AdminSearchItemRequest.floorを維持（階IDの意味）。itemStatusは図のStringに対し許容値を4状態のenumで制約。Responseの画像項目はimageUrl/imageUrls。DataはAPIに公開しない |
| D-10 | 日時の返却 | 受付日・返却日時・処分日時は内部保存するが、図にないレスポンス項目は追加しない。画面に必要なら別途拡張する |
| D-11 | 類似通知 | checkSimilarItem:booleanでは通知先一覧を返せないため内部設計補完が必要。通知失敗で登録を取り消さず、再送管理する案。組み合わせ単位の重複通知を防ぐ |
| D-12 | 非公開の類似候補 | 学生には公開かつ保管中だけ返す。非公開物はメールで窓口確認を案内する。非公開候補のカード保持が必要ならDTO拡張する |
| D-13 | 画像の公開条件 | S3署名URL構成に合わせるが、発行後の非公開化を即時反映できない。TTLと許容期間、または認可付きプロキシへの変更を実装前に決める |
| D-14 | 画像削除 | deleteImagePath:Stringを維持。署名URLから対象をDB照合する案。画像ID方式は推奨候補だが現仕様へ勝手に追加しない |
| D-15 | 類似照合条件 | 図の「サブカテゴリ一部一致」のメモより要件F-15を優先。指定時はサブカテゴリ完全一致、未指定は条件から除外する |

## APIにしない内部処理

- 受付日を0日目とし90日後の午前0時（Asia/Tokyo）に保管中→処分予定とする。起算日は拾得日ではない。
- 毎年4月1日午前0時、受付年度が2年度前以前かつ返却済み/処分済みの拾得物だけを削除。保管中/処分予定は残す。例: 2027-04-01は2025年度以前が対象。
- 年度削除では画像・色・ブックマーク・類似候補・返却情報の関連行とストレージ画像を整理する。
- 新規拾得物登録時だけ捜索中の遺失届と照合し、カテゴリ一致・任意サブカテゴリ一致・任意色ORをANDで組み合わせる。紛失日・場所・メモは使わない。
- Graph APIによるメール送信、DBトリガー、パスワード照合、ファイル清掃は内部処理。呼び出し用の公開APIは追加しない。

## 0.2.0の変更点

- 現在のクラス図に合わせimagePath/imagePathsをimageUrl/imageUrlsへ変更した。
- S3署名付きURL生成へ合わせ、旧案の画像取得APIを削除した。
- Data/Responseの分離、multipart対応済みであること、floorIdの現状を反映した。
- RegisterLostItemOptionResponse.foundTimeを図に合わせて復元した（暫定null）。
- 画像削除の入力契約とDB/S3間の失敗処理案、公開条件との未解決点を明示した。

## API一覧

パスには`/api`を付ける。認証4操作は画面仕様からの補完案。内部処理は公開APIにしない。

| メソッド | パス | 機能 | 対応クラス・根拠 |
| --- | --- | --- | --- |
| GET | `/auth/csrf` | CSRFトークン取得 | 設計補完 |
| POST | `/auth/student/login` | 学生ログイン | AUTH-01 / AUTH-02 |
| POST | `/auth/admin/login` | 管理者ログイン | AUTH-01 / AUTH-02 |
| POST | `/auth/logout` | ログアウト | 画面設計logout |
| GET | `/me` | ログイン学生の情報取得 | MeController.getMe |
| POST | `/student/lost-items/search` | 学生向け拾得物検索 | StudentSearchItemController.searchLostItems |
| GET | `/student/lost-items/recent` | 最近の拾得物 | StudentSearchItemController.searchRecentLostItems |
| GET | `/student/bookmarks` | 本人のブックマーク一覧 | BookmarkController.getAllBookmark |
| POST | `/student/bookmarks` | ブックマーク登録 | BookmarkController.addBookmark |
| DELETE | `/student/bookmarks` | ブックマーク解除 | BookmarkController.removeBookmark |
| POST | `/student/bookmarks/search` | ブックマーク絞り込み | BookmarkController.searchBookmark |
| GET | `/student/searching-items` | 本人の遺失届一覧 | SearchingItemController.getSearchingItem |
| POST | `/student/searching-items` | 遺失届登録 | SearchingItemController.addSearchingItem |
| PUT | `/student/searching-items` | 遺失届編集 | SearchingItemController.editSearchingItem |
| POST | `/student/searching-items/finish` | 捜索終了 | SearchingItemController.finishSearch |
| POST | `/student/searching-items/restart` | 捜索再開 | SearchingItemController.restartSearching |
| GET | `/student/searching-items/similar-items` | 類似拾得物一覧 | SearchingItemController.getSimilarItem |
| DELETE | `/student/searching-items/similar-items` | 類似候補の除外 | SearchingItemController.deleteSimilarItem |
| GET | `/student/search-options` | 入力・検索の選択肢取得 | SearchOptionController.getStudentSearchOption |
| GET | `/admin/search-options` | 入力・検索の選択肢取得 | SearchOptionController.getAdminSearchOption |
| GET | `/student/searching-items/options` | 入力・検索の選択肢取得 | SearchingItemController.getRegisterOption |
| GET | `/student/searching-items/finish-reasons` | 入力・検索の選択肢取得 | SearchingItemController.getFinishReasonOption |
| GET | `/admin/lost-items/options` | 入力・検索の選択肢取得 | ManageLostItemController.getRegisterOption |
| POST | `/admin/lost-items/search` | 管理者の拾得物検索 | AdminSearchItemController.searchLostItems |
| GET | `/admin/lost-items/recent` | 管理者の最近の拾得物 | AdminSearchItemController.searchRecentLostItems |
| GET | `/admin/lost-items/detail` | 管理者向け拾得物詳細 | AdminSearchItemController.searchLostItemDetail |
| POST | `/admin/student-view/lost-items/search` | 学生公開画面の検索プレビュー | AdminSearchItemController.searchLostItemsAsStudent |
| GET | `/admin/student-view/lost-items/recent` | 学生公開画面の最近の拾得物 | AdminSearchItemController.searchRecentLostItemsAsStudent |
| POST | `/admin/lost-items` | 拾得物登録 | ManageLostItemController.addLostItem |
| PUT | `/admin/lost-items` | 拾得物編集・状態訂正 | ManageLostItemController.editLostItem |
| POST | `/admin/lost-items/return` | 拾得物の返却確定 | ManageLostItemController.returnLostItem |
| GET | `/admin/lost-items/disposable` | 処分予定一覧 | ManageLostItemController.getScheduledDisposableItems |
| POST | `/admin/lost-items/dispose` | 選択した拾得物の処分確定 | ManageLostItemController.disposeItems |

## 技術仕様の参照

- [OpenAPI 3.0.3公式仕様](https://spec.openapis.org/oas/v3.0.3.html)：スキーマ・multipart・認証定義。
- [AWS S3署名付きURL](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)：有効期限・URL保有者によるアクセス。

## 検証結果

検証結果は同ディレクトリのOpenAPI検証結果.mdに記録する。実装前のためHTTP疎通やDB更新は未検証。構文検証だけでは認可・トランザクション・状態遷移の実装を保証しない。
