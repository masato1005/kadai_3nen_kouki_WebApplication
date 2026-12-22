export type Student = { studentId: string; name: string; role: 'STUDENT' }
export type LoginInput = { studentId: string; password: string }
type Csrf = { token: string; headerName: string }
type FailureKind = 'http' | 'network' | 'timeout' | 'response' | 'configuration'

export class AuthApiError extends Error {
  readonly kind: FailureKind
  readonly status?: number
  readonly publicMessage?: string
  constructor(kind: FailureKind, status?: number, publicMessage?: string) {
    super('Authentication request failed')
    this.name = 'AuthApiError'
    this.kind = kind
    this.status = status
    this.publicMessage = publicMessage
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

function apiUrl(path: string): URL {
  let url: URL
  try { url = new URL(`${API_BASE}${path}`, window.location.origin) }
  catch { throw new AuthApiError('configuration') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  // LANでの開発確認もブラウザと同じ/apiを使う。本番や別オリジンのHTTPは許可しない。
  const sameOriginDevelopment = import.meta.env?.DEV === true && API_BASE === ''
    && url.origin === window.location.origin && url.pathname.startsWith('/api/')
  if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && (local || sameOriginDevelopment)))) {
    throw new AuthApiError('configuration')
  }
  return url
}

export async function request(path: string, init: RequestInit = {}, expectedStatus = 200,
  readPublicError?: (body: unknown, status: number) => string | undefined): Promise<unknown> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  init.signal?.addEventListener('abort', abort, { once: true })
  if (init.signal?.aborted) abort()
  const timeout = window.setTimeout(() => controller.abort(), 15_000)
  try {
    const response = await fetch(apiUrl(path), {
      ...init, headers: { Accept: 'application/json', ...init.headers },
      credentials: 'include', cache: 'no-store', redirect: 'error', signal: controller.signal,
    })
    if (!response.ok) {
      let publicMessage: string | undefined
      if (readPublicError && response.headers.get('Content-Type')?.includes('application/json')) {
        try { publicMessage = readPublicError(await response.json(), response.status) }
        catch (error) { if (controller.signal.aborted) throw error }
      }
      throw new AuthApiError('http', response.status, publicMessage)
    }
    if (response.status !== expectedStatus) throw new AuthApiError('response')
    if (expectedStatus === 204) return undefined
    if (!response.headers.get('Content-Type')?.includes('application/json')) throw new AuthApiError('response')
    // JSONのBodyを読み終えるまで、通信中断用のタイムアウトを有効に保つ。
    try { return await response.json() } catch (error) {
      if (controller.signal.aborted) throw error
      throw new AuthApiError('response')
    }
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    throw new AuthApiError(controller.signal.aborted ? 'timeout' : 'network')
  } finally { window.clearTimeout(timeout); init.signal?.removeEventListener('abort', abort) }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function studentInfo(value: unknown): value is { studentId: string; name: string } {
  return record(value) && typeof value.studentId === 'string' && value.studentId.length >= 1
    && value.studentId.length <= 10 && typeof value.name === 'string' && value.name.length <= 20
}

// API-29：トークンはメモリ上だけで扱い、サーバーが返した実際のヘッダー名を使用する。
export async function getCsrfToken(): Promise<Csrf> {
  const value = await request('/api/auth/csrf')
  if (!record(value) || typeof value.token !== 'string' || !value.token
    || typeof value.headerName !== 'string' || !value.headerName) throw new AuthApiError('response')
  try { new Headers({ [value.headerName]: value.token }) } catch { throw new AuthApiError('response') }
  return { token: value.token, headerName: value.headerName }
}

// API-01：Cookieはブラウザが管理し、JavaScriptでは読み取り・永続保存しない。
export async function studentLogin(input: LoginInput): Promise<Student> {
  const csrf = await getCsrfToken()
  const value = await request('/api/auth/students/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(input),
  })
  if (!record(value) || value.role !== 'STUDENT' || !studentInfo(value)) throw new AuthApiError('response')
  return { studentId: value.studentId, name: value.name, role: 'STUDENT' }
}

// API-04：サーバーで確認したセッション情報から、再読み込み後の画面の認証状態を復元する。
export async function getStudentMe(): Promise<Student> {
  const value = await request('/api/students/me')
  if (!studentInfo(value)) throw new AuthApiError('response')
  return { studentId: value.studentId, name: value.name, role: 'STUDENT' }
}

// API-03：Bodyなしで送信し、ログアウトが403で失敗した場合はセッション状態を維持する。
export async function studentLogout(): Promise<void> {
  const csrf = await getCsrfToken()
  await request('/api/auth/logout', { method: 'POST', headers: { [csrf.headerName]: csrf.token } }, 204)
}

// サーバーの生のエラー、SQL、アカウントの存在を示す詳細は画面に表示しない。
export function authErrorMessage(error: unknown, login = false): string {
  if (!(error instanceof AuthApiError)) return '処理を完了できませんでした。時間をおいて再度お試しください。'
  if (error.kind === 'timeout') return '通信がタイムアウトしました。接続状況を確認して、再度お試しください。'
  if (error.kind === 'network') return 'サーバーに接続できません。接続状況を確認して、再度お試しください。'
  if (error.kind === 'configuration') return 'API接続先の設定を確認できません。担当者にお問い合わせください。'
  if (error.kind === 'response') return 'サーバーからの応答を確認できません。担当者にお問い合わせください。'
  if (error.status === 401) return login ? '学籍番号またはパスワードが正しくありません。' : 'ログインの有効期限が切れました。もう一度ログインしてください。'
  if (error.status === 403) return '操作を許可できませんでした。ログイン状態を再確認してからお試しください。'
  if (error.status === 400) return '入力内容を確認してください。'
  if (error.status && error.status >= 500) return 'サーバーでエラーが発生しました。時間をおいて再度お試しください。'
  return '処理を完了できませんでした。時間をおいて再度お試しください。'
}
