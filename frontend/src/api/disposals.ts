/**
 * A-05 拾得物処分画面用の API クライアント。
 *   API-27 GET  /api/admin/disposal-candidates  処分予定の拾得物一覧
 *   API-28 POST /api/admin/disposals            選択した拾得物の一括処分確定（CSRF 必須）
 *   API-29 GET  /api/auth/csrf                  CSRF トークン取得
 *   API-05 GET  /api/items/options              号館・階の名称解決
 */

export type DisposalSort = 'itemNoDesc' | 'itemNoAsc'

/** API-27 の items の 1 件。 */
export interface DisposalCandidate {
  itemId: number
  itemNo: number
  academicYear: number
  category: string
  subcategory: string | null
  colors: string[]
  /** 拾得日 YYYY-MM-DD */
  foundDay: string
  buildingId: number
  floorId: number | null
  foundPlace: string | null
}

export interface DisposalCandidatesResponse {
  items: DisposalCandidate[]
}

export interface DisposalsRequest {
  itemIds: number[]
}

export interface DisposalsResponse {
  updatedCount: number
  updatedItemIds: number[]
}

/** 号館・階の ID → 表示名。 */
export interface LocationNames {
  buildings: Map<number, string>
  floors: Map<number, string>
}

interface CsrfResponse {
  token: string
  headerName: string
}

interface OptionsResponse {
  buildings: { id: number; name: string }[]
  floors: { id: number; name: string; buildingId: number }[]
}

// 他の API クライアントがベース URL の定数を持っている場合は、それに合わせて差し替える。
const API_BASE: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''

export class DisposalApiError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'DisposalApiError'
    this.status = status
    this.code = code
  }
}

const STATUS_MESSAGES: Record<number, string> = {
  401: 'ログインの有効期限が切れました。もう一度ログインしてください。',
  403: 'この操作を行う権限がありません。',
  404: '対象の拾得物が見つかりませんでした。',
  409: '拾得物の状態が変わっているため、処理できませんでした。',
}

async function toApiError(response: Response): Promise<DisposalApiError> {
  let code: string | undefined
  let message: string | undefined

  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>
      if (typeof record.code === 'string') code = record.code
      if (typeof record.message === 'string') message = record.message
    }
  } catch {
    // 本文が JSON でない場合は、ステータスごとの既定メッセージを使う
  }

  const fallback =
    response.status >= 500
      ? 'サーバーでエラーが発生しました。時間をおいて、もう一度お試しください。'
      : STATUS_MESSAGES[response.status] ?? '処理に失敗しました。'

  // 5xx は内部事情を含みうるため、サーバーのメッセージは使わない
  const shown = response.status >= 500 ? fallback : message || fallback
  return new DisposalApiError(shown, response.status, code)
}

async function request<T>(
  path: string,
  init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> } = {},
): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...init.headers },
    })
  } catch {
    throw new DisposalApiError('通信に失敗しました。ネットワークを確認して、もう一度お試しください。')
  }

  if (!response.ok) throw await toApiError(response)

  return (await response.json()) as T
}

/** API-27: 処分予定の拾得物を全件取得（ページングなし）。 */
export function getDisposalCandidates(sort: DisposalSort): Promise<DisposalCandidatesResponse> {
  return request<DisposalCandidatesResponse>(
    `/api/admin/disposal-candidates?sort=${encodeURIComponent(sort)}`,
  )
}

/** API-28: 選択した拾得物を処分済みにする。全件成功か全件失敗（409 など）。 */
export async function disposeItems(itemIds: number[]): Promise<DisposalsResponse> {
  // 更新系は、API-29 が返す headerName でトークンを送る
  const csrf = await request<CsrfResponse>('/api/auth/csrf')
  const body: DisposalsRequest = { itemIds }

  return request<DisposalsResponse>('/api/admin/disposals', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [csrf.headerName]: csrf.token,
    },
    body: JSON.stringify(body),
  })
}

/** API-05: 号館・階の名称マスタを取得し、ID から引ける形にする。 */
export async function getLocationNames(): Promise<LocationNames> {
  const options = await request<OptionsResponse>('/api/items/options')

  return {
    buildings: new Map(options.buildings.map(building => [building.id, building.name])),
    floors: new Map(options.floors.map(floor => [floor.id, floor.name])),
  }
}

/** 「2号館」「5階」「2503教室」を続けた表示にする。ID は表示に出さない。 */
export function formatFoundLocation(item: DisposalCandidate, names: LocationNames): string {
  return [
    names.buildings.get(item.buildingId),
    item.floorId != null ? names.floors.get(item.floorId) : undefined,
    item.foundPlace,
  ]
    .filter(Boolean)
    .join('')
}

/** 画面に出すエラー文。API 由来ならそのメッセージ、それ以外は既定の文。 */
export function errorMessageOf(reason: unknown, fallback: string): string {
  return reason instanceof DisposalApiError ? reason.message : fallback
}
