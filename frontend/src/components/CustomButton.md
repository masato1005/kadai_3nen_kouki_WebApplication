# AppButton（UI-02）

参照：Figma 最終調整 / 914-ボタン。2026-11-02に21 Variantsと配置例のプロパティ・スクリーンショットを再取得。共通Buttonには画像・SVGアセットなし。

## API・互換性

`AppButton`、`AppButtonProps`、`ButtonVariant`、`ButtonVariantsPreview`、default export（ButtonVariantsPreview）、旧`designTokens` exportを維持。通常のHTML button属性・onClick・className・style・aria-*・data-*を渡せる。新しいUIライブラリは不要。

| Prop | 仕様 |
|---|---|
| label | 必須の文字列。ラベルの文言から外観・業務処理を推測しない |
| variant | primary（新しい既定）、outline、black、dark、secondary、light、studentPrimary、adminPrimary、danger |
| size | lg（既定）=regular、md=compact、login、close。旧lg/mdは継続利用可 |
| theme | 任意のstudent/admin。省略時は親のUI-01テーマを継承、テーマ外は学生色。固定色の旧studentPrimary/adminPrimaryはthemeより優先 |
| loading | trueでnative disabledとaria-busyを有効にし、spinnerと読み上げ用「処理中」を表示。labelは維持 |
| disabled | native disabled。loading=trueならdisabled=falseでも操作不可 |
| type | 既定button。フォーム送信時だけsubmitを明示 |
| fullWidth | 親幅100%。既定は内容に応じた幅、loginは最大400px |
| textStyle | default=Noto Sans JP/700、latinSemibold=Inter/600（戻る・変更取り消しの例外）。loginはInter/700 |

外観：primaryはテーマMain、outline/lightは白地黒文字、blackは#000000、dark/secondaryは#2D3748。secondaryは旧コードの#676767から実際のFigma「捜索終了・候補除外・bookmark削除」の濃灰へ整合した。旧dangerの赤#E53E3Eは既存互換専用として維持しており、914のFigma対応variantではない。処分はdark、画像削除はadminPrimaryの配置値を使う。

旧designTokensオブジェクトは外部import互換のため保持する。新しいAppButtonの描画では利用せず、色・字体・余白・角丸は共通CSSトークンを参照する。SearchArea・AdminRegisterPageの重複定義は今回は変更しない。

## Figma対応

| Figmaノード・Variant | AppButton |
|---|---|
| 10483:16395 / 11登録、16396 / 12更新、16397 / 13取り消す | variant=black、size=regular |
| 10483:16398 / 14閉じる | outline、close（左右64px） |
| 10483:16399 / 15キャンセル | outline、regular |
| 10483:16400 / 16戻る、16436 / 17変更取り消し | outline、regular、textStyle=latinSemibold |
| 10483:16813 / 18bookmark登録、16819 / 19QR | studentPrimary、compact |
| 10483:16816 / 18bookmark削除 | secondary、compact |
| 10483:16829 / 20マイQR、16401 / 21情報更新、16403 / 23捜索再開 | studentPrimary、regular |
| 10483:16402 / 22捜索終了、16404 / 24候補除外 | secondary、regular |
| 10483:16405 / 31返却、16406 / 32次へ、16407 / 33完了、10523:2540 / 36削除 | adminPrimary、regular |
| 10483:16408 / 34処分 | dark、regular |
| 10483:16409 / 35情報更新 | outline、regular |
| 配置10483:16422 / 学生登録、16505 / 管理者登録 | primary＋学生／管理者の親テーマ（Set既定の黒からoverrideされた値） |
| 10463:5458 / 学生ログイン、5432 / 管理者ログイン | primary、login。既存ログイン画面のボタンは置換していない |

通常：padding24px 96px、32px/700、radius12、線1px #676767、影なし。Compact：padding24px 32px、24px/700。Login：20px/700、radius4、線なし、高さ40pxを基準にする。通常の幅は「登録する」322px、Compactは「ブックマークに登録」282px等で文言により変わる。固定幅を全Buttonへ設定しない。

## 実装上の追加判断（Figmaの正式値ではない）

- Figmaのline-heightはAUTO。Webでは測定済みラベル矩形高38px（通常）・29px（Compact）・39px（Inter600）・24px（login）をラベルのline boxへ割り当て、短い一行で高さ88/79/89/40pxとなるようにした。これはブラウザでの配置方法であり、Figmaのline-heightがその数値だったという意味ではない。
- 実フォントの配信はUI-01の方針を継続し、Noto Sans JP/Interがない端末では既存fallbackを使用する。字体差は別途確認事項。
- Hover：primaryは既存ログインと同じDark色、outlineは白をbrightness(.94)、濃灰・旧dangerはbrightness(.9)。黒は色を維持。Focus：3px outline、offset3px。Disabled/Loading：Bootstrap既定と同じopacity .65。これらは操作性の追加仕様であり、Figmaの状態Variantは未定義。
- Loadingは制御型Prop。呼出側が処理開始時にloadingを立てる。Button内でAPIを呼ばず、Promise・業務処理を自動管理しない。native buttonがdisabled中のマウス・Enter・Space・submitを抑止する。
- 表示幅の上限は親幅100%、長いラベルは折返して高さを伸ばす。1024px以下は通常/closeの左右paddingを32pxへ減らす。タブレットの追加配置方針であり、Figmaの確定値ではない。タッチ端末のloginは既存方針に合わせ44px以上。
- spinnerは追加状態用のCSS表示。reduced-motionではアニメーションを止める。
- プレビューのHover/Focus見本は開発ページのCSSだけで固定表示する。製品用のpreview状態Propは追加していない。

## 確認場所

開発時のみ`/ui-preview`。21 Variants、配置override、両テーマ、全サイズ、状態、長い日本語、クリック／キーボード／submitの固定データ確認を含む。開発ページはAPIを呼ばず、本番除外はUI-01の条件を維持する。

日本語fallbackの検証：Interには日本語グリフがないため、ButtonのInter指定は`Inter, var(--lf-font-family-jp)`とし、system-uiの日本語代替による字幅差を避ける。UI-01の共通フォント定義や既存ログインCSSは変更しない。
