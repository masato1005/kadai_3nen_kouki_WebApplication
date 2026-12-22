import { useRef, useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { MultiSelect } from '../../components/ui/MultiSelect'
import { CascadingSelect } from '../../components/ui/CascadingSelect'
import type { CascadingSelection } from '../../components/ui/CascadingSelect'
import './MultiSelectPreview.css'

// Display labels reuse API-05 examples, Figma, and the existing registration prototype.
// IDs are development fixtures, never the actual master data.
const categories = [{ value: '1', label: '電子機器' }, { value: '2', label: '充電器' }, { value: '3', label: '書籍' }]
const subcategories = [
  { value: '2', parentValue: '1', label: 'USBメモリ' },
  { value: '3', parentValue: '1', label: 'PC周辺機器' },
  { value: '4', parentValue: '2', label: 'Type-C' },
]
const colors = ['黒', '白', 'ネイビー', 'グレー', 'レッド', 'ブルー'].map((label, index) => ({ value: String(index + 1), label }))
const emptySelection = { parentValue: '', childValues: [] }

function ThemeMultiSelects({ theme }: { theme: 'student' | 'admin' }) {
  const id = (name: string) => `${theme}-multi-${name}`
  const [selected, setSelected] = useState<string[]>([])
  const [unlimited, setUnlimited] = useState<string[]>([])
  const [cascade, setCascade] = useState<CascadingSelection>(emptySelection)
  const [edit, setEdit] = useState<CascadingSelection>({ parentValue: '2', childValues: ['4'] })
  const [stage, setStage] = useState<'ready' | 'loading' | 'error'>('ready')
  const [changes, setChanges] = useState(0)
  const [submits, setSubmits] = useState(0)
  const [payload, setPayload] = useState('')
  const multiRef = useRef<HTMLButtonElement>(null)
  const cascadeRef = useRef<HTMLFieldSetElement>(null)
  return <article className="multi-preview__theme ui-theme" data-ui-theme={theme} data-multi-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <form data-multi-form className="multi-preview__form"
      onReset={() => { setSelected([]); setCascade(emptySelection); setPayload('') }}
      onSubmit={event => { event.preventDefault(); setSubmits(count => count + 1); setPayload(JSON.stringify([...new FormData(event.currentTarget).entries()])) }}>
      <MultiSelect id={id('colors')} ref={multiRef} label="拾得物の色（最大3個・任意）" name="colors" options={colors}
        value={selected} maxSelections={3} onChange={values => { setSelected(values); setChanges(count => count + 1) }} />
      <output className="multi-preview__readout" data-multi-output="colors">{JSON.stringify(selected)}</output>
      <output className="multi-preview__readout" data-multi-output="changes">{changes}</output>
      <MultiSelect id={id('uncontrolled')} label="色（Uncontrolled・初期値1個）" name="initialColors" options={colors} defaultValue={['1']} maxSelections={3} />
      <MultiSelect id={id('required')} label="色（requiredの操作確認・業務画面では任意）" name="requiredColors" options={colors} required maxSelections={3} />
      <CascadingSelect id={id('cascade')} ref={cascadeRef} legend="新規登録・分類の連動"
        options={stage === 'ready' ? categories : []} childOptions={stage === 'ready' ? subcategories : []}
        value={cascade} onChange={setCascade} maxChildSelections={1} parentName="category" childName="subcategory"
        loading={stage === 'loading'} loadError={stage === 'error' ? '選択肢を取得できませんでした。確認用の再表示ボタンで戻せます。' : undefined} />
      <output className="multi-preview__readout" data-multi-output="cascade">{JSON.stringify(cascade)}</output>
      <div className="multi-preview__actions">
        <AppButton id={id('loading')} label="候補の読込中を確認" size="compact" variant="outline" onClick={() => setStage('loading')} />
        <AppButton id={id('failure')} label="候補の取得失敗を確認" size="compact" variant="outline" onClick={() => setStage('error')} />
        <AppButton id={id('ready')} label="固定の候補を再表示" size="compact" onClick={() => setStage('ready')} />
        <AppButton id={id('ref')} label="MultiSelect refでfocus" size="compact" onClick={() => multiRef.current?.focus()} />
        <AppButton id={id('cascade-ref')} label="分類refでfocus" size="compact" onClick={() => cascadeRef.current?.querySelector('select')?.focus()} />
        <AppButton id={id('submit')} label="必須と送信値を確認" type="submit" size="compact" disabled={stage !== 'ready'} />
        <AppButton id={id('reset')} label="フォームをリセット" type="reset" size="compact" variant="outline" />
      </div>
      <p className="multi-preview__readout">有効submit：<output data-multi-output="submits">{submits}</output></p>
      <output className="multi-preview__readout" data-multi-output="payload">{payload}</output>
    </form>
    <h4>初期選択・上限・状態</h4>
    <MultiSelect id={id('one')} label="サブカテゴリ（最大1個・置き換え）" options={subcategories.filter(option => option.parentValue === '1')} defaultValue={['2']} maxSelections={1} />
    <MultiSelect id={id('two')} label="色（初期値2個）" options={colors} defaultValue={['1', '2']} maxSelections={3} />
    <MultiSelect id={id('three')} label="色（初期値3個・上限到達）" options={colors} defaultValue={['1', '2', '3']} maxSelections={3} />
    <MultiSelect id={id('unlimited')} label="遺失物の色（上限を指定しない）" options={colors} value={unlimited} onChange={setUnlimited}
      hint="確認できた学生の遺失物仕様は0個以上です。実APIの実行可能件数を検証済みという意味ではありません。" />
    <MultiSelect id={id('disabled')} label="色（Disabled）" options={colors} defaultValue={['1', '2']} disabled maxSelections={3} />
    <MultiSelect id={id('error')} label="色（Error）" options={colors} defaultValue={['1']} error="選択内容を確認してください。" />
    <MultiSelect id={id('long')} label="サブカテゴリ（長いラベルの確認）" options={[{ value: '2', label: 'USBメモリ（長い日本語ラベルの表示確認）'.repeat(6) }]} />
    <MultiSelect id={id('empty')} label="サブカテゴリ（選択肢0件）" options={[]} />
    <h4>編集・不整合の確認</h4>
    <CascadingSelect id={id('edit')} legend="編集・保存済み分類" options={categories} childOptions={subcategories}
      value={edit} onChange={setEdit} maxChildSelections={1} />
    <MultiSelect id={id('edit-colors')} label="編集・保存済みの色" options={colors} defaultValue={['1', '2']} maxSelections={3} />
    <AppButton id={id('load-edit')} label="別の編集初期値を表示" variant="outline" size="compact" onClick={() => setEdit({ parentValue: '1', childValues: ['2'] })} />
    <CascadingSelect id={id('cascade-default')} legend="分類（Uncontrolled・初期値あり）" options={categories} childOptions={subcategories}
      defaultValue={{ parentValue: '1', childValues: ['2'] }} maxChildSelections={1} />
    <form data-mismatch-form className="multi-preview__form">
      <CascadingSelect id={id('mismatch')} legend="編集初期値と親子候補の不整合" options={categories} childOptions={subcategories}
        defaultValue={{ parentValue: '1', childValues: ['4'] }} maxChildSelections={1} />
      <MultiSelect id={id('over-limit')} label="外部初期値が上限超過した場合" options={colors} defaultValue={['1', '2', '3', '4']} maxSelections={3}
        hint="不正な初期値を勝手に消さずエラーにし、選択解除で修正できる確認例です。" />
    </form>
    <CascadingSelect id={id('unknown-parent')} legend="候補にないカテゴリ初期値" options={categories} childOptions={subcategories}
      defaultValue={{ parentValue: 'unavailable', childValues: ['2'] }} maxChildSelections={1} />
    <button type="button" className="multi-preview__outside" data-multi-outside>プルダウン外へフォーカス移動</button>
  </article>
}

export function MultiSelectPreview() {
  return <section className="multi-preview ui-preview__section" aria-labelledby="multi-preview-heading">
    <h2 id="multi-preview-heading">UI-03-C · MultiSelectとカスケード選択</h2>
    <p className="ui-preview__note">API通信なし。表示名はAPI-05例・Figma・既存登録試作の確認データ、IDは開発用固定値です。実マスタではありません。開閉・Checkbox・上限の表示は追加設計です。選択は入力欄へまとめて表示し、候補の行全体で切り替えます。入力欄を再クリックすると閉じます。</p>
    <div className="multi-preview__reference" style={{ inlineSize: 364 }}>
      <MultiSelect id="multi-figma-reference" label="Figma入力枠との比較" options={colors} placeholder="未選択" />
    </div>
    <div className="multi-preview__themes"><ThemeMultiSelects theme="student" /><ThemeMultiSelects theme="admin" /></div>
  </section>
}
