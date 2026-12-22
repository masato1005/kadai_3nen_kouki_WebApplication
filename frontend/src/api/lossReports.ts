import { AuthApiError, getCsrfToken, request } from './studentAuth'
import { photoUrl } from './studentItems'

import type { Candidate, ClosureReason, CreateLossReport, ReportCard, ReportDetail, ReportPage, ReportStatus } from './lossReportTypes'

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && Number(value) >= min
const nullableId = (value: unknown): value is number | null => value === null || integer(value, 1)
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === 'string')
const nullable = (value: unknown): value is string | null => value === null || typeof value === 'string'
const reportStatus = (value: unknown): value is ReportStatus => value === '捜索中' || value === '捜索終了'
const invalid = () => new AuthApiError('response')
const reportPath = (id: number) => {
  if (!integer(id, 1)) throw invalid()
  return '/api/loss-reports/' + id
}

export async function createLossReport(input: CreateLossReport, signal: AbortSignal): Promise<number> {
  const csrf = await getCsrfToken()
  const value = await request('/api/loss-reports', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(input),
  }, 201)
  if (!record(value) || typeof value.reportId !== 'number' || !integer(value.reportId, 1) || value.status !== '捜索中') throw invalid()
  return value.reportId
}

export async function getLossReports(status: ReportStatus, page: number, signal: AbortSignal): Promise<ReportPage> {
  const query = new URLSearchParams({ status, page: String(page) })
  const value = await request('/api/loss-reports?' + query, { signal })
  if (!record(value) || !Array.isArray(value.items) || value.page !== page || value.size !== 12 ||
    !integer(value.totalElements) || !integer(value.totalPages)) throw invalid()
  const items = value.items.map((item): ReportCard => {
    if (!record(item) || !integer(item.reportId, 1) || typeof item.category !== 'string' ||
      !nullable(item.subcategory) || !strings(item.colors) || !nullable(item.buildingName) || !nullable(item.floorName) ||
      item.status !== status || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
      !integer(item.similarCount)) throw invalid()
    return { reportId: item.reportId, category: item.category, subcategory: item.subcategory, colors: item.colors,
      buildingName: item.buildingName, floorName: item.floorName, createdAt: item.createdAt, status, similarCount: item.similarCount }
  })
  return { items, page, size: 12, totalElements: value.totalElements, totalPages: value.totalPages }
}

export async function getLossReport(id: number, signal: AbortSignal): Promise<ReportDetail> {
  return parseReportDetail(await request(reportPath(id), { signal }), id)
}

function parseReportDetail(value: unknown, id: number): ReportDetail {
  if (!record(value) || value.reportId !== id || !reportStatus(value.status) ||
    !nullable(value.lostDay) || !nullable(value.lostPlace) || !nullable(value.memo)) throw invalid()
  return { reportId: id, lostDay: value.lostDay, lostPlace: value.lostPlace, memo: value.memo, status: value.status }
}

export async function getEditableLossReport(id: number, signal: AbortSignal): Promise<ReportDetail & CreateLossReport> {
  const value = await request(reportPath(id), { signal })
  const detail = parseReportDetail(value, id)
  if (!record(value) || !integer(value.categoryId, 1) ||
    !nullableId(value.subcategoryId) || !nullableId(value.buildingId) || !nullableId(value.floorId) ||
    !Array.isArray(value.colorIds) || !value.colorIds.every(field => integer(field, 1))) throw invalid()
  return { ...detail, categoryId: value.categoryId, subcategoryId: value.subcategoryId,
    buildingId: value.buildingId, floorId: value.floorId, colorIds: value.colorIds }
}

export async function replaceLossReport(id: number, input: CreateLossReport, signal: AbortSignal) {
  const csrf = await getCsrfToken()
  await request(reportPath(id), {
    method: 'PUT', signal,
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(input),
  }, 204)
}

export async function getSimilarItems(id: number, signal: AbortSignal): Promise<Candidate[]> {
  const value = await request(reportPath(id) + '/similar-items', { signal })
  if (!record(value) || !Array.isArray(value.items)) throw invalid()
  return value.items.map((item): Candidate => {
    if (!record(item) || !integer(item.itemId, 1) || !integer(item.itemNo, 1) || !integer(item.academicYear, 1)) throw invalid()
    const identity = { itemId: item.itemId, itemNo: item.itemNo, academicYear: item.academicYear }
    if (item.displayState === 'PRIVATE_HELD' || item.displayState === 'NOT_HELD') {
      // Restriction is enforced at the DTO boundary, even if a response carries extra fields.
      return { ...identity, displayState: item.displayState, available: false }
    }
    if (item.displayState !== 'PUBLIC_HELD' || item.available !== true ||
      typeof item.category !== 'string' || !nullable(item.subcategory) || !strings(item.colors) ||
      !integer(item.thumbnailImageId, 1) || !photoUrl(item.thumbnailUrl)) throw invalid()
    return { ...identity, displayState: 'PUBLIC_HELD', available: true, category: item.category,
      subcategory: item.subcategory, colors: item.colors, thumbnailImageId: item.thumbnailImageId, thumbnailUrl: item.thumbnailUrl }
  })
}

export async function getClosureReasons(signal: AbortSignal): Promise<ClosureReason[]> {
  const value = await request('/api/closure-reasons', { signal })
  if (!record(value) || !Array.isArray(value.closureReasons)) throw invalid()
  return value.closureReasons.map(reason => {
    if (!record(reason) || !integer(reason.id, 1) || typeof reason.name !== 'string') throw invalid()
    return { id: reason.id, name: reason.name }
  })
}

export async function closeLossReport(id: number, closureReasonId: number) {
  const csrf = await getCsrfToken()
  await request(reportPath(id) + '/close', { method: 'PATCH',
    headers: { [csrf.headerName]: csrf.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ closureReasonId }),
  }, 204)
}

export async function removeCandidate(reportId: number, itemId: number) {
  if (!integer(itemId, 1)) throw invalid()
  const csrf = await getCsrfToken()
  await request(reportPath(reportId) + '/similar-items/' + itemId, {
    method: 'DELETE', headers: { [csrf.headerName]: csrf.token },
  }, 204)
}


export type ReopenConflict = 'not-found' | 'conflict'

export async function reopenLossReport(reportId: number): Promise<'reopened' | ReopenConflict> {
  const csrf = await getCsrfToken()
  try {
    await request(reportPath(reportId) + '/reopen', {
      method: 'PATCH', headers: { [csrf.headerName]: csrf.token },
    }, 204)
    return 'reopened'
  } catch (failure) {
    if (failure instanceof AuthApiError && failure.status === 404) return 'not-found'
    if (failure instanceof AuthApiError && failure.status === 409) return 'conflict'
    throw failure
  }
}
