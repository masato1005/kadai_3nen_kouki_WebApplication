# 共通選択UI（UI-03-B）

Checkbox / RadioGroup / Switchは業務状態・APIを持たず、HTML標準入力を外観とラベルで包む部品です。Bootstrapは継続利用し、依存追加はありません。既存画面への適用は後続作業です。

| export | Props |
| --- | --- |
| Checkbox | HTML inputのProps（固定するtype/roleとchildrenを除く）＋ `label?: ReactNode`。checked/defaultChecked/onChange/disabled/required/name/value/form/aria-*等と `ref<HTMLInputElement>` を維持 |
| Switch | Checkboxと同じProps。ネイティブcheckboxにrole=switchを付け、ON/OFFの意味を伝える。refは入力要素 |
| RadioGroup | children/onChange以外のfieldset Props ＋ `legend: ReactNode`、`options: readonly RadioOption[]`、`value?: string`、`defaultValue?: string`、`onChange?: ChangeEventHandler<HTMLInputElement>`、`required?`、`hint?: ReactNode`、`error?: string`。refはfieldset |
| RadioOption | `{value: string; label: ReactNode; disabled?: boolean; id?: string}`。値はグループ内で一意にする |

Checkbox/SwitchのclassNameはinput、RadioGroupのclassNameはfieldsetに付きます。配置用の幅などは呼出側の親要素で指定してください。選択部品には常にlabel、外部label、aria-labelまたはaria-labelledbyで名前を付けます。label内に別のリンクやボタンは入れないでください。

**状態とイベント**

```tsx
const [enabled, setEnabled] = useState(false)
<Switch label="公開設定" checked={enabled}
  onChange={event => setEnabled(event.currentTarget.checked)} />
<Checkbox label="確認済み" defaultChecked name="confirmed" value="yes" />
<RadioGroup legend="状態" name="status" options={statusOptions} value={status}
  onChange={event => setStatus(event.currentTarget.value)} />
```

Controlledではchecked/valueとonChangeを渡し、親のStateを即座に更新します。UncontrolledではdefaultChecked/defaultValueを初期値として渡し、以降はHTML入力が状態を持ちます。途中で方式を切り替えたり、checkedとdefaultCheckedを同時指定しないでください。Checkboxのvalueは送信する文字列であり、チェック状態はcheckedです。

RadioGroupは全inputへ同じnameを渡し、単一選択・矢印キー・requiredをブラウザに任せます。name省略時はuseId由来の一意名です。同じフォーム内で別グループへ同じnameを指定するとHTMLの仕様で連動するため、別名にしてください。disabledはfieldset全体またはoption個別に設定できます。`form`はfieldsetと全radioへ渡し、フォーム外配置にも対応します。

Checkbox/SwitchはSpaceで切替。RadioはTabでグループへ入り、矢印で選択・Spaceで選択します。ネイティブcheckboxにEnter切替は追加していません。Switchはネイティブcheckedからアクセシビリティ上の状態が提供されるため、独立したaria-checked Stateを二重管理しません。ON/OFFでlabelを変えず、状態表示は別のoutputへ表示します。

**UI-03-Aとの組合せ**

```tsx
<FormField id="agreement" label="利用条件の確認" required hint="内容を確認してください" error={error}>
  {field => <Checkbox {...field} />}
</FormField>
```

この場合はCheckbox側のlabelを省略し、二重ラベル・二重必須バッジを避けます。Switchも同様です。RadioGroupは複数の入力を含むためFormFieldの単一labelを流用せずfieldset/legendを使い、RequiredBadge/ErrorMessageと補足CSSを再利用します。aria-describedbyは外部の説明と補足・エラーIDを結合・重複排除して、fieldsetとradioへ渡します。error文言は呼出側が安全な文字列として渡し、認証情報を含めません。

**Figma対応**

- 903トグル：98×50、角丸50、白いノブ40×40。ON緑（約#00D20B）/OFF灰（約#A1A1A1）。実際の管理者配置 4164 ON / 4262 OFF のSVGを採用。配置の枠#676767はComponent Set標準の約#707070と異なるため、標準値へ統一していない。
- 907ステータス・編集用択一選択：選択32×32、未選択28×28を32px枠の中央に配置、黒い枠2px、文字Inter20/500、アイコンと文字gap8、行gap12。SVGの固有寸法を維持。外側186×126の枠・padding24/32は配置用で、RadioGroup本体へ強制しない。
- Checkboxの独立した定義、学生専用の色違い、Disabled/Focus/Error状態は今回の調査範囲では確認できない。Checkboxは20pxのネイティブ描画＋テーマaccent-color、ラベル20px、gap8を補完。
- Radioの黒とSwitchの緑/灰は学生・管理者とも維持。テーマは主にFocusへ適用。Focus3px/offset3、Disabled opacity .55、Errorのdangerリング、coarse pointerのラベル最小44px、forced-colors時のnative描画は実装上の補完判断。
- 既存tokens.css/themes.cssは変更なし。Surface/Light GrayのPaint/Variable差は保留のまま。FigmaのAUTO行高は数値確定せず、Webの24pxは実装上の行ボックス。

**試験と制限**

`/ui-preview`は既存のVite development限定ルートを維持。固定データのみです。
追加ブラウザ試験：`node tests/selectionControls.browser.mjs`。既存のPlaywrightとChrome、起動済みViteが必要です。`PLAYWRIGHT_MODULE`で既存モジュールの絶対パス、`CHROME_PATH`で実行ファイル、`UI_PREVIEW_URL`でURL（既定http://127.0.0.1:5187）、`UI_EVIDENCE_DIR`で保存先を指定できます。APIと外部通信は遮断します。既存npm testの45件と分離し、依存追加はしていません。

未選択Checkbox/RadioはFormDataに含まれず、disabled入力も送信対象外です。HTML requiredは業務検証や認可の代わりにはなりません。SwitchのAPI保存・楽観更新・失敗時の戻し・Checkboxのindeterminate・動的選択肢更新時の業務処理は今回実装していません。
