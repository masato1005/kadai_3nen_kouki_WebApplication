import { useRef, useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { Checkbox } from '../../components/ui/Checkbox'
import { RadioGroup } from '../../components/ui/RadioGroup'
import { Switch } from '../../components/ui/Switch'
import { FormField } from '../../components/ui/FormField'
import './SelectionPreview.css'

const statusOptions = [
  { value: 'stored', label: '保管中' },
  { value: 'planned', label: '処分予定' },
]
const longLabel = '長い日本語の選択肢も、入力部品と重ならず折り返して表示します。'.repeat(4)

function ThemeSelections({ theme }: { theme: 'student' | 'admin' }) {
  const [checked, setChecked] = useState(false)
  const [status, setStatus] = useState('stored')
  const [enabled, setEnabled] = useState(false)
  const [showError, setShowError] = useState(false)
  const [changes, setChanges] = useState(0)
  const [submits, setSubmits] = useState(0)
  const [payload, setPayload] = useState('')
  const [focused, setFocused] = useState('')
  const checkboxRef = useRef<HTMLInputElement>(null)
  const switchRef = useRef<HTMLInputElement>(null)
  const radioRef = useRef<HTMLFieldSetElement>(null)
  const id = (name: string) => `${theme}-choice-${name}`
  const error = showError ? '選択内容を確認してください。入力値はエラーへ表示しません。' : undefined
  return <article className="selection-preview__theme ui-theme" data-ui-theme={theme} data-selection-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <h4>Checkbox · 複数選択</h4>
    <Checkbox id={id('checkbox')} ref={checkboxRef} label="通知方法を選ぶ（Controlled）" checked={checked}
      name="sample-notice" value="email" onFocus={() => setFocused('checkbox')}
      onChange={event => { setChecked(event.currentTarget.checked); setChanges(count => count + 1) }} />
    <p className="selection-preview__readout">checked：<output data-selection-output="checkbox">{String(checked)}</output></p>
    <Checkbox id={id('checkbox-default')} label="Uncontrolled・初期値は選択済み" defaultChecked />
    <Checkbox id={id('checkbox-disabled')} label="Disabled・未選択" disabled />
    <Checkbox id={id('checkbox-disabled-on')} label="Disabled・選択済み" disabled defaultChecked />
    <Checkbox id={id('checkbox-long')} label={longLabel} />
    <FormField id={id('checkbox-field')} label="FormFieldと組み合わせる確認項目" required hint="ラベルとバッジはFormFieldが担当します。入力にfield属性を展開します。" error={error}>
      {field => <Checkbox {...field} />}
    </FormField>
    <h4>RadioGroup · 単一選択</h4>
    <p id={id('external-help')} className="selection-preview__readout">説明IDを外から追加した例です。</p>
    <RadioGroup id={id('radio-controlled')} ref={radioRef} legend="保管方針（Controlled）"
      options={[...statusOptions, { value: 'unavailable', label: '選べない選択肢', disabled: true }]}
      value={status} onChange={event => { setStatus(event.currentTarget.value); setChanges(count => count + 1) }}
      onFocus={() => setFocused('radio')} hint="矢印キーで切替。Disabledの選択肢はスキップします。" error={error}
      aria-describedby={`${id('external-help')} ${id('external-help')}`} />
    <p className="selection-preview__readout">value：<output data-selection-output="radio">{status}</output></p>
    <RadioGroup id={id('radio-default')} legend="別グループ・Uncontrolled" options={statusOptions} defaultValue="planned" />
    <RadioGroup id={id('radio-disabled')} legend="グループ全体がDisabled" options={statusOptions} defaultValue="stored" disabled />
    <RadioGroup id={id('radio-long')} legend="長い選択肢" options={[{ value: 'long', label: longLabel }, { value: 'short', label: '短いラベル' }]} />
    <h4>Switch · ON / OFF</h4>
    <Switch id={id('switch')} ref={switchRef} label="公開設定（Controlled・固定データ）" checked={enabled}
      onFocus={() => setFocused('switch')} onChange={event => { setEnabled(event.currentTarget.checked); setChanges(count => count + 1) }} />
    <p className="selection-preview__readout">状態：<output data-selection-output="switch">{enabled ? 'ON' : 'OFF'}</output></p>
    <Switch id={id('switch-default')} label="Uncontrolled・初期状態ON" defaultChecked />
    <Switch id={id('switch-disabled')} label="Disabled・OFF" disabled />
    <Switch id={id('switch-disabled-on')} label="Disabled・ON" defaultChecked disabled />
    <Switch id={id('switch-long')} label={longLabel} />
    <FormField id={id('switch-field')} label="FormFieldと組み合わせる公開設定" hint="説明とエラーはFormFieldが担当します。" error={error}>
      {field => <Switch {...field} />}
    </FormField>
    <div className="selection-preview__actions">
      <AppButton id={id('toggle-error')} label="エラー表示を切替" variant="outline" size="compact" onClick={() => setShowError(value => !value)} />
      <AppButton id={id('ref-checkbox')} label="Checkbox refでfocus" size="compact" onClick={() => checkboxRef.current?.focus()} />
      <AppButton id={id('ref-radio')} label="Radio refでfocus" size="compact" onClick={() => radioRef.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus()} />
      <AppButton id={id('ref-switch')} label="Switch refでfocus" size="compact" onClick={() => switchRef.current?.focus()} />
    </div>
    <p className="selection-preview__readout">Controlled変更回数：<output data-selection-output="changes">{changes}</output> ／ ref focus：<output data-selection-output="focus">{focused}</output></p>
    <form className="selection-preview__form" data-selection-form onReset={() => setPayload('')}
      onSubmit={event => { event.preventDefault(); setSubmits(count => count + 1); setPayload(JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))) }}>
      <h4>HTML標準のrequired・submit・reset</h4>
      <Checkbox id={id('required-checkbox')} label="注意事項を確認しました" name="agreement" value="accepted" required />
      <RadioGroup id={id('required-radio')} name={`${theme}-status`} legend="ステータス" options={statusOptions} required />
      <Switch id={id('required-switch')} label="ONを必須にする操作確認用の例" name="publish" value="on" required />
      <p className="selection-preview__readout">実際にONを必須とするかは画面側の仕様です。業務更新やAPI送信は行いません。</p>
      <div className="selection-preview__actions"><AppButton id={id('submit')} label="必須チェックと送信を確認" type="submit" size="compact" /><AppButton id={id('reset')} label="未選択へ戻す" type="reset" variant="outline" size="compact" /></div>
      <p className="selection-preview__readout">有効submit：<output data-selection-output="submits">{submits}</output></p>
      <output className="selection-preview__readout" data-selection-output="payload">{payload}</output>
    </form>
  </article>
}

export function SelectionPreview() {
  return <section className="selection-preview ui-preview__section" aria-labelledby="selection-preview-heading">
    <h2 id="selection-preview-heading">UI-03-B · 共通選択UI</h2>
    <p className="ui-preview__note">固定データのみ。CheckboxはFigmaに明確な定義がなく補完した外観です。Radioの黒・Switchの緑／灰は両テーマ共通で、フォーカスはテーマ色です。</p>
    <div className="selection-preview__references">
      <figure><figcaption>10463:4164 · 903トグル・配置ON</figcaption><Switch defaultChecked aria-label="Figma公開設定ON" data-selection-node="10463:4164" /></figure>
      <figure><figcaption>10463:4262 · 903トグル・配置OFF</figcaption><Switch aria-label="Figma公開設定OFF" data-selection-node="10463:4262" /></figure>
      <figure><figcaption>10463:1900 · 907ステータス・択一選択</figcaption><div className="selection-preview__radio-reference" data-selection-node="10463:1900">
        <RadioGroup legend="ステータス" options={statusOptions} defaultValue="stored" />
      </div></figure>
    </div>
    <div className="selection-preview__themes"><ThemeSelections theme="student" /><ThemeSelections theme="admin" /></div>
  </section>
}
