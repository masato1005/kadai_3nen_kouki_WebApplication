import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'

export function LossReportDemoPage({ edit = false, demo = false }: { edit?: boolean; demo?: boolean }) {
  const { reportId } = useParams()
  const [params] = useSearchParams()
  const page = params.get('page')
  const scenario = demo ? params.get('scenario') : null
  const query = new URLSearchParams()
  if (edit && reportId) query.set('reportId', reportId)
  if (page) query.set('page', page)
  if (scenario) query.set('scenario', scenario)
  return <div className="s01-page s02-page ui-theme" data-ui-theme="student"><PageContainer className="s02-content">
    <PageTitle>{edit ? '遺失物編集' : '遺失物登録'}{demo && '（デモ）'}</PageTitle>
    {edit && <p>選択した遺失物のID {reportId}</p>}
    <p>{demo ? '画面遷移の確認用です。' : 'この画面は準備中です。'}</p>
    <Link className="app-button app-button--outline app-button--regular" to={'/student/lost-items?' + query}>S-02に戻る</Link>
  </PageContainer></div>
}
