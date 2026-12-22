# 学内忘れ物管理システム API仕様書

作成日：2026-10-25（Asia/Tokyo）、API-30追加：2026-11-04、D-07画像仕様確定：2026-11-05。正式な機械可読定義は[openapi.yaml](openapi.yaml)。基準は10月25日完全版API一覧表、要件第2.5版、外部第1.2版、今回添付テーブル/ER。API-01〜30のうち06は廃止・欠番、公開は29操作。従来「API-30は追加しない」とした管理者活動通知APIは引き続き不採用。今回のAPI-30は別用途の管理者ログイン状態確認である。API-05の統合先URLと欠番は採用案に沿って記載し、最終チーム確認を残す。

## 共通契約

- JSONはcamelCase、Content-Type: application/json。ID・No.はDB INTEGERに合わせinteger/int32。学籍番号はstring。itemId=lost_items.id、itemNo=lost_items.item_no、academicYear=lost_items.academic_year。表示番号で対象を更新しない。
- すべての応答項目のキーは表で必須/任意を明記。nullableでも必須キーは省略せずnullを返す。更新PUTは全編集キー必須、任意単一値はnull、選択なしは[]。作成POSTの任意単一値は省略時null、色は省略時[]。必須文字入力は空文字を受けない。画像形式・容量・最大枚数は2026-11-05のD-07確定仕様を適用する。TEXTの任意上限・学籍番号の正規表現など、他の未確定事項は追加しない。
- 入出力の日付はYYYY-MM-DD、時刻を持つ日時はオフセット付きISO 8601。foundTimeSlotは0〜23のintegerまたはnull。0は有効値。年度は4/1 00:00 Asia/Tokyoで切替。受付日・受付日時はDB DEFAULTを利用し、DB接続のタイムゾーンをAsia/Tokyoに統一する。
- Query配列は繰り返し形式：`subcategoryIds=2&subcategoryIds=3&colorIds=1`。配列パラメータ名には`[]`を付けない。未選択はパラメータを省略する。サブカテゴリ内OR、色内OR、項目間AND。指定親カテゴリ/号館への所属も検証する。
- API-08は3モード：全検索条件なしは初期一覧、分類条件がある場合はcategoryId必須、itemNo指定は他の分類条件より優先。itemNo未指定で分類条件があるのにcategoryIdがなければ400。画面のカテゴリ「すべて」はcategoryIdを送信しない。
- 検索のNo.指定は他の業務検索条件より優先。検索対象は全年度。同じNo.が複数年にある場合も別itemIdの結果として返す。学生カードには年度を表示せず、同じ画面上の詳細ポップアップで表示する。
- 08/11は20件固定、14は12件固定、22は初期10件・10/20/50/100。pageは0始まり。空結果は200＋items=[]。totalElements/totalPagesは認可と絞り込み後の集合。候補20と処分予定27にページ情報を追加しない。
- GET成功200、新規12/16/24は201、編集・解除・終了/再開・ログアウトは204（Bodyなし）、返却26/処分28は200。資料にないLocationヘッダーは必須化しない。

### 認証・CSRF・ロック

Spring Securityサーバーセッション＋Cookie。OpenAPIのsessionCookie名JSESSIONIDはServlet既定名の表記。HttpOnly、HTTPS本番Secure、SameSite/Domain/Path・CORS許可OriginはD-06で配備に合わせて決定する。同一オリジン配置を第一候補とする。異オリジンのfetchはcredentials:'include'と明示的な許可Originを使用し、credentialsとワイルドカードOriginを併用しない。

起動時はAPI-29→ログイン01/02に返却headerNameのトークンを添付→成功後29を再取得。POST/PUT/PATCH/DELETEはログアウトを含めCSRF必須。CSRF取得はpermitAll/no-store。認証用Cookieはブラウザが送信し、JSからセッションIDを読まない。ヘッダー名は29の実応答に従う。YAMLのX-CSRF-TOKENは既定例で、実設定変更時は同期する。

401は未認証・失効、403は権限不足またはCSRF。Springのフィルター順によって失効後の更新要求が先に403になる場合があるので、403を一律ログアウトと扱わない。認証エラーをHTMLログイン画面へ302転送せず共通JSONにする。ログイン成功時はセッションID更新、ログアウトはセッション破棄・Cookie失効。学生向けのstudentIdを任意Body/Queryから採用しない。本人以外の届や関連には404で存在を秘匿する。

管理者はReactが実操作を検知して10分無操作でロック＋03を実行。サーバーセッションも最後のHTTPアクセスから10分で失効する。ログイン後の管理者認証再確認はAPI-30（GET /api/admin/me）で行い、一覧検索API-22や選択肢API-05を認証確認のために取得しない。画面復帰時は、まずReact側で実操作からの10分経過を判定し、ロック済みならAPI-30を呼ばず再ログインへ誘導する。API-30を無操作中の定期ポーリングやセッション延命のために使用しない。画面復帰だけでは実操作タイマーをリセットしない。API-30の401は認証失効、403は権限不足として区別し、通信失敗・500を認証失効と断定しない。学生専用APIを管理者プレビューの代用にせず、管理者プレビューは05/08/09/10だけを使いisBookmarked=null。共有6桁PINの試行回数ロックは合意により追加しない。

### 画像

08/11/20/22は代表画像1枚のthumbnailImageId/thumbnailUrl、09/23は全画像URLを初回から返す。10は読込失敗時の画像ID単位再発行。全URLのTTLは発行から180秒、expiresAt/thumbnailUrlExpiresAtは返さない。例示URLはexample.invalidのダミーで、実認証情報を含まない。代表画像の選択順は未確定であり、IDとURLが同じ写真を示すことだけを契約する。独断で画像並び用DB列を追加しない。

学生へは公開・保管中だけ画像を発行。管理者は全状態を認可後に発行。DBのStorageキーや資格情報を専用項目として返さない。非公開化・非保管中化後の新規発行を拒否するが、既発行URLの期限内利用や既取得画像の消去は保証できない。APIのno-storeに加えObject Storage側のキャッシュ設定も検証する。画像ごとの新URLによる自動再読込は1回、再失敗時は代替画像。Storageへの画像GETはアプリAPIのCookieを転送せず署名URLで行う。

アップロード24/25はmultipart。dataパートはapplication/json、images/newImagesは同名パートを繰り返す。ブラウザのFormDataでboundaryを自動生成し、Content-Typeを手で固定しない。新規/更新後は写真1〜3枚。JPEG・PNG・HEIC・HEIFを受け付け、HEIC/HEIFはJPEGへ変換してからS3へ保存する。1ファイル10MB（10,485,760バイト）以下、実内容を検証する。詳細は以下のD-07共通仕様と[設計追補](../design/D-07_画像アップロード仕様.md)を参照。仕様の確定であり実装完了ではない。

### 本人関連カードと表示制限

| displayState | 条件 | available | 分類・代表画像 | ポップアップ |
|---|---|---|---|---|
| PUBLIC_HELD | 保管中かつ公開 | true | category必須、subcategoryはnull可、colorsは[]可、代表画像ID/URL必須 | 09の公開詳細＋No./年度 |
| PRIVATE_HELD | 保管中かつ非公開 | false | category/subcategory/colors/thumbnailImageId/thumbnailUrlはすべてnull | 取得済みNo./年度＋「この拾得物は現在確認できません」 |
| NOT_HELD | 処分予定・返却済み・処分済み | false | 同上の5項目はすべてnull | 取得済みNo./年度＋「この拾得物は、処分予定・返却済み・処分済みのいずれかの状態にあるため、現在確認できません。」 |

11/20は本人関連だけ、全状態でitemId/itemNo/academicYear/displayState/availableを返す。NOT_HELDを非公開より優先し、itemStatus/isPublicの生値を返さない。カードは年度を隠す。制限カードのポップアップはReactで作り09は呼ばない。S-02では非公開時に厚生窓口確認も案内する。PUBLIC_HELDから09を取得して404になった場合は古い写真・分類を表示せず、11/20を再取得し、最新状態でポップアップを更新する。関連消滅なら一覧から除く。

状態変更だけではbookmarks/similar_lost_itemsを削除しない。明示解除13/21は全状態で本人関連だけ削除し、F-21の親物理削除は関連行をCASCADEする。

### エラー

共通形はcode:string、message:string、detailsは任意のobjectまたはarray。個別code一覧は元資料で未確定のため、この仕様でも架空の確定値を列挙しない。HTTPステータス・APIごとのエラー条件を先に契約し、code表の承認後にenumや具体例を追記する。INVALID_STATEはExcelに存在する409の例であり、全409原因をこの値へ強制する規約ではない。

```json
{"code":"INVALID_STATE","message":"この状態では操作できません","details":{}}
```

400=入力形式/検証、401=認証/失効、403=ロール/CSRF、404=不存在/存在秘匿、409=重複/状態競合、500=DB/画像等の想定外障害。内部SQL・例外・トークン・PIN・署名URLをエラー/ログへ露出しない。標準405/415やプロキシの413などが発生する場合の統一形式とサイズ制限は実装/配備で確認し、未確定の制限値を本書に固定しない。

### D-07 画像アップロード共通仕様（2026-11-05確定）

API-24のimagesは1〜3枚必須。API-25のnewImagesは追加なしなら省略可能（0〜3枚）だが、既存−削除＋追加の最終枚数を1〜3枚にする。バックエンドが所属・枚数・サイズ・実内容を必ず検証し、フロントも同じ上限で操作制御する。OS標準の画像選択は維持する。

JPEG（.jpg/.jpeg）はJPEG、PNG（.png）はPNGとして検証・保存。HEIC（.heic）／HEIF（.heif）はJPEGへ変換してから保存し、保存バイト列・S3キーの拡張子・Content-Typeを一致させる。拡張子や申告MIMEだけを信用しない。1ファイルの入力容量は10,485,760バイト以下（10MB＝10MiB相当、境界値を含む）。変換前の入力に適用する。

multipart全体の設定方針は35MB（36,700,160バイト）。Springではmax-file-size=10MB、max-request-size=35MBを後続実装で設定し、配備先プロキシとも整合させる。設定ファイルは今回変更していない。JSONとboundaryを含むため全体を30MBに固定しない。OpenAPI 3.0.3のbinary定義を維持し、ファイル容量は説明とx-max-file-size-bytesで補足する（標準のバイト数検証機能とは扱わない）。

| 条件 | HTTP | code（既存値を維持） | 利用者向けmessage |
|---|---|---|---|
| 非対応画像形式 | 400 | INVALID_REQUEST | 対応していない画像形式です。JPEG・PNG・HEIC・HEIFを選択してください。 |
| 画像1枚が10MB超過 | 413 | PAYLOAD_TOO_LARGE | 画像1枚の容量は10MB以下にしてください。 |
| 新規4枚以上／編集後4枚以上 | 400 | INVALID_REQUEST | 写真は3枚まで登録できます。 |
| 新規0枚／編集後0枚 | 400 | INVALID_REQUEST | 写真を1枚以上追加してください。 |
| 画像の破損・デコード不能 | 400 | INVALID_REQUEST | 画像を読み込めません。破損していない画像を選択してください。 |
| 正常なHEIC・HEIF入力のJPEG変換処理に失敗 | 500 | INTERNAL_SERVER_ERROR | 画像の変換に失敗しました。時間をおいて再度お試しいただくか、JPEG・PNGを選択してください。 |
| multipartリクエスト全体が35MB超過 | 413 | PAYLOAD_TOO_LARGE | 送信データ全体の容量が上限を超えています。 |


ErrorResponseの構造・既存codeを維持し、原因はmessageで区別する。上位層で容量超過が先に検知された場合は枚数検証より413が優先し得る。API-24/25以外のエラーコードは今回確定しない。検証・変換失敗時は成功応答を返さず、途中で保存した新画像は既存方針どおり補償削除し、更新前の既存画像を保持する。詳細・実装との差分は[API仕様確認結果](API仕様確認結果.md)と[設計追補](../design/D-07_画像アップロード仕様.md)を参照。

## API一覧


| API | メソッド | URL | 認証 | 成功 | operationId |
|---|---|---|---|---|---|
| API-01 | POST | /api/auth/students/login | 未認証 | 200 | studentLogin |
| API-02 | POST | /api/auth/admin/login | 未認証 | 200 | adminLogin |
| API-03 | POST | /api/auth/logout | ログイン中 | 204 | logout |
| API-04 | GET | /api/students/me | 学生 | 200 | getStudentMe |
| API-05 | GET | /api/items/options | 学生／管理者（いずれかの有効セッション） | 200 | getItemOptions |
| API-07 | GET | /api/closure-reasons | 学生 | 200 | getClosureReasons |
| API-08 | GET | /api/found-items | 学生/管理者プレビュー | 200 | searchStudentItems |
| API-09 | GET | /api/found-items/{itemId} | 学生/管理者プレビュー | 200 | getPublicItem |
| API-10 | GET | /api/images/{imageId} | 学生/管理者 | 200 | reissueImageUrl |
| API-11 | GET | /api/bookmarks | 学生 | 200 | getBookmarks |
| API-12 | POST | /api/bookmarks | 学生 | 201 | createBookmark |
| API-13 | DELETE | /api/bookmarks/{itemId} | 学生 | 204 | deleteBookmark |
| API-14 | GET | /api/loss-reports | 学生 | 200 | getLossReports |
| API-16 | POST | /api/loss-reports | 学生 | 201 | createLossReport |
| API-15 | GET | /api/loss-reports/{reportId} | 学生（所有者） | 200 | getLossReport |
| API-17 | PUT | /api/loss-reports/{reportId} | 学生（所有者） | 204 | replaceLossReport |
| API-18 | PATCH | /api/loss-reports/{reportId}/close | 学生（所有者） | 204 | closeLossReport |
| API-19 | PATCH | /api/loss-reports/{reportId}/reopen | 学生（所有者） | 204 | reopenLossReport |
| API-20 | GET | /api/loss-reports/{reportId}/similar-items | 学生（所有者） | 200 | getSimilarItems |
| API-21 | DELETE | /api/loss-reports/{reportId}/similar-items/{itemId} | 学生（所有者） | 204 | deleteSimilarItem |
| API-22 | GET | /api/admin/found-items | 管理者 | 200 | searchAdminItems |
| API-24 | POST | /api/admin/found-items | 管理者 | 201 | createFoundItem |
| API-23 | GET | /api/admin/found-items/{itemId} | 管理者 | 200 | getAdminItem |
| API-25 | PUT | /api/admin/found-items/{itemId} | 管理者 | 204 | replaceFoundItem |
| API-26 | POST | /api/admin/found-items/{itemId}/return | 管理者 | 200 | returnFoundItem |
| API-27 | GET | /api/admin/disposal-candidates | 管理者 | 200 | getDisposalCandidates |
| API-28 | POST | /api/admin/disposals | 管理者 | 200 | disposeItems |
| API-29 | GET | /api/auth/csrf | 未認証/認証済み | 200 | getCsrfToken |
| API-30 | GET | /api/admin/me | 管理者 | 200 | getAdminMe |

API-06は廃止済みでエンドポイントを公開しない。API-05へ統合。

一覧中のAPI-24・API-25は上記D-07共通画像条件を適用する。新しいAPIは追加せず全29操作を維持する。

## API-01 学生ログイン
`POST /api/auth/students/login`  / operationId: `studentLogin`

目的：学生ログイン。利用者：未認証。
対応画面：AUTH-01。機能：F-01。根拠：API一覧!I6:K6。
Controller：`AuthController.studentLogin`。DB：students。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| studentId | string | 必須 | 不可 | 最小長=1、最大長=10、DB: students.id | 学籍番号。先頭の0を保持する文字列。 |
| password | string | 必須 | 不可 | 最小長=1 | 本システム専用パスワード。平文を送信するのはHTTPS上のみ。DBにはハッシュを保存。根拠のない最大長は設定しない。 |

リクエスト例：

```json
{
  "studentId": "26fi001",
  "password": "example-password"
}
```

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| studentId | string | 必須 | 不可 | 最小長=1、最大長=10、DB: students.id | 学籍番号。先頭の0を保持する文字列。 |
| name | string | 必須 | 不可 | 最大長=20、DB: students.name |  |
| role | string | 必須 | 不可 | 値=["STUDENT"] |  |

レスポンス例：

```json
{
  "studentId": "26fi001",
  "name": "学生 太郎",
  "role": "STUDENT"
}
```

### 処理・認可・異常系

Spring SecurityセッションCookie確立。POSTはCSRF必須。ログイン後はCSRF再取得。

仕様化の補足：事前API-29のtoken/headerNameを送信。成功時にセッション固定化対策としてセッションIDを更新し、API-29を再取得する。認証失敗は学生IDの存在とパスワード不一致を区別しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-02 管理者PINログイン
`POST /api/auth/admin/login`  / operationId: `adminLogin`

目的：管理者PINログイン。利用者：未認証。
対応画面：AUTH-02。機能：F-02。根拠：API一覧!I7:K7。
Controller：`AuthController.adminLogin`。DB：supervisors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| pin | string | 必須 | 不可 | 最小長=6、最大長=6、形式="^[0-9]{6}$" | 6桁の数字文字列。先頭の0を保持する。DBのPINハッシュ自体を送信しない。 |

リクエスト例：

```json
{
  "pin": "<ADMIN_PIN>"
}
```

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| role | string | 必須 | 不可 | 値=["ADMIN"] |  |

レスポンス例：

```json
{
  "role": "ADMIN"
}
```

### 処理・認可・異常系

共有管理者1アカウント、PIN6桁をハッシュ照合。試行回数ロックなし。Reactが実操作から10分経過すると画面をロックし、API-03でセッションを終了する。サーバーも最後のHTTPアクセスから10分でセッションを失効させる。

仕様化の補足：PIN試行回数ロックは追加しない。自動ポーリングによるセッション延命は行わない。API応答や画面復帰だけでは、Reactの操作タイマーを更新しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-03 ログアウト（学生・管理者共通）
`POST /api/auth/logout`  / operationId: `logout`

目的：ログアウト（学生・管理者共通）。利用者：ログイン中。
対応画面：AUTH-01, AUTH-02, S-01～S-07, A-01～A-06。機能：F-01,F-02。根拠：API一覧!I8:K8。
Controller：`AuthController.logout`。DB：業務DB更新なし。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

サーバーセッション破棄＋Cookie無効化。CSRF検証要。ログイン状態はフロントでも破棄。

仕様化の補足：成功後に画面の認証状態を破棄しAPI-29を再取得。Cookieの失効属性は発行時のPath/Domain等と一致させる。

| HTTP | 条件 |
|---|---|
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-04 ログイン中学生情報
`GET /api/students/me`  / operationId: `getStudentMe`

目的：ログイン中学生情報。利用者：学生。
対応画面：S-01M2, S-07、S-06（共通QRポップアップ）。機能：F-22。根拠：API一覧!I9:K9。
Controller：`MeController.getMe`。DB：students。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| studentId | string | 必須 | 不可 | 最小長=1、最大長=10、DB: students.id | 学籍番号。先頭の0を保持する文字列。 |
| name | string | 必須 | 不可 | 最大長=20、DB: students.name |  |

レスポンス例：

```json
{
  "studentId": "26fi001",
  "name": "学生 太郎"
}
```

### 処理・認可・異常系

ログイン学生をセッションから特定。学生証QRに必要な2項目のみ。

仕様化の補足：セッション本人認可と入力検証を行う。

| HTTP | 条件 |
|---|---|
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-05 分類・場所の共通選択肢（学生・管理者）
`GET /api/items/options`  / operationId: `getItemOptions`

目的：分類・場所の共通選択肢（学生・管理者）。利用者：学生／管理者（いずれかの有効セッション）。
対応画面：S-01,S-03,S-04,S-06,A-01,A-02,A-03,A-06、A-05（場所名解決）。機能：F-02,F-03,F-04,F-09,F-12,F-13,F-18。根拠：API一覧!I10:K10。
Controller：`OptionsController.getOptions`。DB：categories、subcategories、colors、buildings、floors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| categories | array<object> | 必須 | 不可 | 最小件数=0 |  |
| categories[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: categories.id | 内部一意ID。categories.id |
| categories[].name | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| subcategories | array<object> | 必須 | 不可 | 最小件数=0 |  |
| subcategories[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: subcategories.id | 内部一意ID。subcategories.id |
| subcategories[].name | string | 必須 | 不可 | 最大長=50、DB: subcategories.name |  |
| subcategories[].categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: subcategories.category_id | 内部一意ID。subcategories.category_id |
| colors | array<object> | 必須 | 不可 | 最小件数=0 |  |
| colors[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: colors.id | 内部一意ID。colors.id |
| colors[].name | string | 必須 | 不可 | 最大長=20、DB: colors.name |  |
| buildings | array<object> | 必須 | 不可 | 最小件数=0 |  |
| buildings[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: buildings.id | 内部一意ID。buildings.id |
| buildings[].name | string | 必須 | 不可 | 最大長=10、DB: buildings.name |  |
| floors | array<object> | 必須 | 不可 | 最小件数=0 |  |
| floors[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: floors.id | 内部一意ID。floors.id |
| floors[].name | string | 必須 | 不可 | 最大長=10、DB: floors.name |  |
| floors[].buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: floors.building_id | 内部一意ID。floors.building_id |

レスポンス例：

```json
{
  "categories": [
    {
      "id": 1,
      "name": "電子機器"
    }
  ],
  "subcategories": [
    {
      "id": 2,
      "categoryId": 1,
      "name": "USBメモリ"
    }
  ],
  "colors": [
    {
      "id": 1,
      "name": "黒"
    }
  ],
  "buildings": [
    {
      "id": 1,
      "name": "1号館"
    }
  ],
  "floors": [
    {
      "id": 2,
      "buildingId": 1,
      "name": "2階"
    }
  ]
}
```

### 処理・認可・異常系

ロール別APIは廃止して本APIに統合。検索・登録・編集に共通使用。号館→階、カテゴリ→サブカテゴリの連動はReact側。Cache-Control:no-store。管理者の実操作が継続する場合の再取得は可、無操作中の自動通信は禁止。認証失効401、権限/CSRF等403を区別。

仕様化の補足：学生/管理者に共通のマスタを返す。拾得時間候補はReactで0〜23から作る。API-06は公開しない。A-05にも既存API-05を再利用してbuildingId/floorIdの表示名を解決する。URLと欠番のチーム最終確認は残る。

| HTTP | 条件 |
|---|---|
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-07 捜索終了理由の選択肢
`GET /api/closure-reasons`  / operationId: `getClosureReasons`

目的：捜索終了理由の選択肢。利用者：学生。
対応画面：S-02。機能：F-14。根拠：API一覧!I12:K12。
Controller：`SearchingItemController.getFinishReasonOption`。DB：closure_reasons。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| closureReasons | array<object> | 必須 | 不可 | 最小件数=5、最大件数=5 |  |
| closureReasons[].id | integer(int32) | 必須 | 不可 | 最小=1、DB: closure_reasons.id | 内部一意ID。closure_reasons.id |
| closureReasons[].name | string | 必須 | 不可 | DB: closure_reasons.reason | 終了理由の表示名。DBのreasonをnameに変換。 |

レスポンス例：

```json
{
  "closureReasons": [
    {
      "id": 1,
      "name": "学生厚生で自分のものであると確認できた"
    },
    {
      "id": 2,
      "name": "別の場所・自力で見つかった"
    },
    {
      "id": 3,
      "name": "探すのを諦めた・買い直した"
    },
    {
      "id": 4,
      "name": "間違えて登録した"
    },
    {
      "id": 5,
      "name": "その他"
    }
  ]
}
```

### 処理・認可・異常系

closure_reasonsテーブルから取得 DBカラムclosure_reasons.reasonを公開DTOのnameへ変換する（APIのid/nameは維持）。

仕様化の補足：セッション本人認可と入力検証を行う。

| HTTP | 条件 |
|---|---|
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-08 公開拾得物一覧・検索
`GET /api/found-items`  / operationId: `searchStudentItems`

目的：公開拾得物一覧・検索。利用者：学生/管理者プレビュー。
対応画面：S-01, A-06。機能：F-06,F-09（A-06は学生画面プレビュー。F-17/F-18はAPI-22）。根拠：API一覧!I13:K13。
Controller：`StudentSearchItemController.searchLostItems`。DB：lost_items、image_paths、lost_item_colors、bookmarks、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemNo | query | 任意 | integer(int32) | 最小=1、DB: lost_items.item_no | No.を優先し全受付年度を横断。0/負数/整数でない値は400。 |
| categoryId | query | 任意 | integer(int32) | 最小=1 | カテゴリID。分類検索（itemNo未指定で分類条件を指定）では必須。分類条件があるのにcategoryIdがなければ400。条件なしの初期一覧およびitemNo優先検索では不要。画面のカテゴリ「すべて」はcategoryIdを送信しない。 |
| subcategoryIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。例 subcategoryIds=2&subcategoryIds=3。 |
| colorIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。他の項目とはAND。 |
| page | query | 任意 | integer(int32) | 最小=0、既定=0 | 0始まり。省略は0。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<object> | 必須 | 不可 | 最小件数=0 |  |
| items[].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| items[].subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| items[].colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| items[].thumbnailImageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id (代表画像) |  |
| items[].thumbnailUrl | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| items[].isBookmarked | boolean | 必須 | 可 |  | 学生は本人のbookmarks有無。管理者プレビューは必ずnull。 |
| page | integer(int32) | 必須 | 不可 | 最小=0 | 0始まり。 |
| size | integer(int32) | 必須 | 不可 | 最小=1、値=[20] | 1ページの件数。 |
| totalElements | integer(int64) | 必須 | 不可 | 最小=0 | 絞り込み・認可後の集合の総件数。 |
| totalPages | integer(int32) | 必須 | 不可 | 最小=0 | ceil(totalElements/size)。0件時は0。 |

レスポンス例：

```json
{
  "items": [
    {
      "itemId": 1501,
      "itemNo": 1,
      "academicYear": 2027,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "thumbnailImageId": 101,
      "thumbnailUrl": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE",
      "isBookmarked": false
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

### 処理・認可・異常系

学生はis_public=true AND item_status='保管中'のみ。受付年度DESC→年度内No.DESC（academic_year DESC,item_no DESC,id DESC）。No検索は他条件に優先し、指定No.と一致する全受付年度の拾得物を返す（年度を指定しなくても検索可能）。サブカテゴリと色は各OR・項目間AND。初期一覧：検索条件を指定しない場合は公開・保管中の拾得物を返す。分類検索：分類条件を指定する場合はcategoryId必須、サブカテゴリ・色は任意。itemNo未指定で分類条件があるのにcategoryIdがなければ400。No.検索：itemNo指定時は他の分類条件より優先し、全受付年度から一致する公開・保管中の拾得物を返す。画面でカテゴリ「すべて」を選択した場合はcategoryIdを送信しない。 学生のisBookmarkedは本人のブックマーク有無、管理者プレビューはnull（個人状態を取得しない）。一覧は代表画像1枚の署名URL（thumbnailUrl）を初回から返す。画像の読み込みに失敗した際のみAPI-10で再発行。 学生向け一覧・No.検索結果のカードには受付年度を表示しない。カード選択時にAPI-09の詳細を一覧上のポップアップで開き、受付年度を表示する。

仕様化の補足：API-08は初期一覧・分類検索・No.検索の3モードを正式仕様とする。pageだけの指定は初期一覧。itemNo指定時はcategoryIdがなくてもNo.検索を行う。公開条件、ロール、URL、Response項目、20件固定、ページング、受付年度DESC→年度内No.DESC→内部ID DESCは変更しない。学生カードではacademicYearを表示しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-09 公開拾得物詳細
`GET /api/found-items/{itemId}`  / operationId: `getPublicItem`

目的：公開拾得物詳細。利用者：学生/管理者プレビュー。
対応画面：S-01詳細、S-06共通詳細、A-06管理者プレビュー、S-02（公開類似候補の詳細ポップアップ）。機能：F-10。根拠：API一覧!I14:K14。
Controller：`StudentSearchItemController.getLostItemDetail`。DB：lost_items、image_paths、lost_item_colors、bookmarks、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| imageIds | array<integer(int32)> | 必須 | 不可 | 最小件数=1、重複なし |  |
| images | array<object> | 必須 | 不可 | 最小件数=1 |  |
| images[].imageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id | 内部一意ID。image_paths.id |
| images[].url | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| isBookmarked | boolean | 必須 | 可 |  | 学生は本人のbookmarks有無。管理者プレビューは必ずnull。 |

レスポンス例：

```json
{
  "itemId": 1501,
  "itemNo": 1,
  "academicYear": 2027,
  "category": "電子機器",
  "subcategory": "USBメモリ",
  "colors": [
    "黒"
  ],
  "imageIds": [
    101
  ],
  "images": [
    {
      "imageId": 101,
      "url": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
    }
  ],
  "isBookmarked": false
}
```

### 処理・認可・異常系

公開かつ保管中のみ取得可。それ以外は404（存在秘匿）。管理者プレビューも公開情報のみを表示し、isBookmarked:null（学生の個人状態を推測・代用しない）。学生本人はisBookmarked:boolean。拾得日時・場所・受付日・返却情報を返さない。 詳細取得時に公開画像の初回署名URLをimages[]で返す。再発行はAPI-10。 受付年度academicYearのみ学生へ表示可能とし、受付日createdDayそのものは返さない。itemIdは内部一意ID、itemNoは年度内の表示番号。 DBのcreated_dayはDATE DEFAULT CURRENT_DATEで生成される。学生への公開はacademicYearのみとし、createdDayは返さない。 学生のカード選択では画面遷移せず、一覧画面上の詳細ポップアップに表示する。通常の公開・保管中カードから呼ぶ。本人関連の非公開・非保管中カードでは本APIを呼ばず、API-11/20で既に取得したitemNo・academicYear・displayStateを使って制限付き詳細ポップアップを表示する。

仕様化の補足：本人関連の制限付き詳細ポップアップはAPI-11/20の取得値でReactが表示し本APIを呼ばない。公開カード選択時に本APIが404なら、直前の写真・分類を消去し、元のAPI-11/20を再取得して最新displayStateを反映。関連なし/年度削除ならカードも除く。S-01はAPI-08を再取得。404自体から非公開・削除の理由を推測しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-10 画像の署名付きURL再発行（画像読み込み失敗時）
`GET /api/images/{imageId}`  / operationId: `reissueImageUrl`

目的：画像の署名付きURL再発行（画像読み込み失敗時）。利用者：学生/管理者。
対応画面：S-01,S-02類似候補,S-06,A-02,A-03,A-06。機能：F-04,F-06,F-10。根拠：API一覧!I15:K15。
Controller：`GetImageController.getImage`。DB：image_paths、lost_items。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| imageId | path | 必須 | integer(int32) | 最小=1、DB: image_paths.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| imageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id | 内部一意ID。image_paths.id |
| url | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |

レスポンス例：

```json
{
  "imageId": 101,
  "url": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
}
```

### 処理・認可・異常系

初回の署名URLは拾得物一覧・詳細／本人関連カード取得APIが直接返す。API-10は再発行専用。private Object Storageを使用しDBのpathを返さない。発行前に学生はPUBLIC_HELD対象のみ、管理者は管理権限を検証。有効180秒（期限日時はレスポンスで返さない）。以前発行したURLは期限内に利用され得る。新URLでの画像再読み込みは原則1回とし、再度失敗したら代替画像を表示する。

仕様化の補足：学生は親の公開・保管中を再検証。対象画像が存在しないか学生に閲覧不可なら404で存在を秘匿。管理者は全状態で可。新URLによる自動再読込は画像ごとに1回、再失敗時は代替画像。既発行URLの即時無効化は保証しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-11 自分のブックマーク一覧・絞り込み
`GET /api/bookmarks`  / operationId: `getBookmarks`

目的：自分のブックマーク一覧・絞り込み。利用者：学生。
対応画面：S-06。機能：F-11。根拠：API一覧!I16:K16。
Controller：`BookmarkController.getBookmark`。DB：bookmarks、lost_items、image_paths、lost_item_colors、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| categoryId | query | 任意 | integer(int32) | 最小=1 | 任意のカテゴリ絞り込み条件。分類条件を1つでも指定した場合は公開・保管中（PUBLIC_HELD）の本人ブックマークだけを検索・件数計算・ページングの対象とする。カテゴリ自体は必須にしない。画面の「全カテゴリ」はcategoryId=0などの値で送らず、サブカテゴリ・色も解除して全分類条件を未指定とする。 |
| subcategoryIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。例 subcategoryIds=2&subcategoryIds=3。 |
| colorIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。他の項目とはAND。 |
| page | query | 任意 | integer(int32) | 最小=0、既定=0 | 0始まり。省略は0。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<oneOf(PublicRelatedCard, PrivateRelatedCard, NotHeldRelatedCard)> | 必須 | 不可 | 最小件数=0 |  |
| items[].[PublicRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[PublicRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[PublicRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[PublicRelatedCard].category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| items[].[PublicRelatedCard].subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| items[].[PublicRelatedCard].colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| items[].[PublicRelatedCard].displayState | string | 必須 | 不可 | 値=["PUBLIC_HELD"] |  |
| items[].[PublicRelatedCard].available | boolean | 必須 | 不可 | 値=[true] |  |
| items[].[PublicRelatedCard].thumbnailImageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id (代表画像) |  |
| items[].[PublicRelatedCard].thumbnailUrl | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| items[].[PrivateRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[PrivateRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[PrivateRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[PrivateRelatedCard].category | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].subcategory | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].colors | array<string> | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].displayState | string | 必須 | 不可 | 値=["PRIVATE_HELD"] |  |
| items[].[PrivateRelatedCard].available | boolean | 必須 | 不可 | 値=[false] |  |
| items[].[PrivateRelatedCard].thumbnailImageId | integer | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].thumbnailUrl | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[NotHeldRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[NotHeldRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[NotHeldRelatedCard].category | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].subcategory | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].colors | array<string> | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].displayState | string | 必須 | 不可 | 値=["NOT_HELD"] |  |
| items[].[NotHeldRelatedCard].available | boolean | 必須 | 不可 | 値=[false] |  |
| items[].[NotHeldRelatedCard].thumbnailImageId | integer | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].thumbnailUrl | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| page | integer(int32) | 必須 | 不可 | 最小=0 | 0始まり。 |
| size | integer(int32) | 必須 | 不可 | 最小=1、値=[20] | 1ページの件数。 |
| totalElements | integer(int64) | 必須 | 不可 | 最小=0 | 絞り込み・認可後の集合の総件数。 |
| totalPages | integer(int32) | 必須 | 不可 | 最小=0 | ceil(totalElements/size)。0件時は0。 |

レスポンス例：

```json
{
  "items": [
    {
      "itemId": 1501,
      "itemNo": 1,
      "academicYear": 2027,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "displayState": "PUBLIC_HELD",
      "available": true,
      "thumbnailImageId": 101,
      "thumbnailUrl": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
    },
    {
      "itemId": 1502,
      "itemNo": 2,
      "academicYear": 2027,
      "category": null,
      "subcategory": null,
      "colors": null,
      "displayState": "PRIVATE_HELD",
      "available": false,
      "thumbnailImageId": null,
      "thumbnailUrl": null
    },
    {
      "itemId": 1503,
      "itemNo": 3,
      "academicYear": 2027,
      "category": null,
      "subcategory": null,
      "colors": null,
      "displayState": "NOT_HELD",
      "available": false,
      "thumbnailImageId": null,
      "thumbnailUrl": null
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 3,
  "totalPages": 1
}
```

### 処理・認可・異常系

本人のbookmarks関連を状態変更では削除しない。分類条件なしは全状態カードを返す（保管中＋公開以外はカードに忘れ物No.のみを表示し、選択時の制限付き詳細ポップアップに忘れ物No.・受付年度・状態別の閲覧不可案内を表示）。分類条件が1つでもある場合はPUBLIC_HELDだけを検索・件数計算・ページ抽出の対象とし、非公開・非保管中の実分類情報で絞り込まない。公開カードは分類を開示。PRIVATE_HELDは「この拾得物は現在確認できません」、NOT_HELDは「この拾得物は、処分予定・返却済み・処分済みのいずれかの状態にあるため、現在確認できません。」をReactの制限付き詳細ポップアップで表示（一覧カードでは案内を表示しない）。itemId（内部一意ID）とitemNo（年度別表示番号）は別値。academicYearは全表示状態で返す。閲覧制限時は分類/画像IDをnull、available=false。NOT_HELDの判定を非公開より優先。ORDER BY bookmarks.created_at DESC,lost_item_id DESC。 PUBLIC_HELDの代表画像は初回からURLを返す。PRIVATE_HELD/NOT_HELDのthumbnailImageId・thumbnailUrlはともにnull。画像読み込み失敗時の再発行はAPI-10。 PUBLIC_HELDのカード選択時はAPI-09を呼び、詳細ポップアップに受付年度と公開情報を表示する。全状態でacademicYearはJSONに含めるが、一覧カードには表示しない。

画面で「全カテゴリ」を選択した場合は、カテゴリ・サブカテゴリ・色の選択をすべて解除し、`categoryId`・`subcategoryIds`・`colorIds`を送信しない。API-11は分類条件なしとして本人の全状態ブックマークを検索・COUNT・ページ抽出の対象とする。分類条件が1つでも残る場合は公開・保管中（PUBLIC_HELD）のみを対象とする。検索条件切替時は画面側で`page=0`に戻す。

仕様化の補足：全状態の本人関連だけ。分類指定が1つでもあればPUBLIC_HELDだけをWHERE/COUNT/pageに使用。分類なしでは全状態。閲覧制限カードはNo.のみ、制限付きポップアップはNo./年度/状態別案内のみ。isPublicやitemStatusの生値を返さない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-12 ブックマーク登録
`POST /api/bookmarks`  / operationId: `createBookmark`

目的：ブックマーク登録。利用者：学生。
対応画面：S-01, S-01M1。機能：F-11。根拠：API一覧!I17:K17。
Controller：`BookmarkController.addBookmark`。DB：bookmarks、lost_items。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |

リクエスト例：

```json
{
  "itemId": 1501
}
```

### Response

成功：HTTP 201。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |

レスポンス例：

```json
{
  "itemId": 1501
}
```

### 処理・認可・異常系

対象は公開かつ保管中。学生IDはセッションから特定。複合PKで一意性を保証。

仕様化の補足：複合PK(student_id,lost_item_id)で重複409。公開・保管中の条件と登録を同一操作内で再検証。学生IDをBodyから受けない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 対象の拾得物が存在しない、または公開・保管中ではない。 |
| 409 | 本人が同じitemIdを登録済み。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-13 ブックマーク解除
`DELETE /api/bookmarks/{itemId}`  / operationId: `deleteBookmark`

目的：ブックマーク解除。利用者：学生。
対応画面：S-06, S-01。機能：F-11。根拠：API一覧!I18:K18。
Controller：`BookmarkController.removeBookmark`。DB：bookmarks。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

本人のbookmarks(student_id,lost_item_id)関連のみ削除し204。拾得物本体は削除しない。非公開／非保管中の閲覧制限カードも本人一覧に残るため、返したitemId（内部一意ID）で解除できる。所有者チェック必須。

仕様化の補足：非公開/非保管中を理由に解除を拒否しない。DELETE WHERE student_id=セッション本人 AND lost_item_id=内部itemId。自分の関連がなければ404。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 本人のブックマーク関連が存在しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-14 自分の遺失物一覧
`GET /api/loss-reports`  / operationId: `getLossReports`

目的：自分の遺失物一覧。利用者：学生。
対応画面：S-02, S-05。機能：F-12,F-13,F-14。根拠：API一覧!I19:K19。
Controller：`SearchingItemController.getSearchingItem`。DB：loss_reports、loss_report_colors、similar_lost_items、lost_items、categories、subcategories、colors、buildings、floors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| status | query | 任意 | string | 値=["捜索中", "捜索終了"]、DB: loss_reports.status | 省略は本人の両状態。 |
| page | query | 任意 | integer(int32) | 最小=0、既定=0 | 0始まり。省略は0。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<object> | 必須 | 不可 | 最小件数=0 |  |
| items[].reportId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.id | 内部一意ID。loss_reports.id |
| items[].category | string | 必須 | 不可 | 最大長=20 |  |
| items[].subcategory | string | 必須 | 可 | 最大長=50 |  |
| items[].colors | array<string> | 必須 | 不可 | 最小件数=0、重複なし |  |
| items[].buildingName | string | 必須 | 可 | 最大長=10、DB: buildings.name |  |
| items[].floorName | string | 必須 | 可 | 最大長=10、DB: floors.name |  |
| items[].status | string | 必須 | 不可 | 値=["捜索中", "捜索終了"]、DB: loss_reports.status |  |
| items[].createdAt | string(date-time) | 必須 | 不可 | DB: loss_reports.created_at | 登録日時。更新順にしない。 オフセット付きISO 8601。 |
| items[].similarCount | integer(int32) | 必須 | 不可 | 最小=0 | 全状態の現存・未除外のsimilar_lost_items件数。同時点のAPI-20 items.lengthと一致。 |
| page | integer(int32) | 必須 | 不可 | 最小=0 | 0始まり。 |
| size | integer(int32) | 必須 | 不可 | 最小=1、値=[12] | 1ページの件数。 |
| totalElements | integer(int64) | 必須 | 不可 | 最小=0 | 絞り込み・認可後の集合の総件数。 |
| totalPages | integer(int32) | 必須 | 不可 | 最小=0 | ceil(totalElements/size)。0件時は0。 |

レスポンス例：

```json
{
  "items": [
    {
      "reportId": 4,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "buildingName": null,
      "floorName": null,
      "status": "捜索中",
      "createdAt": "2027-04-01T10:30:00+09:00",
      "similarCount": 3
    }
  ],
  "page": 0,
  "size": 12,
  "totalElements": 1,
  "totalPages": 1
}
```

### 処理・認可・異常系

本人の遺失物のみ。buildingName/floorNameは遺失物登録時のbuilding_id/floor_idから名称変換し、未指定ならnull。S-02ではAPI-14だけで号館名・階名を表示できる。similarCountは維持し、各遺失物に紐づく全状態の現存未除外候補をCOUNT。created_at DESC,id DESCの順。

仕様化の補足：status未指定は本人の両状態、S-02は捜索中、S-05は捜索終了を明示指定。登録日時降順。similarCountは状態変更で減らさず、明示除外・年度削除で減る。同時点・同じ集合の20と比較する。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-15 遺失物の詳細・編集初期値
`GET /api/loss-reports/{reportId}`  / operationId: `getLossReport`

目的：遺失物の詳細・編集初期値。利用者：学生（所有者）。
対応画面：S-02, S-04, S-05。機能：F-12,F-13,F-14。根拠：API一覧!I20:K20。
Controller：`SearchingItemController.getSearchingItemDetail`。DB：loss_reports、loss_report_colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| reportId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.id | 内部一意ID。loss_reports.id |
| categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.category_id | 内部一意ID。loss_reports.category_id |
| subcategoryId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.subcategory_id |  |
| colorIds | array<integer(int32)> | 必須 | 不可 | 最小件数=0、重複なし |  |
| lostDay | string(date) | 必須 | 可 | DB: loss_reports.lost_day |  |
| buildingId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.building_id |  |
| floorId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.floor_id |  |
| lostPlace | string | 必須 | 可 | 最大長=50、DB: loss_reports.lost_place |  |
| memo | string | 必須 | 可 | DB: loss_reports.memo |  |
| status | string | 必須 | 不可 | 値=["捜索中", "捜索終了"]、DB: loss_reports.status |  |
| closureReasonId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.closure_reason_id |  |

レスポンス例：

```json
{
  "reportId": 4,
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "lostDay": null,
  "buildingId": null,
  "floorId": null,
  "lostPlace": null,
  "memo": null,
  "status": "捜索中",
  "closureReasonId": null
}
```

### 処理・認可・異常系

本人所有チェック。本人メモ/遺失日/場所は他学生に返さない。

仕様化の補足：セッション本人認可と入力検証を行う。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 404 | 遺失物が存在しない、または本人所有でない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-16 遺失物新規登録
`POST /api/loss-reports`  / operationId: `createLossReport`

目的：遺失物新規登録。利用者：学生。
対応画面：S-03。機能：F-12,F-15。根拠：API一覧!I21:K21。
Controller：`SearchingItemController.addSearchingItem`。DB：loss_reports、loss_report_colors、categories、subcategories、colors、buildings、floors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.category_id | 内部一意ID。loss_reports.category_id |
| subcategoryId | integer(int32) | 任意 | 可 | 最小=1、DB: loss_reports.subcategory_id |  |
| colorIds | array<integer(int32)> | 任意 | 不可 | 最小件数=0、重複なし |  |
| lostDay | string(date) | 任意 | 可 | DB: loss_reports.lost_day |  |
| buildingId | integer(int32) | 任意 | 可 | 最小=1、DB: loss_reports.building_id |  |
| floorId | integer(int32) | 任意 | 可 | 最小=1、DB: loss_reports.floor_id |  |
| lostPlace | string | 任意 | 可 | 最大長=50、DB: loss_reports.lost_place |  |
| memo | string | 任意 | 可 | DB: loss_reports.memo |  |

リクエスト例：

```json
{
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "lostDay": null,
  "buildingId": null,
  "floorId": null,
  "lostPlace": null,
  "memo": null
}
```

### Response

成功：HTTP 201。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| reportId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.id | 内部一意ID。loss_reports.id |
| status | string | 必須 | 不可 | 値=["捜索中"] |  |

レスポンス例：

```json
{
  "reportId": 4,
  "status": "捜索中"
}
```

### 処理・認可・異常系

遺失物の色は0個以上（上限3なし）。既存拾得物との遡及照合なし。学生IDはセッション由来。任意項目null、空配列[]は選択なし。拾得物の色0～3個とは異なる。

仕様化の補足：遺失物本体＋色を1DB TX。student_idはセッション。既存拾得物の照合・通知を行わない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-17 遺失物更新
`PUT /api/loss-reports/{reportId}`  / operationId: `replaceLossReport`

目的：遺失物更新。利用者：学生（所有者）。
対応画面：S-04。機能：F-13,F-15。根拠：API一覧!I22:K22。
Controller：`SearchingItemController.editSearchingItem`。DB：loss_reports、loss_report_colors、categories、subcategories、colors、buildings、floors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: loss_reports.category_id | 内部一意ID。loss_reports.category_id |
| subcategoryId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.subcategory_id |  |
| colorIds | array<integer(int32)> | 必須 | 不可 | 最小件数=0、重複なし |  |
| lostDay | string(date) | 必須 | 可 | DB: loss_reports.lost_day |  |
| buildingId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.building_id |  |
| floorId | integer(int32) | 必須 | 可 | 最小=1、DB: loss_reports.floor_id |  |
| lostPlace | string | 必須 | 可 | 最大長=50、DB: loss_reports.lost_place |  |
| memo | string | 必須 | 可 | DB: loss_reports.memo |  |

リクエスト例：

```json
{
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "lostDay": null,
  "buildingId": null,
  "floorId": null,
  "lostPlace": null,
  "memo": null
}
```

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

PUTは全項目置換。本人かつ捜索中のみ。現在登録された拾得物を再照合しない。色関連も一括更新。

仕様化の補足：本人と捜索中を更新時に検証。created_atを維持しupdated_atをDBトリガーで更新。本体＋色を1DB TX。既存候補を再作成/再通知しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 本人の遺失物が存在しない。 |
| 409 | 捜索終了済み、または終了処理と競合。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-18 捜索終了
`PATCH /api/loss-reports/{reportId}/close`  / operationId: `closeLossReport`

目的：捜索終了。利用者：学生（所有者）。
対応画面：S-02 / S-02D-02。機能：F-14。根拠：API一覧!I23:K23。
Controller：`SearchingItemController.finishSearch`。DB：loss_reports、closure_reasons。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| closureReasonId | integer(int32) | 必須 | 不可 | 最小=1、DB: closure_reasons.id | 内部一意ID。closure_reasons.id |

リクエスト例：

```json
{
  "closureReasonId": 1
}
```

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

本人の捜索中のみ終了可能。終了時の理由記録と状態変更はDBトランザクション。

仕様化の補足：本人所有かつ捜索中→捜索終了とclosure_reason_idを同一TX。理由はAPI-07の実在マスタ。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 409 | 既に捜索終了、または編集/再開等と競合。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-19 捜索再開
`PATCH /api/loss-reports/{reportId}/reopen`  / operationId: `reopenLossReport`

目的：捜索再開。利用者：学生（所有者）。
対応画面：S-05 / S-05D。機能：F-14。根拠：API一覧!I24:K24。
Controller：`SearchingItemController.restartSearching`。DB：loss_reports。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

本人所有の捜索終了のみ再開可能。closure_reason_idはNULL、過去の拾得物を再照合しない。

仕様化の補足：本人所有かつ捜索終了→捜索中とclosure_reason_id=NULLを同一TX。過去拾得物との再照合なし。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 409 | 既に捜索中、または終了/編集等と競合。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-20 遺失物別の類似拾得物一覧
`GET /api/loss-reports/{reportId}/similar-items`  / operationId: `getSimilarItems`

目的：遺失物別の類似拾得物一覧。利用者：学生（所有者）。
対応画面：S-02, UC-8。機能：F-15,F-16。根拠：API一覧!I25:K25。
Controller：`SearchingItemController.getSimilarItem`。DB：loss_reports、similar_lost_items、lost_items、image_paths、lost_item_colors、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<oneOf(PublicRelatedCard, PrivateRelatedCard, NotHeldRelatedCard)> | 必須 | 不可 | 最小件数=0 |  |
| items[].[PublicRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[PublicRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[PublicRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[PublicRelatedCard].category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| items[].[PublicRelatedCard].subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| items[].[PublicRelatedCard].colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| items[].[PublicRelatedCard].displayState | string | 必須 | 不可 | 値=["PUBLIC_HELD"] |  |
| items[].[PublicRelatedCard].available | boolean | 必須 | 不可 | 値=[true] |  |
| items[].[PublicRelatedCard].thumbnailImageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id (代表画像) |  |
| items[].[PublicRelatedCard].thumbnailUrl | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| items[].[PrivateRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[PrivateRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[PrivateRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[PrivateRelatedCard].category | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].subcategory | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].colors | array<string> | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].displayState | string | 必須 | 不可 | 値=["PRIVATE_HELD"] |  |
| items[].[PrivateRelatedCard].available | boolean | 必須 | 不可 | 値=[false] |  |
| items[].[PrivateRelatedCard].thumbnailImageId | integer | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[PrivateRelatedCard].thumbnailUrl | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].[NotHeldRelatedCard].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].[NotHeldRelatedCard].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].[NotHeldRelatedCard].category | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].subcategory | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].colors | array<string> | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].displayState | string | 必須 | 不可 | 値=["NOT_HELD"] |  |
| items[].[NotHeldRelatedCard].available | boolean | 必須 | 不可 | 値=[false] |  |
| items[].[NotHeldRelatedCard].thumbnailImageId | integer | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |
| items[].[NotHeldRelatedCard].thumbnailUrl | string | 必須 | 可 | 値=[null] | 閲覧制限時は必ずJSON null。空配列や実値を返さない。 |

レスポンス例：

```json
{
  "items": [
    {
      "itemId": 1501,
      "itemNo": 1,
      "academicYear": 2027,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "displayState": "PUBLIC_HELD",
      "available": true,
      "thumbnailImageId": 101,
      "thumbnailUrl": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
    },
    {
      "itemId": 1502,
      "itemNo": 2,
      "academicYear": 2027,
      "category": null,
      "subcategory": null,
      "colors": null,
      "displayState": "PRIVATE_HELD",
      "available": false,
      "thumbnailImageId": null,
      "thumbnailUrl": null
    },
    {
      "itemId": 1503,
      "itemNo": 3,
      "academicYear": 2027,
      "category": null,
      "subcategory": null,
      "colors": null,
      "displayState": "NOT_HELD",
      "available": false,
      "thumbnailImageId": null,
      "thumbnailUrl": null
    }
  ]
}
```

### 処理・認可・異常系

本人所有reportId→similar_lost_items関連で認可。状態変更だけでは候補を除外しない。PUBLIC_HELDなら写真・分類を公開。PRIVATE_HELD/NOT_HELDはResponseにitemNoと受付年度academicYear（操作識別用itemIdも）を返すが、候補カードに表示するのは忘れ物No.のみ。選択した際は取得済みの値を使った制限付き詳細ポップアップに忘れ物No.・受付年度・状態別の閲覧不可案内を表示し、分類/代表画像IDとURLはnull、available=false、詳細/署名URLは拒否。PRIVATE_HELDでは「この拾得物は現在確認できません」とS-02厚生窓口への確認案内、NOT_HELDでは「この拾得物は、処分予定・返却済み・処分済みのいずれかの状態にあるため、現在確認できません。」をReactの制限付き詳細ポップアップで表示し、非保管中を優先。page/sizeは受け付けず全件を返す。API-14のsimilarCountと同じ関連集合。学生本人の明示除外のみAPI-21で削除、年度物理削除時はFK CASCADE。UUIDなし。 PUBLIC_HELDの代表画像URLを初回から返す。閲覧制限時は画像URLをnullとする。画像読み込み失敗時の再発行はAPI-10。 PUBLIC_HELDのthumbnailImageIdはthumbnailUrlと同じ代表画像を示す。全状態でitemIdとitemNoを分離し、年度とNo.が同じでもitemIdで候補を一意に識別する。 PUBLIC_HELDの候補カード選択時はAPI-09から詳細を取得して同じ画面のポップアップに表示する。どの状態の候補カードにも受付年度は表示しない。

仕様化の補足：page/sizeは定義しない。全候補取得。制限カードを残してitemNo/academicYearだけ公開する。PUBLIC_HELD選択時は09、制限カードは取得済み値でポップアップ。取得後に状態が変わった場合の再確認は09と同じ手順。候補の並び順は資料未確定なので固定順を契約しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 404 | 遺失物が存在しない、または本人所有でない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-21 類似候補から除外
`DELETE /api/loss-reports/{reportId}/similar-items/{itemId}`  / operationId: `deleteSimilarItem`

目的：類似候補から除外。利用者：学生（所有者）。
対応画面：S-02D-01, UC-8。機能：F-15,F-16。根拠：API一覧!I26:K26。
Controller：`SearchingItemController.deleteSimilarItem`。DB：loss_reports、similar_lost_items。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| reportId | path | 必須 | integer(int32) | 最小=1、DB: loss_reports.id | 内部一意ID。表示No.を指定しない。 |
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

本人所有のreportIdを検証後、指定したsimilar_lost_items(loss_report_id,lost_item_id)関連のみ削除する。拾得物本体は残す。非公開・非保管中でも一覧カードにitemId（内部一意ID）が含まれるため除外可能。管理者による状態変更だけでは候補関連を削除しない。

仕様化の補足：本人のreport所有チェックを先に行い、指定候補関連だけ削除する。全状態で除外可能。拾得物本体は削除しない。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 本人の遺失物または指定候補関連が存在しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-22 管理者用拾得物一覧・検索
`GET /api/admin/found-items`  / operationId: `searchAdminItems`

目的：管理者用拾得物一覧・検索。利用者：管理者。
対応画面：A-02。機能：F-17,F-18。根拠：API一覧!I27:K27。
Controller：`AdminSearchItemController.searchLostItems`。DB：lost_items、image_paths、lost_item_colors、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemNo | query | 任意 | integer(int32) | 最小=1、DB: lost_items.item_no | No.を優先し全受付年度を横断。0/負数/整数でない値は400。 |
| categoryId | query | 任意 | integer(int32) | 最小=1 | 管理者向けの任意のカテゴリ検索条件。未指定ならカテゴリで絞り込まない。itemNo指定時はNo.検索を優先する。 |
| subcategoryIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。例 subcategoryIds=2&subcategoryIds=3。 |
| colorIds | query | 任意 | array<integer(int32)> | 最小件数=0 | 同名Queryを繰り返す。各OR。他の項目とはAND。 |
| foundDay | query | 任意 | string(date) |  |  |
| buildingId | query | 任意 | integer(int32) | 最小=1 |  |
| floorId | query | 任意 | integer(int32) | 最小=1 | 指定号館に所属する階。階指定時は号館必須。 |
| status | query | 任意 | string | 値=["保管中", "処分予定", "返却済み", "処分済み"]、DB: lost_items.item_status |  |
| page | query | 任意 | integer(int32) | 最小=0、既定=0 | 0始まり。省略は0。 |
| size | query | 任意 | integer(int32) | 既定=10、値=[10, 20, 50, 100] |  |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<object> | 必須 | 不可 | 最小件数=0 |  |
| items[].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| items[].subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| items[].colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| items[].isPublic | boolean | 必須 | 不可 | DB: lost_items.is_public |  |
| items[].itemStatus | string | 必須 | 不可 | 値=["保管中", "処分予定", "返却済み", "処分済み"]、DB: lost_items.item_status |  |
| items[].foundDay | string(date) | 必須 | 不可 | DB: lost_items.found_day |  |
| items[].buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.building_id | 内部一意ID。lost_items.building_id |
| items[].floorId | integer(int32) | 必須 | 可 | 最小=1、DB: lost_items.floor_id |  |
| items[].foundTimeSlot | integer(int32) | 必須 | 可 | 最小=0、最大=23、DB: lost_items.found_time_slot |  |
| items[].foundPlace | string | 必須 | 可 | 最大長=50、DB: lost_items.found_place | 管理者のみが取得する具体的な拾得場所（教室名等）。最大50文字、未入力時はnull。学生向けResponseには追加しない。 |
| items[].thumbnailImageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id (代表画像) |  |
| items[].thumbnailUrl | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| page | integer(int32) | 必須 | 不可 | 最小=0 | 0始まり。 |
| size | integer(int32) | 必須 | 不可 | 最小=1、値=[10, 20, 50, 100] | 1ページの件数。 |
| totalElements | integer(int64) | 必須 | 不可 | 最小=0 | 絞り込み・認可後の集合の総件数。 |
| totalPages | integer(int32) | 必須 | 不可 | 最小=0 | ceil(totalElements/size)。0件時は0。 |

レスポンス例：

```json
{
  "items": [
    {
      "itemId": 1501,
      "itemNo": 1,
      "academicYear": 2027,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "isPublic": true,
      "itemStatus": "保管中",
      "foundDay": "2027-03-31",
      "buildingId": 1,
      "floorId": 2,
      "foundTimeSlot": 9,
      "foundPlace": "2503教室",
      "thumbnailImageId": 101,
      "thumbnailUrl": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
    }
  ],
  "page": 0,
  "size": 10,
  "totalElements": 1,
  "totalPages": 1
}
```

### 処理・認可・異常系

初期size=10、10/20/50/100を許可。受付年度DESC→年度内No.DESC（academic_year DESC,item_no DESC,id DESC）、公開/非公開および全状態を検索。itemsではitemId,itemNo,academicYear,category,subcategory,colors,isPublic,itemStatus,foundDay,buildingId,floorId,foundTimeSlot,foundPlace,thumbnailImageId等の管理一覧表示用情報を返す。返却済/処分済も検索対象。No検索優先。指定No.に一致する全年度の拾得物を検索し、管理者一覧では忘れ物No.と拾得日（年月日）を併記して各年度のレコードを区別する（academicYearもResponseに含める）。 代表画像1枚の初回署名URLを直接返す。画像読み込み失敗時はAPI-10で再発行。

仕様化の補足：foundPlaceはExcel J27/K27と同期済み。管理者向けの具体的な拾得場所（lost_items.found_place）をstring|null、最大50文字で返し、未入力時はnull。学生向けResponseには追加しない。号館/階の名称は共通API-05で解決。No検索は全年度優先、未指定条件は除外。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-23 管理者用拾得物詳細・編集初期値
`GET /api/admin/found-items/{itemId}`  / operationId: `getAdminItem`

目的：管理者用拾得物詳細・編集初期値。利用者：管理者。
対応画面：A-03, A-04。機能：F-04,F-19,F-20。根拠：API一覧!I28:K28。
Controller：`AdminSearchItemController.searchLostItemDetail`。DB：lost_items、image_paths、lost_item_colors、return_lists。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.category_id | 内部一意ID。lost_items.category_id |
| subcategoryId | integer(int32) | 必須 | 可 | 最小=1、DB: lost_items.subcategory_id |  |
| colorIds | array<integer(int32)> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| foundDay | string(date) | 必須 | 不可 | DB: lost_items.found_day |  |
| foundTimeSlot | integer(int32) | 必須 | 可 | 最小=0、最大=23、DB: lost_items.found_time_slot |  |
| buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.building_id | 内部一意ID。lost_items.building_id |
| floorId | integer(int32) | 必須 | 可 | 最小=1、DB: lost_items.floor_id |  |
| foundPlace | string | 必須 | 可 | 最大長=50、DB: lost_items.found_place |  |
| isPublic | boolean | 必須 | 不可 | 既定=false、DB: lost_items.is_public |  |
| itemStatus | string | 必須 | 不可 | 値=["保管中", "処分予定", "返却済み", "処分済み"]、DB: lost_items.item_status |  |
| createdDay | string(date) | 必須 | 不可 | DB: lost_items.created_day | DB DEFAULT CURRENT_DATE。編集不可。 |
| images | array<object> | 必須 | 不可 | 最小件数=1 |  |
| images[].imageId | integer(int32) | 必須 | 不可 | 最小=1、DB: image_paths.id | 内部一意ID。image_paths.id |
| images[].url | string(uri) | 必須 | 不可 | 形式="^https://" | 認可後に発行する署名付きURL。180秒有効。期限日時は返さない。実オブジェクトキーや秘密鍵を別項目に返さない。 |
| returnInfo | object | 必須 | 可 |  | 返却済みの現在の返却記録。それ以外はnull。訂正時は返却行自体を削除する。 |
| returnInfo.receiverStudentId | string | 必須 | 不可 | 最小長=1、最大長=10、DB: students.id | 学籍番号。先頭の0を保持する文字列。 |
| returnInfo.receiverStudentName | string | 必須 | 不可 | 最大長=20、DB: return_lists.receiver_student_name |  |
| returnInfo.handler | string | 必須 | 不可 | 最大長=20、DB: return_lists.handler |  |
| returnInfo.receivedAt | string(date-time) | 必須 | 不可 | DB: return_lists.received_at |  オフセット付きISO 8601。 |
| disposedAt | string(date-time) | 必須 | 可 | DB: lost_items.disposed_at |  オフセット付きISO 8601。 |

レスポンス例：

```json
{
  "itemId": 1501,
  "itemNo": 1,
  "academicYear": 2027,
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "foundDay": "2027-03-31",
  "foundTimeSlot": 9,
  "buildingId": 1,
  "floorId": 2,
  "foundPlace": "2503教室",
  "isPublic": true,
  "itemStatus": "保管中",
  "createdDay": "2027-04-01",
  "images": [
    {
      "imageId": 101,
      "url": "https://images.example.invalid/lost-found/photo-101?X-Amz-Expires=180&X-Amz-Signature=EXAMPLE"
    }
  ],
  "returnInfo": null,
  "disposedAt": null
}
```

### 処理・認可・異常系

管理者のみ。画像のimageIdはimage_paths.id、初回署名URLを詳細取得時に直接返す。画像読み込み失敗時はAPI-10で再発行。全状態編集可。拾得物No.（itemNo）・受付年度（academicYear）・受付日（createdDay）は編集不可。itemIdは内部一意ID。 DB項目found_time_slotはSMALLINTの0～23・NULL可。floor_idとfound_placeもNULL可、building_idとfound_dayは必須。

仕様化の補足：セッション本人認可と入力検証を行う。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-24 拾得物新規登録（画像付き）
`POST /api/admin/found-items`  / operationId: `createFoundItem`

目的：拾得物新規登録（画像付き）。利用者：管理者。
対応画面：A-01。機能：F-03,F-15,F-16。根拠：API一覧!I29:K29。
Controller：`ManageLostItemController.addLostItem`。DB：lost_items、image_paths、lost_item_colors、loss_reports、loss_report_colors、similar_lost_items、students。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

multipart/form-data。dataはapplication/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| data | object | 必須 | 不可 |  | 色は0〜3。任意単一値は省略またはnull、色の省略は[]、isPublicの省略はfalse。No./年度/受付日/状態は入力しない。 |
| data.categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.category_id | 内部一意ID。lost_items.category_id |
| data.subcategoryId | integer(int32) | 任意 | 可 | 最小=1、DB: lost_items.subcategory_id |  |
| data.colorIds | array<integer(int32)> | 任意 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| data.foundDay | string(date) | 必須 | 不可 | DB: lost_items.found_day |  |
| data.foundTimeSlot | integer(int32) | 任意 | 可 | 最小=0、最大=23、DB: lost_items.found_time_slot |  |
| data.buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.building_id | 内部一意ID。lost_items.building_id |
| data.floorId | integer(int32) | 任意 | 可 | 最小=1、DB: lost_items.floor_id |  |
| data.foundPlace | string | 任意 | 可 | 最大長=50、DB: lost_items.found_place |  |
| data.isPublic | boolean | 任意 | 不可 | 既定=false、DB: lost_items.is_public |  |
| images | array<string(binary)> | 必須 | 不可 | 最小件数=1、最大件数=3、各10MB以下 | JPEG/PNG/HEIC/HEIF。HEIC/HEIFはJPEG変換。実内容検証 |

JSONパートの例：

```json
{
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "foundDay": "2027-03-31",
  "foundTimeSlot": 9,
  "buildingId": 1,
  "floorId": 2,
  "foundPlace": "2503教室",
  "isPublic": true
}
```

別パート images: 同名パートを1〜3枚分繰り返す。各ファイル10MB以下。

### Response

成功：HTTP 201。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| createdDay | string(date) | 必須 | 不可 |  |  |
| itemStatus | string | 必須 | 不可 | 値=["保管中"] |  |

レスポンス例：

```json
{
  "itemId": 1501,
  "itemNo": 1,
  "academicYear": 2027,
  "createdDay": "2027-04-01",
  "itemStatus": "保管中"
}
```

### 処理・認可・異常系

写真1〜3枚・拾得物色0～3。新画像保存→拾得物/画像パス/色/新規類似候補を同一DBトランザクションで登録・確定。候補作成失敗ならDBをロールバックし、保存済み新画像を補償削除。コミット成功後に新規候補へSMTPメール通知（Spring Mail／JavaMailSender）し、通知失敗でも登録成功201を維持。ERRORはコンソール（可能ならファイル）。新規照合はこの処理のみ。 登録時に受付年度academic_year（INTEGER）と年度内連番item_no（INTEGER）をサーバー側で算出・挿入しDB制約で保証する。受付年度は4月1日0:00（Asia/Tokyo）で切替え、当該年度の最初は1。登録は厚生窓口のタブレット1台で順次実行する運用とし、特別な同時登録用排他ロックは採用しない。年度内の最大item_no＋1を新規番号とし、送信中は登録ボタンを無効化する。番号の重複は許容しないため、DB側の複合UNIQUE(academic_year,item_no)の適用を確認する。既存itemId=lost_items.idは継続採番。返却値のitemIdとitemNoは同一であるとは限らない。 今回添付テーブルでitem_no・academic_yearのINTEGER NOT NULLおよび複合UNIQUEを確認済み。実DDLへの適用は実装時に検証する。created_at/created_dayはDB側DEFAULT、found_dayとbuilding_idは必須、found_time_slot（0～23）・floor_id・found_placeは任意。is_public既定値false。

仕様化の補足：Storage新画像保存が全件成功→単一DB TXで受付年度/年度No算出、拾得物・色・画像パス・新規類似候補を登録→コミット後だけSMTPメール通知（Spring Mail／JavaMailSender）。DB失敗時は全rollback＋新画像補償削除。メール送信失敗は201を維持。1台順次運用/MAX(item_no)+1、初年度MAXなしは1。専用採番ロックや新採番表は追加しない。DB複合UNIQUE違反では失敗し重複番号を保存しない。

| HTTP | 条件 |
|---|---|
| 400 | 必須欠落、不正型/値/関連マスタの所属矛盾、非対応画像形式、画像0枚/4枚以上、破損・読込不能。INVALID_REQUESTと原因別message。 |
| 413 | 画像1枚10MB超過、またはmultipart全体35MB超過。PAYLOAD_TOO_LARGE。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 409 | 年度内No.の複合UNIQUE等に競合。登録はロールバックする。 |
| 500 | 画像保存/DB/類似候補作成に失敗。DBをロールバックし新画像を補償削除。メール送信失敗は本エラーにせず201。 |

画像関連エラーは上記D-07共通表に従う。400は非対応形式・不正枚数・破損画像、413はファイル／全体容量超過、500は正常なHEIC/HEIFの変換処理失敗も含む。全エラーBodyは既存ErrorResponse。画像関連以外の個別codeは未確定。

## API-25 拾得物更新（画像差替え含む）
`PUT /api/admin/found-items/{itemId}`  / operationId: `replaceFoundItem`

目的：拾得物更新（画像差替え含む）。利用者：管理者。
対応画面：A-03。機能：F-04,F-05。根拠：API一覧!I30:K30。
Controller：`ManageLostItemController.editLostItem`。DB：lost_items、image_paths、lost_item_colors、return_lists。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

multipart/form-data。dataはapplication/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| data | object | 必須 | 不可 |  | 全編集キー必須。状態は現在値の維持または保管中/処分予定への変更のみ。返却済み/処分済みを新しい変更先にできない。更新後の既存−削除＋新規画像が1〜3枚。 |
| data.categoryId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.category_id | 内部一意ID。lost_items.category_id |
| data.subcategoryId | integer(int32) | 必須 | 可 | 最小=1、DB: lost_items.subcategory_id |  |
| data.colorIds | array<integer(int32)> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| data.foundDay | string(date) | 必須 | 不可 | DB: lost_items.found_day |  |
| data.foundTimeSlot | integer(int32) | 必須 | 可 | 最小=0、最大=23、DB: lost_items.found_time_slot |  |
| data.buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.building_id | 内部一意ID。lost_items.building_id |
| data.floorId | integer(int32) | 必須 | 可 | 最小=1、DB: lost_items.floor_id |  |
| data.foundPlace | string | 必須 | 可 | 最大長=50、DB: lost_items.found_place |  |
| data.isPublic | boolean | 必須 | 不可 | DB: lost_items.is_public |  |
| data.itemStatus | string | 必須 | 不可 | 値=["保管中", "処分予定", "返却済み", "処分済み"]、DB: lost_items.item_status |  |
| data.removedImageIds | array<integer(int32)> | 必須 | 不可 | 最小件数=0、重複なし | 本体に所属する既存画像IDだけ。既存画像保持は[]。URLやStorageキーを削除指定しない。 |
| newImages | array<string(binary)> | 任意 | 不可 | 最小件数=0、最大件数=3、各10MB以下 | 追加なしなら省略。最終枚数は既存−削除＋追加で1〜3枚。形式・変換はD-07共通 |

JSONパートの例：

```json
{
  "categoryId": 1,
  "subcategoryId": 2,
  "colorIds": [
    1
  ],
  "foundDay": "2027-03-31",
  "foundTimeSlot": 9,
  "buildingId": 1,
  "floorId": 2,
  "foundPlace": "2503教室",
  "isPublic": true,
  "itemStatus": "保管中",
  "removedImageIds": []
}
```

別パート newImages: 追加写真。新規追加なしなら省略。上例のremovedImageIds=[]は既存全保持。

### Response

成功：HTTP 204。Cache-Control: no-store。

Bodyなし（Content-Length 0）。

### 処理・認可・異常系

更新後の写真は1〜3枚。新規画像にはAPI-24と同じD-07の形式・10MB制限・HEIC/HEIF変換を適用する。No./受付日は変更不可。保管中・処分予定への訂正は可能だが返却済み/処分済みへの変更は専用確定APIだけ。返却済み→訂正時は返却情報を、処分済み→訂正時は処分日時をクリアする。状態変更でもbookmarks/similar_lost_itemsは保持。Object Storage画像差替えはDBコミット後の旧画像削除と失敗時清掃を別途実装検証。 DBのfound_time_slotはSMALLINT（0～23、任意）、floor_id・found_placeは任意。created_day/academic_year/item_noは管理画面から編集しない。

仕様化の補足：新画像保存→単一DB TXで本体・色・画像パス・状態訂正を更新。削除指定画像は対象itemId所有を確認。DB失敗時は新画像だけ補償削除、既存画像は維持。コミット後に不要旧画像を削除、失敗はERROR/後続清掃（DB更新を巻き戻さない）。返却済み→保管中/処分予定ならreturn_lists行をDELETE、処分済み→訂正ならdisposed_at=NULL。通常変更でbookmarks/similar_lost_itemsを消さない。編集で類似照合・SMTPメール通知（Spring Mail／JavaMailSender）しない。

| HTTP | 条件 |
|---|---|
| 400 | 削除画像が対象に所属しない、最終写真0枚/4枚以上、非対応画像形式、破損・読込不能、不正分類/場所、必須キー欠落。INVALID_REQUESTと原因別message。 |
| 413 | 画像1枚10MB超過、またはmultipart全体35MB超過。PAYLOAD_TOO_LARGE。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 409 | 許されない状態変更または並行返却/処分等との競合。 |
| 500 | 新画像保存やDB更新に失敗。既存画像と既存DBを維持。コミット後の旧画像清掃失敗は更新成功204を維持。 |

画像関連エラーは上記D-07共通表に従う。400は非対応形式・不正枚数・破損画像、413はファイル／全体容量超過、500は正常なHEIC/HEIFの変換処理失敗も含む。全エラーBodyは既存ErrorResponse。画像関連以外の個別codeは未確定。

## API-26 返却確定
`POST /api/admin/found-items/{itemId}/return`  / operationId: `returnFoundItem`

目的：返却確定。利用者：管理者。
対応画面：A-04。機能：F-19,F-20,F-23。根拠：API一覧!I31:K31。
Controller：`ManageLostItemController.returnLostItem`。DB：lost_items、return_lists、students。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| itemId | path | 必須 | integer(int32) | 最小=1、DB: lost_items.id | 内部一意ID。表示No.を指定しない。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| receiverStudentId | string | 必須 | 不可 | 最小長=1、最大長=10、DB: students.id | 学籍番号。先頭の0を保持する文字列。 |
| receiverStudentName | string | 必須 | 不可 | 最小長=1、最大長=20、DB: return_lists.receiver_student_name |  |
| handler | string | 必須 | 不可 | 最小長=1、最大長=20、DB: return_lists.handler |  |

リクエスト例：

```json
{
  "receiverStudentId": "26fi001",
  "receiverStudentName": "学生 太郎",
  "handler": "厚生 花子"
}
```

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| itemStatus | string | 必須 | 不可 | 値=["返却済み"] |  |
| receivedAt | string(date-time) | 必須 | 不可 |  | DBが自動記録。 オフセット付きISO 8601。 |

レスポンス例：

```json
{
  "itemId": 1501,
  "itemStatus": "返却済み",
  "receivedAt": "2027-04-01T11:00:00+09:00"
}
```

### 処理・認可・異常系

返却先学生が未登録の場合は拒否（エラーコードの詳細はOpenAPIで具体化）。保管中または処分予定で現物あり・窓口本人確認済みの場合のみ。return_lists登録と状態変更は同一DBトランザクション。返却済みへの変更でbookmarks/similar_lost_itemsは削除しない。 新テーブル定義のreturn_lists.lost_item_idはUNIQUE。返却記録の重複を防ぎ、receiver_student_idはstudents.idへのFK、handlerは実際の扱者名を記録する。

仕様化の補足：現在の状態が保管中/処分予定かを更新時に検証。students存在確認、return_lists INSERTとlost_items状態更新を同一TX。日時はDB DEFAULT。氏名は窓口確認した入力値、学生マスタ氏名と自動一致を必須とする要件はない。QRはReactで読取、本人確認は担当員が行う。

| HTTP | 条件 |
|---|---|
| 400 | 受取学生がstudents未登録、必須項目欠落、文字数超過等。未登録エラーの個別codeは未確定。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 対象不存在、本人の対象でない場合の存在秘匿、または学生に公開不可。 |
| 409 | 返却可能な状態でない、返却記録重複、または処分等との競合。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-27 処分予定の拾得物一覧
`GET /api/admin/disposal-candidates`  / operationId: `getDisposalCandidates`

目的：処分予定の拾得物一覧。利用者：管理者。
対応画面：A-05。機能：F-07,F-08。根拠：API一覧!I32:K32。
Controller：`ManageLostItemController.getScheduledDisposableItems`。DB：lost_items、lost_item_colors、categories、subcategories、colors。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| sort | query | 任意 | string | 既定="itemNoDesc"、値=["itemNoDesc", "itemNoAsc"] | 年度→年度内No→内部IDの複合順。 |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| items | array<object> | 必須 | 不可 | 最小件数=0 |  |
| items[].itemId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.id | 内部一意ID。lost_items.id |
| items[].itemNo | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.item_no | 受付年度内の表示番号。年度をまたいで重複し得る。内部IDとは別。 |
| items[].academicYear | integer(int32) | 必須 | 不可 | DB: lost_items.academic_year | 受付年度の開始年。4/1 00:00 Asia/Tokyoで切替。例：2027-03-31の受付は2026年度。入力・編集不可。 |
| items[].category | string | 必須 | 不可 | 最大長=20、DB: categories.name |  |
| items[].subcategory | string | 必須 | 可 | 最大長=50、DB: subcategories.name |  |
| items[].colors | array<string> | 必須 | 不可 | 最小件数=0、最大件数=3、重複なし |  |
| items[].foundDay | string(date) | 必須 | 不可 |  |  |
| items[].buildingId | integer(int32) | 必須 | 不可 | 最小=1、DB: lost_items.building_id | 内部一意ID。lost_items.building_id |
| items[].floorId | integer(int32) | 必須 | 可 | 最小=1 |  |
| items[].foundPlace | string | 必須 | 可 | 最大長=50 |  |

レスポンス例：

```json
{
  "items": [
    {
      "itemId": 1501,
      "itemNo": 1,
      "academicYear": 2027,
      "category": "電子機器",
      "subcategory": "USBメモリ",
      "colors": [
        "黒"
      ],
      "foundDay": "2027-03-31",
      "buildingId": 1,
      "floorId": 2,
      "foundPlace": "2503教室"
    }
  ]
}
```

### 処理・認可・異常系

処分予定の全件をページングなしで取得。Reactで初期全選択・個別解除・件数確認。新しい順／古い順切替。初期sort=itemNoDesc。itemNoDescはacademic_year DESC,item_no DESC,id DESC、itemNoAscはacademic_year ASC,item_no ASC,id ASC。年度ごとのNo.重複はitemIdで区別し、画面にはNo.と受付年度を別表示する。

仕様化の補足：ページングなし。Reactで初期全選択/個別解除/選択件数確認。場所名はAPI-05を再利用。sortは年度→年度内No→内部IDの同方向複合順。

| HTTP | 条件 |
|---|---|
| 400 | 形式・入力検証エラー。必須欠落、不正型/値/関連マスタの所属矛盾。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだが必要なロール権限を持たない。GETはCSRFトークンを要求しない。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-28 選択拾得物の処分確定
`POST /api/admin/disposals`  / operationId: `disposeItems`

目的：選択拾得物の処分確定。利用者：管理者。
対応画面：A-05。機能：F-08。根拠：API一覧!I33:K33。
Controller：`ManageLostItemController.disposeItems`。DB：lost_items。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。Cookie: セッション（ログイン前はCSRFに対応する事前セッションも保持）。 CSRF: API-29のheaderNameでtokenを必須送信。

### Request Body

application/json。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| itemIds | array<integer(int32)> | 必須 | 不可 | 最小件数=1、重複なし |  |

リクエスト例：

```json
{
  "itemIds": [
    1501,
    1502
  ]
}
```

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| updatedCount | integer(int32) | 必須 | 不可 | 最小=1 |  |
| updatedItemIds | array<integer(int32)> | 必須 | 不可 | 最小件数=1、重複なし |  |

レスポンス例：

```json
{
  "updatedCount": 2,
  "updatedItemIds": [
    1501,
    1502
  ]
}
```

### 処理・認可・異常系

実物を処分した後に実行。itemIdsの全件が処分予定であることを検証し、同一DBトランザクションで処分済み・disposedAtを一括更新。途中失敗/競合は全体失敗（例：409）。関連bookmarks/similar_lost_itemsは保持し、年度の実体物理削除時のみCASCADE。

仕様化の補足：全指定IDが現存し処分予定であることを再検証して1DB TX。条件付き更新/必要な行ロック等で並行返却・二重操作を検出し1件でも競合なら全rollback409。採番用の特別ロック不採用とは別の更新整合性。0件/重複IDは400。処分日時を自動記録、関連データを保持。

| HTTP | 条件 |
|---|---|
| 400 | itemIdsが空、整数以外。 |
| 401 | 未認証、セッション失効、またはログイン資格情報不一致。 |
| 403 | 認証済みだがロール権限不足、またはCSRFトークン欠落/不正。CSRF検証は認証判定より先に403となる場合がある。 |
| 404 | 指定対象が存在しない。更新なし。 |
| 409 | 1件でも現在処分予定でない、または返却/二重処分等と競合。全件更新なし。 |
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-29 CSRFトークン取得（専用GET採用）
`GET /api/auth/csrf`  / operationId: `getCsrfToken`

目的：CSRFトークン取得（専用GET採用）。利用者：未認証/認証済み。
対応画面：AUTH-01, AUTH-02, 全更新系。機能：F-01,F-02。根拠：API一覧!I34:K34。
Controller：`AuthController.getCsrfToken`。DB：業務DB更新なし。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：Accept: application/json。既存Cookieがあれば送信。初回も利用可能。 CSRFヘッダー不要。

Request Body：なし。GET/DELETE/再開19へ空JSONを必須送信しない。

### Response

成功：HTTP 200。Cache-Control: no-store。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| token | string | 必須 | 不可 | 最小長=1 | 現在のセッションに対応するCSRFトークン。 |
| headerName | string | 必須 | 不可 | 最小長=1 | 更新系で使用する実際のヘッダー名。例示のX-CSRF-TOKENに固定せずこの値を使用。 |

レスポンス例：

```json
{
  "token": "example-csrf-token",
  "headerName": "X-CSRF-TOKEN"
}
```

### 処理・認可・異常系

API-29を採用確定。未認証のGET /api/auth/csrfでtoken/headerNameを取得し、Cache-Control:no-store。Spring SecurityのCSRF保護を維持し、ログイン前・成功後・ログアウト後に再取得。更新系は返却headerNameで送信。今回は代替方式への切替を行わない。

仕様化の補足：permitAll。トークンは実セッションに保存して返す。ログイン前・成功後・ログアウト後に取得。token/headerNameだけを返し、フレームワークのCsrfToken全体を無条件シリアライズしない。

| HTTP | 条件 |
|---|---|
| 500 | DB/画像保存・署名URL生成などの想定外障害。内部例外は開示しない。 |

全エラーBodyはErrorResponse。個別code未確定。

## API-30 管理者ログイン状態確認
`GET /api/admin/me`  / operationId: `getAdminMe`

目的：管理者ログイン後、画面への復帰時などにセッションと管理者権限の有効性を軽量に確認する。利用者：管理者。
対応画面：AUTH-02、A-01〜A-06（共通認証確認）。機能：F-02。根拠：API一覧!I35:K35。
Controller：`AdminMeController.getMe`（実装時の名称案）。DB：業務DB参照・更新なし。

### Path・Query・Header

| 名前 | 場所 | 必須 | 型 | 制約 | 説明 |
|---|---|---|---|---|---|
| なし | Path/Query | — | — | — | 業務パラメータなし |

Header：`Accept: application/json`、既存のセッションCookieを送信。GETのためCSRFヘッダー不要。

Request Body：なし。

### Response

成功：HTTP 200。`Cache-Control: no-store`。既存の`AdminLoginResponse`と同じレスポンス構造を再利用する。

| 項目 | 型 | キー | null | 制約・DB対応 | 説明 |
|---|---|---|---|---|---|
| role | string | 必須 | 不可 | 固定値 `ADMIN`（認証情報から導出） | 管理者として認証済みであることを示す。PINやセッションIDは返さない。 |

レスポンス例：

```json
{
  "role": "ADMIN"
}
```

### 処理・認可・異常系

Spring Securityの既存セッションで認証済みかつ管理者ロールかを判定する。拾得物一覧API-22や選択肢API-05、DB検索を呼ぶ必要はない。学生用API-04は引き続き学生本人情報・QR表示用に維持する。

フロントは管理者画面への復帰時などに必要な場合のみ呼び出す。React側の10分無操作ロック判定を優先し、無操作時のポーリング・セッション延命に流用しない。画面復帰だけで実操作タイマーを延長しない。CSRF検証は不要。

| HTTP | 条件 |
|---|---|
| 401 | 未認証、セッションなし、セッション失効。管理者ログイン画面へ戻す。 |
| 403 | 認証済みだが管理者権限がない（学生セッション等）。401とは区別する。 |
| 500 | 想定外のサーバー障害。内部例外は開示せず、認証失効とは断定しない。 |

全エラーBodyはErrorResponse。個別code未確定。ネットワークエラーはHTTPエラーとは区別し、必要に応じ再試行可能な状態を表示する。

## DB更新と内部処理

| 操作 | DBトランザクションの境界 | Storage/通知・失敗 |
|---|---|---|
| 12/13 | 本人bookmarksの追加/削除。追加は公開保管中と一意性を再検証 | 拾得物本体を変更しない |
| 16/17 | loss_reports＋loss_report_colors | 既存拾得物の照合/通知なし |
| 18/19 | 状態＋終了理由を同時更新 | 終了は既存候補を消さず、新規照合対象から外す。再開も遡及照合なし |
| 21 | 本人所有を検証して候補関連だけ削除 | 本体を消さない |
| 24 | lost_items＋lost_item_colors＋image_paths＋新規similar_lost_itemsを1TX | 先に新画像保存。DB失敗はrollback＋保存済み新画像補償削除。コミット後にSpring Mail（JavaMailSender）でメール送信。メール送信失敗でも201 |
| 25 | 本体＋色＋画像パス＋訂正時の返却行削除/処分日時NULLを1TX | 新画像保存→DB→コミット後だけ旧画像削除。DB失敗は新画像を補償し旧画像保持。旧画像清掃失敗でも204 |
| 26 | return_lists INSERT＋lost_items返却済み化 | DEFAULT返却日時、受取学生FK、親ごとUNIQUE。失敗は全rollback |
| 28 | 指定全件を再検証し処分済み＋disposed_atを1TX | 1件でも競合/失敗なら全件rollback。関連は保持 |

Spring Data JDBCではServiceのトランザクションで複数Repository/明示SQLをまとめる。JPAのカスケード・dirty checking・Hibernateは前提にしない。条件付きUPDATEや必要な行ロック等で返却/処分/訂正の二重操作を検出する。採番用の特別ロック不採用はこの整合性検証を省略する意味ではない。ストレージの補償や送信はDBの原子的更新に含められない。

年度No.は窓口タブレット1台で順次登録。年度は受付日の日本時間に合わせ、同年度MAX(item_no)+1、初回は1。itemIdのIDENTITYは継続する。NOT NULL、UNIQUE(academic_year,item_no)、item_no>=1を適用。ボタン二重送信抑止とDB制約で失敗を検出し、独断で新採番表・API・UUIDを追加しない。年度境界でDB DEFAULTの受付日とアプリ算出年度がずれないことを実装時に確認する。

類似照合は24の新規時だけ。捜索中の届を対象にカテゴリ完全一致、届サブカテゴリがあれば完全一致、届の色があれば共通色1個以上。未指定のサブカテゴリ/色条件は除外。日/場所/メモ・公開可否は判定条件にしない。同じ(reportId,itemId)の候補を重複作成せず、コミットした新規pairだけを通知対象にする。学生メールはstudentId+'@ms.dendai.ac.jp'。非公開候補の写真・分類・Storage URL等はメールにも漏らさない。SMTPサーバーへの送信受付と宛先への実際の到達を区別し、タイムアウト後の無条件再送による二重通知を避ける。通知履歴専用DB表を追加しないため、障害をまたぐ永久的なexactly-once配送まで保証した契約にはしない。

F-07：Asia/Tokyoの毎日0時、created_day+90日<=当日の保管中を処分予定へ更新。実物処分はしない。bookmarks/similar_lost_itemsを残す。

F-21：4/1 0時、受付年度が現在年度−2以下、かつ返却済み/処分済みだけ物理削除。2027-04-01なら2025年度以前（受付日<=2026-03-31）。保管中/処分予定は除外。関連bookmarks/similar/画像パス/色/返却行はFK CASCADE。学生のloss_reports自体は消さない。Storage実体は別清掃。保存済みパスを削除前に取得し、DB失敗時に必要画像を先に消さない。清掃失敗時の追跡/担当/再実行はD-07で決定する。残存No.を再採番しない。これらは内部ジョブで公開APIを追加しない。


## DTOとDBの対応

| JSON | DB | 変換・制約 |
|---|---|---|
| itemId / itemNo / academicYear | lost_items.id / item_no / academic_year | それぞれ別INTEGER。No.は年度内のみ一意 |
| categoryId / subcategoryId | *_items.category_id,subcategory_id / loss_reports同列 | 親子の複合FK。subcategoryIdはnull可 |
| category / subcategory / colors | categories.name / subcategories.name / colors.name | 公開表示は名称文字列。色は各中間表をJOIN。制限カードは全null |
| colorIds | lost_item_colors.color_id / loss_report_colors.color_id | DBは複合PK。拾得0〜3、遺失0以上 |
| foundDay / foundTimeSlot / foundPlace | lost_items.found_day / found_time_slot / found_place | date必須、0〜23 nullable、VARCHAR(50) nullable |
| lostDay / lostPlace / memo | loss_reports.lost_day / lost_place / memo | date nullable、VARCHAR(50) nullable、TEXT nullable。メモ上限未指定 |
| buildingId / floorId | 各本体building_id / floor_id | 複合FKで所属検証。届の階ありなら号館必須 |
| buildingName / floorName | buildings.name / floors.name | JOIN。未指定null。14で返す |
| createdDay / createdAt | lost_items.created_day / loss_reports.created_at | DB DEFAULT。createdDayは学生に返さない |
| isPublic / itemStatus / disposedAt | lost_items.is_public / item_status / disposed_at | disposedAtは処分済み iff 非null。学生制限DTOに生値を返さない |
| status / closureReasonId | loss_reports.status / closure_reason_id | 捜索中⇔理由null、終了⇔理由あり。updated_atはDBトリガー |
| receiverStudentId / receiverStudentName / handler / receivedAt | return_lists各snake_case列 | 学籍番号10/氏名20/扱者20、received_at自動。訂正時は行DELETE |
| imageId / thumbnailImageId | image_paths.id | 代表画像IDとURLは同じ画像。画像pathは公開しない |
| url / thumbnailUrl | image_paths.pathから認可後に生成 | 永続DB列ではない。署名URLは180秒 |
| studentId / name | students.id / name | VARCHAR(10)/VARCHAR(20)。pass/PINハッシュは返さない |
| closureReasons[].name | closure_reasons.reason | DTOで名称変換。5理由のID固定値は未指定 |
| isBookmarked / similarCount | 本人bookmarks EXISTS / similar_lost_items COUNT | 導出値。新DB列不要 |
| displayState / available / role | 状態・認可から導出 | 新DB列不要。availableはPUBLIC_HELDのときだけtrue |

VARCHAR(n)は最大n文字の可変長であり固定長ではない。INTEGERにJava int/Integer、SMALLINT時間帯にInteger、DATEにLocalDate、TIMESTAMPTZにOffsetDateTime等を対応させる。SQL名とJava/JSON名の差はMapping/明示SQLで吸収する。


## Swagger UIと実装時の利用

本YAMLをSwagger UIのurlまたはspec設定に読み込ませる。ファイルの生成だけではSpring Bootの公開ルートは追加されない。まず29操作とmultipart/oneOfの表示を確認し、実装後にAPI-29→ログイン→API-29→API-30（管理者の場合）→業務API→ログアウトの順で確認する。CookieをAuthorize欄から手入力すれば動くとは扱わない。ブラウザのCookie制約があるため、同一オリジンの既存セッション利用と、必要に応じwithCredentials/requestInterceptorによるCSRFヘッダー付与を実環境で検証する。実接続前は仕様閲覧用とする。[Swagger UI公式設定](https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/)、[Cookie認証の制限](https://swagger.io/docs/specification/v3_0/authentication/cookie-authentication/)。

既存pom.xmlのinputSpecは旧設計/openapi.yamlを向いているため、後続実装時にこのdocs/api/openapi.yamlへ変更する必要がある。今回はpom/生成コードを変更していない。Spring Boot 4系にspringdocを追加する場合は対応する3系を選び、2系を前提にしない。Java21/nullable/multipart/oneOf/PUT欠落検証を生成後に確認する。

## 未確定事項と検証

配置/画像上限/コード表/代表画像選択/API20順序/API05の最終承認は[API仕様確認結果.md](API仕様確認結果.md)を参照。YAMLのx-*は追跡・未確定事項を示し、DB新列の追加を意味しない。OpenAPIのrequiredとnullableは別。Javaでnullを許可する項目はInteger/Boolean等を用い、JSONキー欠落と明示nullの区別（PUT）はデシリアライズ/検証で担保する。oneOfや状態間の条件は生成DTOだけに任せずServiceでも検証する。
