# 共通入力UI（UI-03-A）

既存画面への適用は後続作業。認証・API・業務バリデーションを含まない部品です。
`/ui-preview`（Vite development限定）で両テーマと固定データの操作例を確認できます。

## 公開API

| export / ファイル | Props |
| --- | --- |
| `Input` / `Input.tsx` | HTML inputの全標準Propsとref。`appearance?: 'standard' \| 'login' \| 'search'`（既定standard）。`type`の既定text。native `size`は数値のまま保持 |
| `Select` / `Select.tsx` | HTML selectのPropsとref（childrenはoptionsで指定）。`options: readonly {value: string \| number; label: string; disabled?: boolean}[]`、`placeholder?: string`。DOMから返る値はHTML標準の文字列 |
| `Textarea` / `Textarea.tsx` | HTML textareaの全標準Propsとref。`rows`の既定1、縦方向にリサイズ可能 |
| `FormField` / `FormField.tsx` | `label: ReactNode`、`children: (field) => ReactNode`、`id?`、`required?`、`hint?: ReactNode`、`error?: string`、`describedBy?: string`、`appearance?: 'standard' \| 'login'`、その他divのProps（id/children除く） |
| `RequiredBadge` / `RequiredBadge.tsx` | children以外のspanのProps。「必須」を表示。単独では入力のrequiredを設定しない |
| `ErrorMessage` / `ErrorMessage.tsx` | `message?: string`、children以外のpのProps。空文字・空白・undefinedなら非表示。既定role=alert / aria-atomic=true |

Input / Select / Textareaは内部に入力状態を持ちません。`value + onChange` または `defaultValue` を使い、途中でControlled/Uncontrolledを切り替えないでください。
Selectのplaceholderを使用する場合、空文字は未選択用に予約します（選択後に戻す必要がある場合は通常の空値optionを呼出側で用意し、placeholderを使わない）。カテゴリ変更時の子選択クリアは呼出側で実施します。multiple/listboxもHTML標準Propsを維持しますが、Figmaの代表例は単一選択です。

```tsx
const inputRef = useRef<HTMLInputElement>(null)
<FormField id="place" label="場所" required hint="棟・階など" error={placeError}>
  {field => <Input {...field} ref={inputRef} name="place" value={place}
    onChange={event => setPlace(event.target.value)} />}
</FormField>
```

`field`のid / required / aria-invalid / aria-describedbyを**1つの入力部品へ展開**してください。id省略時はReact useIdを使用します。`describedBy`に外部説明IDを渡すと補足・エラーIDと重複なく結合します。`required`はネイティブ制約であり、業務検証は画面側の責務です。エラー文言は画面から安全な説明を渡し、PIN・パスワード・トークンを含めないでください。部品は入力値をエラー文に複写しません。

PINは呼出側で文字列として扱い、例：`type="password" inputMode="numeric" maxLength={6}`。共通InputにはPIN桁数検証・認証を実装しません。パスワード表示切替は後続でInputを包む構成を検討し、既存ログインの切替・AUTH-02を維持します。

## Figma対応と実装判断

ファイル `OI8EeSQtCxzWaip7Y6Kq0x` / 最終調整。以下の実プロパティとスクリーンショットを照合しています。幅は配置例であり、コンポーネントは親幅100%です。

| ノード | 実測した代表値 | 対応 |
| --- | --- | --- |
| 10463:5447、5454、5428 | 400×40、r4、左右12、border1 #A4A4A4、Inter14/400 | Input appearance=login。パスワードの目アイコンは今回の部品に含めない |
| 10463:4255 | 535×66、上下20/左24/右16、r12、border1 #676767、Noto Sans JP20/400 | standard Input。矢印の子ノードは非表示であることを確認 |
| 10483:15611 | 597×74、左64/右8、検索画像32×32 | search Input、画像はデザインから取得したローカル素材 |
| 10463:4213 | 364×66、r12、border1 #676767、Noto20/400 | Select。矢印SVGの固有寸法13.4142×8.12132を維持。文字との重なりを防ぐため右paddingはFigma8から36へ調整 |
| 10463:4875 | 1024×98、上24/右8/下48/左24、r12、Noto20/400 | Textarea（rows=1で代表高さ、複数行は拡張） |
| 10463:4211 | 50×29、r20、border1 #E53E3E、Inter16/700、上下4/左右8 | RequiredBadge |
| 10463:4208 | 364×103、縦gap8、ラベル/必須gap10、Noto20/500 | standard FormField |
| 10463:5442 | 400×75、縦gap6、ラベル/必須gap10、Inter24/700 | login FormField |

904/905メニュー（10463:1956 / 10463:1935）の構造も確認。ネイティブSelectの開いたメニューはOS描画で、これらのカスタムメニュー寸法は再現しません。固定カテゴリ・API通信を含めず、連動は呼出側で処理します。

色・文字サイズ・font-weight・余白・角丸・テーマはUI-01のtokens.css/themes.cssを再利用し、Surface/Light GrayのPaint/Variable差は変更していません。新CSSはlf-*要素に限定します。影は通常なし。

Figmaの文字行高はAUTOです。Webでは実測文字枠の24px/17px/19px/29pxを採用したもので、Figmaの数値行高として確定していません。Interは端末依存、JPは既存fallbackを使用します。フォント配信は追加しません。

Focusは既存Reactのテーマ色＋3px/20%リング、Errorは既存danger色、DisabledはBootstrap secondary-bgを使用。ErrorMessageは既存ログインの14px/1.5を基準にしています。これらの状態、ネイティブSelectの右余白、coarse pointer時login最小44pxは操作性・アクセシビリティの追加判断であり、Figmaで確認済みの正式状態値ではありません。Focusの静止見本はプレビューだけに限定しています。

## 試験

既存45件は `npm test` を維持。追加操作試験は `node tests/formControls.browser.mjs` で、起動済みVite（既定http://127.0.0.1:5187）を使用します。PlaywrightとChromeを利用できる開発環境が必要です。プロジェクトへ依存追加はしていません。`PLAYWRIGHT_MODULE`でインストール済みplaywrightの絶対パス、`UI_PREVIEW_URL`でURL、`UI_EVIDENCE_DIR`で画像・JSON保存先を指定できます。試験はAPI・外部ネットワークを遮断し、固定プレビューのみを操作します。
