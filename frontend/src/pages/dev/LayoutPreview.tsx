import { useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { Navigation } from '../../components/layout/Navigation'
import { studentMenuItems, adminMenuItems } from '../../components/layout/headerMenus'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { Pagination } from '../../components/ui/Pagination'
import { Select } from '../../components/ui/Select'
import './LayoutPreview.css'

function ThemeLayout({ theme }: { theme: 'student' | 'admin' }) {
  const [selectedId, setSelectedId] = useState(theme === 'student' ? 'items' : 'register')
  const [logouts, setLogouts] = useState(0)
  const [logoutDisabled, setLogoutDisabled] = useState(false)
  const [logoutLoading, setLogoutLoading] = useState(false)
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(15)
  const [changes, setChanges] = useState(0)
  const [disabled, setDisabled] = useState(false)
  const menus = theme === 'student' ? studentMenuItems : adminMenuItems
  // Same design labels, but local state callbacks only. These are explicitly preview fixtures.
  const items = menus.map(({ id, label }) => ({ id, label, onSelect: () => setSelectedId(id) }))
  const Header = theme === 'student' ? StudentHeader : AdminHeader
  return <article className="layout-preview__theme ui-theme" data-ui-theme={theme} data-layout-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <p className="ui-preview__note">ヘッダー見本の全メニューは選択表示だけを切り替えます。実際のルーティングやログアウト処理は行いません。</p>
    <Header items={items} selectedId={selectedId} homeTo={null} userLabel={theme === 'student' ? '24f000' : '管理者'}
      logoutDisabled={logoutDisabled} logoutLoading={logoutLoading} onLogout={() => setLogouts(value => value + 1)} />
    <div className="layout-preview__actions">
      <AppButton id={`${theme}-layout-logout-disabled`} label="Logout Disabled切替" size="compact" variant="outline" onClick={() => setLogoutDisabled(value => !value)} />
      <AppButton id={`${theme}-layout-logout-loading`} label="Logout Loading切替" size="compact" variant="outline" onClick={() => setLogoutLoading(value => !value)} />
    </div>
    <p>選択：<output data-layout-output="selected">{selectedId}</output> ／ ログアウト操作：<output data-layout-output="logouts">{logouts}</output></p>
    <details><summary>既定メニューの遷移先（閲覧用・リンク無効）</summary>
      <ul>{menus.map(item => <li key={item.id}>{item.label}：{item.to ?? '未接続（既定では利用不可）'}</li>)}</ul>
    </details>
    <PageContainer as="div" className="layout-preview__container">
      <PageTitle level={4}>登録内容の確認・長い日本語のページタイトルも画面幅に合わせて折り返します</PageTitle>
      <p>PageContainerは1920pxを上限に、Figmaの左右80pxを基準にします。タブレットの余白は補完判断です。見出し階層と見た目を分け、プレビュー内ではh4を選んでいます。</p>
    </PageContainer>
    <h4>Pagination · ページ数を変更する例</h4>
    <label htmlFor={`${theme}-layout-total`}>総ページ数（固定データ）</label>
    <Select id={`${theme}-layout-total`} options={[0, 1, 3, 15, 100].map(total => ({ value: String(total), label: `${total}ページ` }))}
      value={String(totalPages)} onChange={event => {
        const total = Number(event.currentTarget.value)
        setTotalPages(total)
        setPage(current => Math.min(current, Math.max(0, total - 1)))
      }} />
    <Pagination id={`${theme}-layout-pages`} page={page} totalPages={totalPages} disabled={disabled}
      onPageChange={next => { setPage(next); setChanges(value => value + 1) }} />
    <p>表示：<output data-layout-output="page">{totalPages ? page + 1 : 0}</output> / {totalPages} ／ API用の0始まり値：<output data-layout-output="index">{page}</output> ／ 変更回数：<output data-layout-output="changes">{changes}</output></p>
    <AppButton id={`${theme}-layout-pagination-disabled`} label="Pagination Disabled切替" size="compact" variant="outline" onClick={() => setDisabled(value => !value)} />
    <h4>0件</h4><Pagination id={`${theme}-layout-empty`} page={0} totalPages={0} onPageChange={() => {}} />
    <h4>1ページ</h4><Pagination id={`${theme}-layout-single`} page={0} totalPages={1} onPageChange={() => {}} />
    <h4>最終ページ・Disabled表示</h4><Pagination id={`${theme}-layout-last`} page={14} totalPages={15} disabled onPageChange={() => {}} />
    <h4>Navigation単体 · 実在する開発ルート</h4>
    <Navigation aria-label={`${theme}単体メニュー`} items={[
      { id: 'preview', label: '共通UIプレビュー', to: '/ui-preview' },
      { id: 'disabled', label: '未接続項目', disabled: true },
    ]} />
  </article>
}

export function LayoutPreview() {
  return <section className="ui-preview__section layout-preview" aria-labelledby="layout-heading">
    <h2 id="layout-heading">UI-05 · ヘッダー・Navigation・レイアウト・Pagination</h2>
    <p className="ui-preview__note">Figma参照：911（10479:13742）、912（10479:14544）、915（10483:17096 / 17232）、見出し（10463:4203）。既定の学生メニューは登録済みの /student/items のみ接続し、他は無効表示です。業務画面への組込みは後続作業です。</p>
    <p><a href="/ui-preview?figma=student">学生：画面全体でFigmaと比較</a> · <a href="/ui-preview?figma=admin">管理者：画面全体でFigmaと比較</a></p>
    <div className="layout-preview__themes"><ThemeLayout theme="student" /><ThemeLayout theme="admin" /></div>
  </section>
}
