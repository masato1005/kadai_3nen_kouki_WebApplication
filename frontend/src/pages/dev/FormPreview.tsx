import { useRef, useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Textarea } from '../../components/ui/Textarea'
import { FormField } from '../../components/ui/FormField'
import { RequiredBadge } from '../../components/ui/RequiredBadge'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import './FormPreview.css'

const categories = [{ value: 'stationery', label: '文房具' }, { value: 'electronics', label: '電子機器' }]
const subcategories = {
  stationery: [{ value: 'pen', label: 'ペン' }, { value: 'notebook', label: 'ノート' }],
  electronics: [{ value: 'mouse', label: 'マウス' }, { value: 'charger', label: '充電器' }],
}
const longText = '長い日本語も入力欄の幅に合わせて表示します。'.repeat(8)
const multiline = `青い布製のケースです。\n表側に白い模様があります。\n${longText}`

function ThemeFields({ theme }: { theme: 'student' | 'admin' }) {
  const [text, setText] = useState('確認用の固定データ')
  const [notes, setNotes] = useState('改行を含む文章です。\nここから2行目です。')
  const [category, setCategory] = useState('')
  const [subcategory, setSubcategory] = useState('')
  const [showError, setShowError] = useState(false)
  const [blurCount, setBlurCount] = useState(0)
  const [submitCount, setSubmitCount] = useState(0)
  const [focused, setFocused] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const subOptions = category ? subcategories[category as keyof typeof subcategories] : []
  const fieldId = (name: string) => `${theme}-form-${name}`
  return <article className="form-preview__theme ui-theme" data-ui-theme={theme} data-form-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <h4>Input</h4>
    <FormField id={fieldId('controlled')} label="通常・Controlled" hint="onChangeとonBlurは呼出側が扱います。">
      {field => <Input {...field} ref={inputRef} value={text} name="sampleText" autoComplete="off" maxLength={200}
        onChange={event => setText(event.target.value)} onBlur={() => setBlurCount(value => value + 1)} onFocus={() => setFocused('input')} />}
    </FormField>
    <p className="form-preview__readout">入力文字数：<output data-readout="text-length">{text.length}</output> ／ blur：<output data-readout="blur">{blurCount}</output></p>
    <FormField id={fieldId('uncontrolled')} label="Uncontrolled・長い初期値">{field => <Input {...field} defaultValue={longText} />}</FormField>
    <FormField id={fieldId('focus')} label="Focusの見本">{field => <Input {...field} placeholder="Tab・クリックでも確認できます" data-form-focus />}</FormField>
    <FormField id={fieldId('disabled')} label="Disabled">{field => <Input {...field} defaultValue="変更できない固定データ" disabled />}</FormField>
    <FormField id={fieldId('error')} label="Error" error="入力内容を確認してください。値そのものはエラー文へ表示しません。">{field => <Input {...field} defaultValue="確認用" />}</FormField>
    <FormField id={fieldId('password')} label="password・ログイン用サイズ" appearance="login">{field => <Input {...field} appearance="login" type="password" autoComplete="off" placeholder="パスワードを入力" />}</FormField>
    <FormField id={fieldId('pin')} label="数字文字列の固定例" hint="検証は呼出側の責務です。Input内にPIN専用処理はありません。">
      {field => <Input {...field} type="password" inputMode="numeric" defaultValue="907428" maxLength={6} minLength={6} pattern="[0-9]{6}" autoComplete="off" />}
    </FormField>
    <FormField id={fieldId('number')} label="number・HTML標準の制約">{field => <Input {...field} type="number" min={0} max={10} step={1} defaultValue={2} />}</FormField>
    <h4>Select</h4>
    <FormField id={fieldId('select-empty')} label="未選択">{field => <Select {...field} options={categories} placeholder="未選択" />}</FormField>
    <FormField id={fieldId('select-selected')} label="選択済み・Uncontrolled">{field => <Select {...field} options={categories} defaultValue="stationery" />}</FormField>
    <FormField id={fieldId('select-disabled')} label="Disabled">{field => <Select {...field} options={categories} defaultValue="electronics" disabled />}</FormField>
    <FormField id={fieldId('select-error')} label="Error" error="カテゴリを選択してください。">{field => <Select {...field} options={categories} placeholder="未選択" />}</FormField>
    <FormField id={fieldId('category')} label="カテゴリ・Controlled">{field => <Select {...field} ref={selectRef} options={categories} placeholder="未選択" value={category}
      onFocus={() => setFocused('select')} onChange={event => { setCategory(event.target.value); setSubcategory('') }} />}</FormField>
    <FormField id={fieldId('subcategory')} label="サブカテゴリ" hint="カテゴリ変更時の子クリアは、このプレビューの呼出側で実行しています。">{field => <Select {...field} options={subOptions} placeholder="未選択" value={subcategory} disabled={!category} onChange={event => setSubcategory(event.target.value)} />}</FormField>
    <p className="form-preview__readout">選択値：<output data-readout="category">{category || '未選択'}</output> ／ <output data-readout="subcategory">{subcategory || '未選択'}</output></p>
    <h4>Textarea</h4>
    <FormField id={fieldId('textarea-empty')} label="通常">{field => <Textarea {...field} placeholder="特徴を入力してください" />}</FormField>
    <FormField id={fieldId('textarea-controlled')} label="入力済み・Controlled">{field => <Textarea {...field} ref={textareaRef} rows={3} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} onFocus={() => setFocused('textarea')} />}</FormField>
    <FormField id={fieldId('textarea-long')} label="長い日本語・改行・Uncontrolled">{field => <Textarea {...field} rows={5} defaultValue={multiline} />}</FormField>
    <FormField id={fieldId('textarea-disabled')} label="Disabled">{field => <Textarea {...field} rows={2} defaultValue="変更できない固定データ" disabled />}</FormField>
    <FormField id={fieldId('textarea-error')} label="Error" error={'特徴の入力内容を確認してください。\n' + longText}>{field => <Textarea {...field} placeholder="特徴を入力してください" />}</FormField>
    <h4>FormField・RequiredBadge・ErrorMessage</h4>
    <p id={fieldId('shared-help')} className="form-preview__readout">外部の補足説明です。</p>
    <FormField label="自動ID・説明・動的エラー" hint="この説明と外部の説明を入力に関連付けます。" describedBy={`${fieldId('shared-help')} ${fieldId('shared-help')}`}
      error={showError ? '入力内容を確認してください。入力値は表示しません。' : undefined} data-dynamic-field>
      {field => <Input {...field} defaultValue="固定データ" data-dynamic-input />}
    </FormField>
    <div className="form-preview__actions">
      <AppButton id={fieldId('toggle-error')} label="エラー表示を切替" variant="outline" size="compact" onClick={() => setShowError(value => !value)} />
      <AppButton id={fieldId('ref-input')} label="Input refでfocus" size="compact" onClick={() => inputRef.current?.focus()} />
      <AppButton id={fieldId('ref-select')} label="Select refでfocus" size="compact" onClick={() => selectRef.current?.focus()} />
      <AppButton id={fieldId('ref-textarea')} label="Textarea refでfocus" size="compact" onClick={() => textareaRef.current?.focus()} />
    </div>
    <p className="form-preview__readout">ref focus：<output data-readout="focus">{focused}</output></p>
    <FormField id={fieldId('badge-only')} label={<>バッジ単独（HTML requiredなし） <RequiredBadge /></>}>{field => <Input {...field} placeholder="バッジだけではrequiredになりません" />}</FormField>
    <ErrorMessage id={fieldId('empty-error')} message="" />
    <form className="form-preview__validation" data-validation-form onSubmit={event => { event.preventDefault(); setSubmitCount(value => value + 1) }}>
      <FormField id={fieldId('required-input')} label="必須のInput" required hint="requiredは渡された属性を入力へ展開したときに有効になります。">{field => <Input {...field} name="requiredText" maxLength={20} />}</FormField>
      <FormField id={fieldId('required-select')} label="必須のSelect" required>{field => <Select {...field} name="requiredCategory" options={categories} placeholder="未選択" />}</FormField>
      <FormField id={fieldId('required-textarea')} label="必須のTextarea" required>{field => <Textarea {...field} name="requiredNotes" maxLength={100} />}</FormField>
      <div className="form-preview__actions"><AppButton id={fieldId('submit')} label="HTMLの必須チェックを確認" type="submit" size="compact" /><AppButton id={fieldId('reset')} label="フォームをリセット" type="reset" size="compact" variant="outline" /></div>
      <p className="form-preview__readout">有効なsubmit：<output data-readout="submits">{submitCount}</output></p>
    </form>
  </article>
}

export function FormPreview() {
  return <section className="form-preview ui-preview__section" aria-labelledby="form-preview-heading">
    <h2 id="form-preview-heading">UI-03-A · 共通入力フォーム</h2>
    <p className="ui-preview__note">固定データのみ。業務画面は置換していません。表示切替・PIN検証・API通信は入力部品に含めません。</p>
    <h3>Figmaの代表寸法</h3>
    <div className="form-preview__references">
      <figure style={{ inlineSize: 400 }}><figcaption>10463:5447 · ログインInput</figcaption><Input appearance="login" placeholder="例：24fi999" aria-label="FigmaログインInput" data-form-node="10463:5447" /></figure>
      <figure style={{ inlineSize: 535 }}><figcaption>10463:4255 · 場所Input</figcaption><Input placeholder="場所" aria-label="Figma場所Input" data-form-node="10463:4255" /></figure>
      <figure style={{ inlineSize: 597 }}><figcaption>10483:15611 · 検索Input</figcaption><Input appearance="search" placeholder="拾得物ナンバーを入力" aria-label="Figma検索Input" data-form-node="10483:15611" /></figure>
      <figure style={{ inlineSize: 364 }}><figcaption>10463:4213 · Select</figcaption><Select options={categories} placeholder="未選択" aria-label="Figma Select" data-form-node="10463:4213" /></figure>
      <figure className="form-preview__reference-wide" style={{ inlineSize: 1024 }}><figcaption>10463:4875 · Textarea</figcaption><Textarea placeholder="特徴を入力してください" aria-label="Figma Textarea" data-form-node="10463:4875" /></figure>
      <figure><figcaption>10463:4211 · RequiredBadge</figcaption><RequiredBadge data-form-node="10463:4211" /></figure>
      <figure style={{ inlineSize: 364 }}><figcaption>10463:4208 · 業務用FormField</figcaption><FormField label="カテゴリ" required data-form-node="10463:4208">{field => <Select {...field} options={categories} placeholder="未選択" />}</FormField></figure>
      <figure style={{ inlineSize: 400 }}><figcaption>10463:5442 · ログイン用FormField</figcaption><FormField label="学籍番号" required appearance="login" data-form-node="10463:5442">{field => <Input {...field} appearance="login" placeholder="例：24fi999" />}</FormField></figure>
    </div>
    <div className="form-preview__themes"><ThemeFields theme="student" /><ThemeFields theme="admin" /></div>
  </section>
}
