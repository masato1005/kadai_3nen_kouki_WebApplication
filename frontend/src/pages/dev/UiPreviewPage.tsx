import { FigmaPreview } from './FigmaPreview'
import { ItemDetailPreview } from './ItemDetailPreview'
import { AdminPreview } from './AdminPreview'
import { ItemPreview } from './ItemPreview'
import { LayoutPreview } from './LayoutPreview'
import { FeedbackPreview } from './FeedbackPreview'
import { MultiSelectPreview } from './MultiSelectPreview'
import { SelectionPreview } from './SelectionPreview'
import { FormPreview } from './FormPreview'
import { useEffect, useRef, useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { buttonExamples } from './buttonExamples'
import './UiPreviewPage.css'

function TokenValue({ token }: { token: string }) {
  const ref = useRef<HTMLElement>(null)
  const [value, setValue] = useState('')
  useEffect(() => {
    if (ref.current) setValue(getComputedStyle(ref.current).getPropertyValue(token).trim())
  }, [token])
  return <code ref={ref} className="ui-preview__token"><span>{token}</span><strong>{value}</strong></code>
}

const colors = [
  ['文字 / Primary', '--lf-color-text-primary'],
  ['文字 / Secondary', '--lf-color-text-secondary'],
  ['文字 / Tertiary', '--lf-color-text-tertiary'],
  ['文字 / Muted', '--lf-color-text-muted'],
  ['文字 / Placeholder', '--lf-color-text-placeholder'],
  ['文字 / Inverse', '--lf-color-text-inverse'],
  ['背景 / White', '--lf-color-background'],
  ['Surface / Dark', '--lf-color-surface-dark'],
  ['Danger', '--lf-color-danger'],
  ['枠線 / 業務入力', '--lf-color-border-control'],
  ['枠線 / ログイン入力', '--lf-color-border-login'],
  ['枠線 / 検索エリア', '--lf-color-border-search'],
  ['管理者カード枠 / Figma', '--lf-color-border-admin-card-figma'],
  ['管理者カード枠 / 現行React', '--lf-color-border-admin-card-current'],
] as const
const fontSizes = [12, 14, 16, 20, 24, 28, 32, 36] as const
const spaces = [4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96] as const
const radii = ['login-control', 'image-action', 'login-panel', 'control', 'badge', 'switch'] as const

function ColorSample({ label, token }: { label: string; token: string }) {
  return <li className="ui-preview__color">
    <span className="ui-preview__swatch" style={{ backgroundColor: `var(${token})` }} aria-hidden="true" />
    <div><span className="ui-preview__label">{label}</span><TokenValue token={token} /></div>
  </li>
}


function ButtonPlayground() {
  const [theme, setTheme] = useState<'student' | 'admin'>('student')
  const [clicks, setClicks] = useState(0)
  const [submits, setSubmits] = useState(0)
  const [starts, setStarts] = useState(0)
  const [loading, setLoading] = useState(false)
  return <section className="ui-preview__section ui-theme" data-ui-theme={theme} data-playground aria-labelledby="interaction-heading">
    <h2 id="interaction-heading">操作確認 · 固定データ</h2>
    <p className="ui-preview__note">「処理を開始」はLoadingで停止します。「状態を戻す」で再操作できます。API・タイマーは使用しません。</p>
    <div className="ui-preview__buttons">
      <AppButton id="demo-theme" label={`テーマ切替（現在：${theme}）`} size="compact" variant="outline" onClick={() => setTheme(value => value === 'student' ? 'admin' : 'student')} />
      <AppButton id="demo-click" label="クリック・Enter・Space" size="compact" onClick={() => setClicks(value => value + 1)} />
      <AppButton id="demo-disabled" label="操作できないButton" size="compact" disabled onClick={() => setClicks(value => value + 100)} />
      <AppButton id="demo-loading" label="処理を開始" size="compact" loading={loading} onClick={() => { setStarts(value => value + 1); setLoading(true) }} />
      <AppButton id="demo-reset" label="状態を戻す" variant="outline" size="compact" onClick={() => setLoading(false)} />
    </div>
    <form className="ui-preview__buttons" onSubmit={event => { event.preventDefault(); setSubmits(value => value + 1) }}>
      <AppButton id="demo-default-type" label="既定type=button" size="compact" onClick={() => setClicks(value => value + 1)} />
      <AppButton id="demo-submit" label="type=submit" type="submit" size="compact" />
      <AppButton id="demo-disabled-submit" label="Disabled submit" type="submit" size="compact" disabled />
      <AppButton id="demo-loading-submit" label="Loading submit" type="submit" size="compact" loading={loading} />
    </form>
    <p role="status" className="ui-preview__counts">クリック：<output id="demo-clicks">{clicks}</output> ／ submit：<output id="demo-submits">{submits}</output> ／ 処理開始：<output id="demo-starts">{starts}</output></p>
  </section>
}

export default function UiPreviewPage() {
  const figmaView = new URLSearchParams(window.location.search).get('figma')
  if (figmaView === 'details') return <ItemDetailPreview />
  if (figmaView === 'student' || figmaView === 'admin' || figmaView === 'controls') return <FigmaPreview mode={figmaView} />

  return <main className="ui-preview">
    <div className="ui-preview__content">
      <header className="ui-preview__header">
        <p className="ui-preview__eyebrow">UI-01 / UI-02 · DEVELOPMENT ONLY</p>
        <p><a href="/dev/a01">A-01 拾得物登録プレビュー</a></p><h1>共通UIプレビュー</h1>
        <p>「最終調整」の確認済みトークンと、既存Buttonを比較する開発用ページです。</p>
        <p className="ui-preview__note">固定データのみ使用します。API通信・認証操作はありません。Buttonの色・サイズ・操作状態を確認できます。</p>
        <p><a href="?figma=student">学生の拾得物一覧（ページング・スマホ表示）</a> · <a href="?figma=admin">管理者の拾得物一覧（表示件数切替）</a> · <a href="?figma=details">詳細モーダル9状態</a></p>
        <p className="ui-preview__note">以下は部品の状態を比較するカタログです。少数の見本とページネーション単体の例は、検索結果のページデータとは別です。</p>
      </header>

      <section aria-labelledby="theme-heading">
        <h2 id="theme-heading">学生・管理者テーマ</h2>
        <div className="ui-preview__themes">
          {(['student', 'admin'] as const).map(theme => {
            const label = theme === 'student' ? '学生' : '管理者'
            return <article key={theme} className="ui-theme ui-preview__theme" data-ui-theme={theme} aria-label={`${label}テーマ`}>
              <h3>{label}</h3>
              <ul className="ui-preview__colors">
                <ColorSample label="Main" token="--ui-color-primary" />
                <ColorSample label="Dark" token="--ui-color-primary-dark" />
                <ColorSample label="Light" token="--ui-color-primary-soft" />
              </ul>
              <p className="ui-preview__label">AppButton · テーマ継承とサイズ</p>
              <div className="ui-preview__buttons">
                <AppButton label="登録する" data-theme-primary={theme} />
                <AppButton label="ブックマークに登録" variant="primary" size="compact" />
                <AppButton label={`${label}としてログイン`} size="login" />
                <AppButton label="通常" size="compact" />
                <AppButton label="Hover見本" size="compact" data-preview-state="hover" />
                <AppButton label="Focus見本" size="compact" data-preview-state="focus" />
                <AppButton label="Disabled" size="compact" disabled />
                <AppButton label="Loading" size="compact" loading />
                <AppButton label="長い日本語のラベルでも画面幅に合わせて折り返し、内容を省略せずに確認できます" size="compact" />
              </div>
            </article>
          })}
        </div>
        <p className="ui-preview__note">primaryは親テーマを継承します。studentPrimary／adminPrimaryは既存互換の固定色です。Hover／Focusの見本は同じCSS変数による固定表示で、実際のマウス・Tab操作でも確認できます。</p>
      </section>

      <section className="ui-preview__section" aria-labelledby="figma-buttons-heading">
        <h2 id="figma-buttons-heading">914-ボタン · 21 Variants</h2>
        <p className="ui-preview__note">黒と濃灰、白いOutline、配置例の青・橙を区別します。文字列でvariantを自動判定しません。</p>
        <div className="ui-preview__figma-grid">
          {buttonExamples.map(({ id, name, ...button }) => <article key={id} className="ui-preview__button-example">
            <p className="ui-preview__label">{name} · {id}</p>
            <AppButton {...button} data-figma-node={id} />
          </article>)}
        </div>
        <h3>配置インスタンスの上書き</h3>
        <div className="ui-preview__figma-grid">
          <article className="ui-preview__button-example ui-theme" data-ui-theme="student"><p>学生登録 · 10483:16422</p><AppButton label="登録する" data-instance="student" /></article>
          <article className="ui-preview__button-example ui-theme" data-ui-theme="admin"><p>管理者登録 · 10483:16505</p><AppButton label="登録する" data-instance="admin" /></article>
        </div>
        <p className="ui-preview__note">dangerは既存APIの赤色を互換用として保持しています。Figma 914に赤いButtonはなく、処分はdark、画像削除はadminPrimaryの見本に対応します。</p>
        <div className="ui-preview__buttons"><AppButton label="旧danger（Figma対応なし）" variant="danger" size="compact" /><AppButton label="旧light = outline" variant="light" size="md" /><AppButton label="固定の学生色" variant="studentPrimary" size="compact" /><AppButton label="固定の管理者色" variant="adminPrimary" size="compact" /></div>
        <div className="ui-preview__buttons ui-theme" data-ui-theme="student">
          <AppButton label="theme=adminで上書き" theme="admin" size="compact" data-explicit-theme="admin" />
          <AppButton label="studentPrimaryの固定色を維持" variant="studentPrimary" theme="admin" size="compact" data-legacy-theme-priority />
          <AppButton label="regular（lgの別名）" variant="outline" size="regular" data-regular-alias />
          <AppButton label="fullWidth：親幅に合わせて表示" fullWidth size="compact" data-full-width />
        </div>
      </section>
      <ButtonPlayground />
      <FormPreview />
      <SelectionPreview />
      <MultiSelectPreview />
      <FeedbackPreview />
      <LayoutPreview />
      <ItemPreview />
      <AdminPreview />

      <section className="ui-preview__section" aria-labelledby="colors-heading">
        <h2 id="colors-heading">共通カラー・枠線</h2>
        <ul className="ui-preview__colors ui-preview__colors--grid">
          {colors.map(([label, token]) => <ColorSample key={token} label={label} token={token} />)}
        </ul>
        <div className="ui-preview__unresolved">
          <h3>Surface / Light Gray：値の統一は保留</h3>
          <p>同名のPaint Styleは薄灰色、Variableは白です。取得元を区別して保持しています。</p>
          <ul className="ui-preview__colors ui-preview__colors--grid">
            <ColorSample label="Paint Style / #F0F0F0" token="--lf-color-surface-light-gray-paint" />
            <ColorSample label="Variable / #FFFFFF" token="--lf-color-surface-light-gray-variable" />
          </ul>
        </div>
      </section>

      <section className="ui-preview__section" aria-labelledby="typography-heading">
        <h2 id="typography-heading">フォント・文字サイズ</h2>
        <p className="ui-preview__note">FigmaはNoto Sans JPとInterが混在しています。フォントは追加配信せず、端末のフォントとfallbackを使用します。line-height=AUTOの数値化は未確定です。</p>
        <TokenValue token="--lf-font-family-jp" />
        <TokenValue token="--lf-font-family-latin" />
        <div className="ui-preview__type-samples">
          {fontSizes.map(size => <div key={size} className="ui-preview__type-row">
            <TokenValue token={`--lf-font-size-${size}`} />
            <span style={{ fontSize: `var(--lf-font-size-${size})` }}>落とし物管理 Aa 0123</span>
          </div>)}
        </div>
        <p className="ui-preview__note">weight：Regular 400 / Medium 500 / Semi Bold 600 / Bold 700 / Black 900。600はButtonのInter例外です。字間0。プレビュー本文の行高1.5は既存React由来です。</p>
      </section>

      <section className="ui-preview__section" aria-labelledby="geometry-heading">
        <h2 id="geometry-heading">余白・角丸・影</h2>
        <div className="ui-preview__spaces">
          {spaces.map(space => <div key={space}><TokenValue token={`--lf-space-${space}`} /><span className="ui-preview__space-bar" style={{ width: `var(--lf-space-${space})` }} /></div>)}
        </div>
        <div className="ui-preview__radii">
          {radii.map(radius => <div key={radius} className="ui-preview__radius" style={{ borderRadius: `var(--lf-radius-${radius})` }}><TokenValue token={`--lf-radius-${radius}`} /></div>)}
        </div>
        <div className="ui-preview__shadow"><span className="ui-preview__label">Headerの影</span><TokenValue token="--lf-shadow-header" /></div>
      </section>
      <footer className="ui-preview__footer">参照：Figma「最終調整」 / 9-コンポーネント・0-ログイン。Hover・Focus・Disabled・Loading・タブレットの調整は実装上の追加判断です。Figmaの正式な状態値とは区別しています。</footer>
    </div>
  </main>
}
