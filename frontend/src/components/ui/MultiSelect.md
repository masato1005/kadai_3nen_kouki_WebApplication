# UI-03-C MultiSelect / CascadingSelect

実API・業務画面を含まない共通入力。UI-01のトークン・テーマ、UI-03-AのFormField/Select/ErrorMessage/RequiredBadge、UI-03-BのCheckboxを再利用します。既存公開Propsは変更していません。

## MultiSelect

```tsx
const [colors, setColors] = useState<string[]>([])
<MultiSelect label="色" options={options} value={colors}
  onChange={setColors} maxSelections={3} name="colorIds" />
```

| Props | 意味 |
| --- | --- |
| label: string | 可視ラベルとアクセシブルな名前。内部FormFieldが担当 |
| options: readonly MultiSelectOption[] | `{value: string; label: string}`。表示文字と選択IDを分離。重複valueは最初の候補を使用 |
| value?: readonly string[] | Controlledの現在値。onChangeで親が更新 |
| defaultValue?: readonly string[] | Uncontrolledの初期値。resetは初回の既定値へ戻す |
| onChange?: (values: string[]) => void | 利用者による選択・解除・全解除を一意な配列で通知。nativeイベントではない |
| maxSelections?: number | 正の整数。省略時は候補数の範囲で上限未設定。0/負数/小数/非有限値は設定エラー |
| required?: boolean | 既定false。1個以上必要。nativeフォーム検証へ連携 |
| disabled?: boolean | 開閉・選択・解除・送信を無効化。値自体は保持 |
| placeholder?: string | 未選択の表示。既定「選択してください」 |
| hint?: ReactNode / error?: string | 補足・画面側エラー。errorは表示用であり、画面側業務バリデーションを代行しない |
| loading?: boolean / loadError?: string | 外から取得状態を渡す。実fetchは行わない。読み込み中/失敗時は値を保持し編集を抑止、フォーム検証は未完了扱い |
| emptyMessage?: string | 候補0件の表示 |
| id / name / form / aria-* | idはtriggerへ。nameは選択値ごとのhidden inputへ。formは各入力にも渡す。aria属性はtriggerへ |
| ref | HTMLButtonElement（trigger）。focus()に利用可能 |
| className | 外側lf-multiへ。その他button標準Props（type/role/children/独自値/開閉ARIA等を除く）はtriggerへ転送 |

実input checkboxを含む開閉領域です。menu/listbox/optionやcomboboxのロールは付けていません。buttonのaria-expanded/aria-controls、role=groupの候補領域、各Checkboxのchecked・labelを使います。aria-haspopupはgroupという値を取れないため付けていません。

Enter/Spaceで開閉、ArrowDown/ArrowUpで最初/最後の有効Checkboxへ、Tab/Shift+TabはDOM順、Spaceで選択。選んでも閉じません。Escapeはtriggerへfocusを返します。入力欄の再クリックでも閉じます。外側クリックや外へTab移動では閉じ、移動先のfocusを奪いません。選択名は入力欄内にまとめ、長い場合は省略します。候補の行全体で選択・解除でき、全解除は候補内にあります。入力欄の下のタグ・個別解除×・ポップアップを閉じる×は表示しません。

最大1個は別候補を選ぶと置換。選択済みを外すと空配列になります。最大2個以上は上限時に未選択だけをdisabledにし、State更新側でも追加を拒否します。選択済みは解除可能です。value/defaultValueの重複は1つとして扱い、onChangeは常に一意です。

外部から上限超過値・候補にない値が来た場合は、黙って切り捨てたりonChangeを自動発火せず、エラーを表示し、候補内の「すべて解除」で修正できます。未取得中の候補欠落を不正値とは判断しません。取得状態が整ってから検証します。

フォーム検証は内部SelectionValidationの非表示inputへ投影します。type=hiddenのinputは制約検証対象外なので、フォーカス順/読み上げから除いたtext inputでrequired/setCustomValidityを支えます。値は内部のselectedという印だけで、nameは付けません。onInvalidで通常の非表示入力へのfocusを抑止し、最初の不正入力の場合にtriggerへ移します。公開される操作要素はbutton/Checkboxだけです。

送信用は別のhidden input群です。同じnameを複数回出し、FormData.getAll(name)で取得できます。未選択は項目なし、disabledも送信対象外です。JSON APIへ送るときは画面側で[]やnullへ変換します。フォームresetはUncontrolledを初期値へ戻し、Controlledは親のonResetでStateを戻します。reset自体ではonChangeを発火しません。

## CascadingSelect

```tsx
const [classification, setClassification] = useState<CascadingSelection>({
  parentValue: '', childValues: [],
})
<CascadingSelect options={categories} childOptions={subcategories}
  value={classification} onChange={setClassification} maxChildSelections={1}
  parentName="categoryId" childName="subcategoryId" />
```

- CascadingSelectionは `{parentValue: string; childValues: readonly string[]}`。
- optionsはMultiSelectOption[]。childOptionsは `{value:string; label:string; parentValue:string}[]`。
- value/defaultValue/onChangeは上記の一組の値。refはfieldset。
- maxChildSelectionsは省略時上限未設定。登録/編集のサブカテゴリは**明示して1を指定**してください。
- requiredは親の必須（既定true）、childRequiredは子の必須（既定false）。
- legend（既定「分類」）、parentLabel/childLabel（既定「カテゴリ」/「サブカテゴリ」）、parentName/childName、parentError/childError、disabled/loading/loadError、fieldset標準Props（children/onChange/value/defaultValueを除く）を受け取ります。

利用者の親変更イベントでは、新しい親の候補に含まれない子を除外し、一組の値で親へ通知します。候補0件・親未選択は子を無効化し理由を表示。保存済み子に不整合がある場合は、候補0件でも解除操作を残します。

取得・編集初期化による外部Propsの変更では値を自動クリアしません。初期値と候補が不整合ならエラーで通知します。取得中/失敗/再表示でも値を保持します。新規と編集で使う部品は同一で、親画面が初期値と取得状態を用意します。

## 画面仕様とAPI境界

確認資料ではカテゴリは1個必須、サブカテゴリは0〜1個。拾得物の色は0〜3、学生遺失物の色は0個以上（API schemaにもmaxItemsなし）。上限の記載がないことは、実API・DBで任意件数を処理できる実証ではありません。候補数・存在・重複・リクエストサイズ・実装検証が別途必要です。

共通UIの子は配列ですが、登録・編集APIのsubcategoryIdはnullableな単一値です。画面側で長さ<=1を検証してから0件ならnull、1件なら数値IDへ変換します。2個以上をそのまま登録するには要件・APIの複数ID契約・DBの中間表/移行等が必要で、今回変更していません。colorIdsは一意な数値配列へ変換。API-05/16/23/24/25を共通UI内から呼びません。

## Figmaと追加設計

最終調整の入力枠10463:4213/4225/3504、学生遺失物登録4800、拾得物登録4182、編集3444を参照。幅364×高さ66の代表枠、border1 #676767、r12、白背景、Noto Sans JP20を既存FormControls.cssから再利用。矢印は既存select-chevron.svg（同じFigmaノード由来）を固有寸法のまま再利用しています。幅は100%、高さは最小66として長い選択名は1行で省略します。右余白40は矢印との重なり回避の追加判断です。

Checkbox付きポップアップ・個数表示・全解除・上限制御はFigmaに明示されておらず、今回の要望による追加設計です。背景/枠/角丸/フォント/余白/テーマはUI-01を使用。Surface/Light GrayのPaint/Variable差は変更なし。Figma AUTO行高に対するWebの24pxは実装値です。

ポップアップは同じDOMツリーでposition:fixedとして上下の空きを計算し、幅・最大高さを画面内に収めます。テーマ変数と自然なTab順を継承し、スクロール/リサイズ/visualViewport/triggerサイズ変更に追従します。特殊なtransform/containを持つ親へ組み込む場合の表示は、業務画面適用時にも確認してください。

## 検証

既存npm testの45件は変更なし。追加ルール試験は `node --test tests/selectionState.test.mjs`（NodeのTypeScript直接読込対応が必要。検証環境Node26）、追加ブラウザ試験は `node tests/multiSelect.browser.mjs`。既存PlaywrightとChrome、起動済みViteを使います。PLAYWRIGHT_MODULE / CHROME_PATH / UI_PREVIEW_URL / UI_EVIDENCE_DIRで場所を指定でき、プロジェクトへ依存追加していません。API・外部通信は遮断します。
