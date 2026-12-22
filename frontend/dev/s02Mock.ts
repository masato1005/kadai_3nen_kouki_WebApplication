import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Candidate, ClosureReason, CreateLossReport, ReportCard } from '../src/api/lossReportTypes.ts'

import type { ItemOptions } from '../src/api/itemOptionTypes.ts'

const reasons: ClosureReason[] = [
  { id: 1, name: '学生厚生で自分のものであると確認できた' },
  { id: 2, name: '別の場所・自力で見つかった' },
  { id: 3, name: '探すのを諦めた・買い直した' },
  { id: 4, name: '間違えて登録した' },
  { id: 5, name: 'その他' },
]
const candidates: Candidate[] = [
  { itemId: 1501, itemNo: 101, academicYear: 2026, category: '電子機器', subcategory: 'マウス',
    colors: ['黒'], displayState: 'PUBLIC_HELD', available: true, thumbnailImageId: 101, thumbnailUrl: '/s01-mock-missing.png' },
  { itemId: 9001, itemNo: 9001, academicYear: 2026, displayState: 'PRIVATE_HELD', available: false },
  { itemId: 9002, itemNo: 9002, academicYear: 2025, displayState: 'NOT_HELD', available: false },
]
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const reopenNotFound = 'reopen-not-found'
export function createS02Mock(options: ItemOptions) {
  const failedOnce = new Set<string>()
  const failOnce = (key: string) => {
    if (failedOnce.has(key)) return false
    failedOnce.add(key)
    return true
  }
  const reports = new Map<string, (ReportCard & { candidates: Candidate[]; reason: number | null; detail?: CreateLossReport })[]>()
  function data(scenario: string, fixture: string) {
    if (!reports.has(scenario)) {
      const seedClosed = fixture === reopenNotFound
      const count = seedClosed ? 2 : fixture === 'empty' ? 0 : fixture === 'single' ? 1 : 15
      reports.set(scenario, Array.from({ length: count }, (_, index) => ({
        reportId: index + 1,
        category: ['電子機器', '傘', '文房具', '教材・学習用品・学校で使うその他の道具'][index % 4],
        subcategory: ['マウス', '折りたたみ傘', 'ノート', '長い名称の分類項目'][index % 4],
        colors: index === 0 && fixture.startsWith('edit-') ? ['黒', '白', '青', '赤'] : index === 3 ? ['黒', '白', '青', '紫', 'オレンジ', 'シルバー'] : [index === 1 ? '青' : '黒'],
        buildingName: index === 1 ? null : '2号館', floorName: index === 1 ? null : '3階',
        createdAt: new Date(Date.UTC(2026, 10, 20 - index, 0)).toISOString(),
        status: seedClosed ? '捜索終了' : '捜索中', similarCount: 0, reason: seedClosed ? reasons[0].id : null,
        candidates: index === 0 ? [...candidates] : index === 2 ? [candidates[0]] : [],
      })))
    }
    return reports.get(scenario)!
  }

  return async (url: URL, req: IncomingMessage, res: ServerResponse, io: {
    send: (res: ServerResponse, status: number, body?: unknown) => void
    error: (res: ServerResponse, status: number, code: string, message: string) => void
    readJson: (req: IncomingMessage) => Promise<unknown>
    expire: () => void
  }) => {
    const path = url.pathname, method = req.method ?? 'GET'
    if (!path.startsWith('/api/loss-reports') && path !== '/api/closure-reasons' && path !== '/api/items/options') return false
    const referrer = new URL(req.headers.referer ?? 'http://localhost')
    const fixture = referrer.searchParams.get('scenario') ?? 'default'
    const scenario = fixture.split(':', 1)[0]
    const { send, error } = io
    const fail = () => error(res, 500, 'INTERNAL_SERVER_ERROR', 'モック処理に失敗しました')
    const items = data(fixture, scenario)
    const optionsError = ['register-options-error', 'edit-options-error'].includes(scenario)
    const slowOptions = path === '/api/items/options' && optionsError
    const isUpdate = method === 'PUT' && /^\/api\/loss-reports\/\d+$/.test(path)
    const slowUpdate = isUpdate && scenario === 'edit-error'
    const slowRegistration = path === '/api/loss-reports' && method === 'POST' && scenario === 'register-error'
    await wait(scenario === 'slow' ? 1800 : slowOptions || slowRegistration || slowUpdate ? 1000 : 280)
    if (path === '/api/items/options' && method === 'GET') {
      if (res.destroyed) return true
      if (optionsError && failOnce(fixture)) fail()
      else send(res, 200, options)
    } else if (isUpdate || (path === '/api/loss-reports' && method === 'POST')) {
      if (req.headers['x-csrf-token'] !== 's01-local-mock') {
        error(res, 403, 'FORBIDDEN', 'CSRFトークンが無効です')
        return true
      }
      const existing = isUpdate ? items.find(row => row.reportId === Number(path.split('/').at(-1))) : undefined
      if (isUpdate && !existing) { error(res, 404, 'NOT_FOUND', '遺失物が見つかりません'); return true }
      if (existing && existing.status !== '捜索中') { error(res, 409, 'INVALID_STATE', '捜索を終了しています'); return true }
      if (scenario === (isUpdate ? 'edit-error' : 'register-error') && failOnce(fixture)) { fail(); return true }
      const body = await io.readJson(req)
      const input = body && typeof body === 'object' ? Object.fromEntries(Object.entries(body)) : {}
      const { categoryId, subcategoryId, buildingId, floorId, lostDay, lostPlace, memo, colorIds = [] } = input
      const category = options.categories.find(row => row.id === categoryId)
      const subcategory = options.subcategories.find(row => row.id === subcategoryId && row.categoryId === categoryId)
      const building = options.buildings.find(row => row.id === buildingId)
      const floor = options.floors.find(row => row.id === floorId && row.buildingId === buildingId)
      const colors = Array.isArray(colorIds) ? options.colors.filter(row => colorIds.includes(row.id)) : []
      const missingUpdateField = isUpdate &&
        ['categoryId', 'subcategoryId', 'colorIds', 'lostDay', 'buildingId', 'floorId', 'lostPlace', 'memo'].some(key => !(key in input))
      if (missingUpdateField || !category || (subcategoryId != null && !subcategory) || (buildingId != null && !building) ||
        (floorId != null && !floor) || !Array.isArray(colorIds) || colors.length !== colorIds.length ||
        (lostDay != null && (typeof lostDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(lostDay))) ||
        (lostPlace != null && (typeof lostPlace !== 'string' || [...lostPlace].length > 50)) ||
        (memo != null && typeof memo !== 'string') || 'studentId' in input) {
        error(res, 400, 'INVALID_REQUEST', '登録内容が正しくありません')
        return true
      }
      const detail: CreateLossReport = {
        categoryId: category.id, subcategoryId: subcategory?.id ?? null,
        buildingId: building?.id ?? null, floorId: floor?.id ?? null, colorIds: colors.map(row => row.id),
        lostDay: lostDay ?? null, lostPlace: lostPlace ?? null, memo: memo ?? null,
      }
      const fields = { category: category.name, subcategory: subcategory?.name ?? null,
        colors: colors.map(row => row.name), buildingName: building?.name ?? null, floorName: floor?.name ?? null, detail }
      if (existing) {
        Object.assign(existing, fields)
        send(res, 204)
      } else {
        const reportId = Math.max(0, ...items.map(row => row.reportId)) + 1
        const status = '捜索中'
        items.unshift({ ...fields, reportId, status, createdAt: new Date().toISOString(),
          similarCount: 0, candidates: [], reason: null })
        send(res, 201, { reportId, status })
      }
    } else if (path === '/api/closure-reasons' && method === 'GET') {
      if (scenario === 'reasons-error') fail()
      else send(res, 200, { closureReasons: reasons })
    } else if (path === '/api/loss-reports' && method === 'GET') {
      if (scenario === 'auth') {
        io.expire()
        error(res, 401, 'UNAUTHENTICATED', 'ログインが必要です')
      } else if (scenario === 'list-error') fail()
      else {
        const page = Number(url.searchParams.get('page') ?? 0), size = 12
        const status = url.searchParams.get('status')
        const rows = items.filter(item => !status || item.status === status)
        send(res, 200, {
          items: rows.slice(page * size, (page + 1) * size).map(({ candidates, reason: _reason, detail: _detail, ...row }) =>
            ({ ...row, similarCount: candidates.length })),
          page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size),
        })
      }
    } else {
      const route = /^\/api\/loss-reports\/(\d+)(?:\/(close|reopen|similar-items)(?:\/(\d+))?)?$/.exec(path)
      const reportId = Number(route?.[1])
      if (scenario === reopenNotFound && method === 'PATCH' && route?.[2] === 'reopen' &&
        !route[3] && reportId === 1 && req.headers['x-csrf-token'] === 's01-local-mock') {
        // Simulate the report disappearing between opening the dialog and confirming.
        const index = items.findIndex(item => item.reportId === reportId)
        if (index !== -1) items.splice(index, 1)
      }
      const item = items.find(item => item.reportId === reportId)
      if (!item) error(res, 404, 'NOT_FOUND', '遺失物が見つかりません')
      else if (method === 'GET' && !route?.[2]) {
        // A deliberately slower first detail makes out-of-order selection easy to exercise.
        if (item.reportId === 1) await wait(350)
        if (scenario === 'detail-error') fail()
        else {
          const categoryId = options.categories.find(row => row.name === item.category)?.id ?? options.categories[0].id
          const subcategoryId = options.subcategories.find(row => row.categoryId === categoryId &&
            (row.name === item.subcategory || (item.subcategory === '折りたたみ傘' && row.name === '折り畳み傘')))?.id ?? null
          const seededDetail = {
            categoryId, subcategoryId, colorIds: options.colors.filter(row => item.colors.includes(row.name)).map(row => row.id),
            lostDay: '2026-11-18', buildingId: options.buildings.find(row => row.name === item.buildingName)?.id ?? null,
            floorId: item.floorName ? 1 : null, lostPlace: item.buildingName ? '2801教室' : null, memo: '確認用メモ ' + item.reportId,
          }
          send(res, 200, { reportId: item.reportId, ...(item.detail ?? seededDetail), status: item.status, closureReasonId: item.reason })
        }
      } else if (method === 'GET' && route?.[2] === 'similar-items') {
        if (scenario === 'candidate-error') fail()
        else send(res, 200, { items: item.candidates.map(candidate => candidate.displayState === 'PUBLIC_HELD' ? candidate
          : { ...candidate, category: null, subcategory: null, colors: null, thumbnailImageId: null, thumbnailUrl: null }) })
      } else if (!['PATCH', 'DELETE'].includes(method) || req.headers['x-csrf-token'] !== 's01-local-mock') {
        error(res, 403, 'FORBIDDEN', 'CSRFトークンが無効です')
      } else if (method === 'DELETE' && route?.[2] === 'similar-items' && route[3]) {
        const itemId = Number(route[3])
        if (scenario === 'exclude-error') fail()
        else if (!item.candidates.some(candidate => candidate.itemId === itemId)) error(res, 404, 'NOT_FOUND', '候補が見つかりません')
        else { item.candidates = item.candidates.filter(candidate => candidate.itemId !== itemId); send(res, 204) }
      } else if (method === 'PATCH' && route?.[2] === 'reopen') {
        if (scenario === 'reopen-error') fail()
        else if (item.status !== '捜索終了') error(res, 409, 'INVALID_STATE', '捜索中の遺失物です')
        else { item.status = '捜索中'; item.reason = null; send(res, 204) }
      } else if (method === 'PATCH' && route?.[2] === 'close') {
        const body = await io.readJson(req)
        const reason = reasons.find(reason => body && typeof body === 'object' && 'closureReasonId' in body && body.closureReasonId === reason.id)
        if (scenario === 'close-error') fail()
        else if (!reason) error(res, 400, 'INVALID_REQUEST', '終了理由を選択してください')
        else if (item.status !== '捜索中') error(res, 409, 'INVALID_STATE', 'すでに終了しています')
        else { item.status = '捜索終了'; item.reason = reason.id; send(res, 204) }
      } else error(res, 404, 'NOT_FOUND', 'モック対象外のAPIです')
    }
    return true
  }
}