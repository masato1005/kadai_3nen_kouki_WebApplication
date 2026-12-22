import { createS02Mock } from './s02Mock.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

// Registered only by Vite's explicit s01-mock serve mode; no Spring Boot traffic.
const imagePath = '/src/pages/dev/assets/figma-mouse.png'
const placeholderPath = '/src/components/items/assets/reference-placeholder.png'
function photoUrl(imageId: number) {
  // One missing fixture exercises API-10 and the image error fallback.
  return imageId === 130 ? '/s01-mock-missing.png' : imageId !== 101 && imageId % 3 === 2 ? placeholderPath : imagePath
}
const categories = [{ id: 1, name: '電子機器' }, { id: 2, name: '文房具' }, { id: 3, name: '傘' }]
const subcategories = [
  { id: 10, categoryId: 1, name: 'マウス' }, { id: 11, categoryId: 1, name: 'USBメモリ' },
  { id: 20, categoryId: 2, name: 'ペン' }, { id: 21, categoryId: 2, name: 'ノート' },
  { id: 30, categoryId: 3, name: '折り畳み傘' },
]
const colors = [{ id: 1, name: '黒' }, { id: 2, name: '白' }, { id: 3, name: '青' }]
const lossReportOptions = {
  categories: [...categories, { id: 4, name: '教材・学習用品・学校で使うその他の道具' }],
  subcategories: [...subcategories, { id: 40, categoryId: 4, name: '長い名称の分類項目' }],
  colors: [...colors, { id: 4, name: '赤' }, { id: 5, name: '黄色' },
    { id: 6, name: '紫' }, { id: 7, name: 'オレンジ' }, { id: 8, name: 'シルバー' }],
  buildings: [{ id: 1, name: '2号館' }, { id: 2, name: '3号館' }],
  floors: [{ id: 1, buildingId: 1, name: '3階' }, { id: 2, buildingId: 2, name: '1階' }],
}
const mockItems = Array.from({ length: 47 }, (_, index) => {
  const categoryId = index % 3 + 1
  const children = subcategories.filter(value => value.categoryId === categoryId)
  const subcategoryId = children[index % children.length].id
  const colorIds = [index % 3 + 1]
  const itemId = 1501 + index, itemNo = index === 46 ? 101 : 101 + index, thumbnailImageId = 101 + index
  return { itemId, itemNo, academicYear: index === 46 ? 2025 : 2026, categoryId, subcategoryId, colorIds, isPublic: true, status: '保管中',
    category: categories.find(value => value.id === categoryId)!.name,
    subcategory: children.find(value => value.id === subcategoryId)!.name,
    colors: colorIds.map(id => colors.find(value => value.id === id)!.name),
    thumbnailImageId, thumbnailUrl: photoUrl(thumbnailImageId) }
})
// Server-side fixture metadata only; never extend API-08's public response with these fields.
const allMockItems = [...mockItems, ...['保管中', '処分予定', '返却済み', '処分済み'].map((status, index) => ({
  ...mockItems[0], itemId: 9001 + index, itemNo: 9001 + index,
  isPublic: index !== 0, status, category: '非公開分類fixture', thumbnailUrl: '/private-fixture-never-request.png',
}))]
const publicHeld = (item: typeof mockItems[number]) => item.isPublic && item.status === '保管中'
function send(res: ServerResponse, status: number, body?: unknown) {
  res.statusCode = status
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-S01-Mock', 'development-only')
  if (body === undefined) return res.end()
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}
function error(res: ServerResponse, status: number, code: string, message: string) {
  send(res, status, { code, message })
}
async function readJson(req: IncomingMessage): Promise<unknown> {
  let body = ''
  for await (const chunk of req) {
    body += String(chunk)
    if (body.length > 4096) throw new Error('mock request too large')
  }
  return JSON.parse(body)
}

export function s01MockPlugin({ adminPreview = false, lossReports = false } = {}): Plugin {
  const s02 = lossReports ? createS02Mock(lossReportOptions) : null
  const defaultBookmarks = new Set(lossReports ? [9001] : [])
  const scenarioBookmarks = new Map<string, Set<number>>()
  let authenticated = !adminPreview
  return { name: 's01-development-api-mock', apply: 'serve', configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (!url.pathname.startsWith('/api/')) return next()
      void (async () => {
        const pathname = url.pathname, method = req.method ?? 'GET'
        const fixture = lossReports && new URL(req.headers.referer ?? 'http://localhost').searchParams.get('scenario')
        if (fixture && !scenarioBookmarks.has(fixture)) scenarioBookmarks.set(fixture, new Set([9001]))
        const bookmarked = fixture ? scenarioBookmarks.get(fixture)! : defaultBookmarks
        if (pathname === '/api/auth/csrf' && method === 'GET') return send(res, 200, { token: 's01-local-mock', headerName: 'X-CSRF-TOKEN' })
        if (adminPreview && pathname === '/api/auth/admin/login' && method === 'POST') {
          const body = await readJson(req)
          if (req.headers['x-csrf-token'] !== 's01-local-mock') return error(res, 403, 'FORBIDDEN', 'CSRFトークンが無効です')
          if (!body || typeof body !== 'object' || !('pin' in body) || body.pin !== '000000') return error(res, 401, 'UNAUTHENTICATED', '開発モック用PINは000000です')
          authenticated = true
          return send(res, 200, { role: 'ADMIN' })
        }
        if (lossReports && pathname === '/api/auth/students/login' && method === 'POST') {
          if (req.headers['x-csrf-token'] !== 's01-local-mock') return error(res, 403, 'FORBIDDEN', 'CSRFトークンが無効です')
          const body = await readJson(req)
          if (!body || typeof body !== 'object' || !('studentId' in body) || body.studentId !== 'demo01' ||
            !('password' in body) || body.password !== 'demo') return error(res, 401, 'UNAUTHENTICATED', 'モックのログイン情報が正しくありません')
          res.setHeader('Set-Cookie', 's02-preview=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax')
          return send(res, 200, { studentId: 'demo01', name: 'プレビュー学生', role: 'STUDENT' })
        }
        const endPreview = () => res.setHeader('Set-Cookie', 's02-preview=logged-out; Path=/; HttpOnly; SameSite=Lax')
        if (!authenticated || (lossReports && /(?:^|;\s*)s02-preview=logged-out(?:;|$)/.test(req.headers.cookie ?? ''))) return error(res, 401, 'UNAUTHENTICATED', 'ログインが必要です')
        if (adminPreview && pathname === '/api/admin/me' && method === 'GET') return send(res, 200, { role: 'ADMIN' })
        if (adminPreview && (pathname === '/api/students/me' || pathname.startsWith('/api/bookmarks')))
          return error(res, 403, 'FORBIDDEN', '管理者プレビューでは学生本人の操作はできません')
        if (pathname === '/api/students/me' && method === 'GET') return send(res, 200, { studentId: 'demo01', name: 'プレビュー学生' })
        if (s02 && await s02(url, req, res, { send, error, readJson, expire: endPreview })) return
        if (pathname === '/api/items/options' && method === 'GET') return send(res, 200, { categories, subcategories, colors, buildings: [], floors: [] })
        if (lossReports && pathname === '/api/bookmarks' && method === 'GET') {
          const page = Number(url.searchParams.get('page') ?? 0), size = 20
          const category = url.searchParams.get('categoryId'), subcategories = url.searchParams.getAll('subcategoryIds').map(Number)
          const colors = url.searchParams.getAll('colorIds').map(Number)
          const filtered = !!(category || subcategories.length || colors.length)
          const items = [...bookmarked].reverse().flatMap(itemId => {
            const item = allMockItems.find(row => row.itemId === itemId)
            if (!item || (filtered && (!publicHeld(item) || (category && item.categoryId !== Number(category)) ||
              (subcategories.length && !subcategories.includes(item.subcategoryId)) ||
              (colors.length && !colors.some(id => item.colorIds.includes(id)))))) return []
            const identity = { itemId, itemNo: item.itemNo, academicYear: item.academicYear }
            return [{ ...identity, available: publicHeld(item), displayState: publicHeld(item) ? 'PUBLIC_HELD' : item.status === '保管中' ? 'PRIVATE_HELD' : 'NOT_HELD',
              category: publicHeld(item) ? item.category : null, subcategory: publicHeld(item) ? item.subcategory : null,
              colors: publicHeld(item) ? item.colors : null, thumbnailImageId: publicHeld(item) ? item.thumbnailImageId : null,
              thumbnailUrl: publicHeld(item) ? item.thumbnailUrl : null }]
          })
          return send(res, 200, { items: items.slice(page * size, (page + 1) * size), page, size,
            totalElements: items.length, totalPages: Math.ceil(items.length / size) })
        }
        if (pathname === '/api/found-items' && method === 'GET') {
          await new Promise(resolve => setTimeout(resolve, 280))
          if (url.searchParams.get('itemNo') === '9998') return error(res, 500, 'INTERNAL_SERVER_ERROR', 'モック通信エラー')
          const no = url.searchParams.get('itemNo'), category = url.searchParams.get('categoryId')
          const subIds = url.searchParams.getAll('subcategoryIds').map(Number)
          const colorIds = url.searchParams.getAll('colorIds').map(Number)
          if (!no && !category && (subIds.length || colorIds.length)) return error(res, 400, 'INVALID_REQUEST', 'カテゴリを選択してください')
          const filtered = allMockItems.filter(publicHeld).filter(item => no ? item.itemNo === Number(no)
            : (!category || item.categoryId === Number(category))
              && (!subIds.length || subIds.includes(item.subcategoryId))
              && (!colorIds.length || colorIds.some(id => item.colorIds.includes(id))))
          const page = Math.max(0, Number(url.searchParams.get('page') ?? 0) || 0)
          return send(res, 200, { items: filtered.slice(page * 20, page * 20 + 20).map(item => ({
            itemId: item.itemId, itemNo: item.itemNo, academicYear: item.academicYear,
            category: item.category, subcategory: item.subcategory, colors: item.colors,
            thumbnailImageId: item.thumbnailImageId, thumbnailUrl: item.thumbnailUrl,
            isBookmarked: adminPreview ? null : bookmarked.has(item.itemId),
          })), page, size: 20, totalElements: filtered.length, totalPages: Math.ceil(filtered.length / 20) })
        }
        const detailId = pathname.match(/^\/api\/found-items\/(\d+)$/)
        if (detailId && method === 'GET') {
          const item = allMockItems.filter(publicHeld).find(value => value.itemId === Number(detailId[1]))
          if (!item) return error(res, 404, 'NOT_FOUND', '見つかりません')
          const imageIds = item.itemId === 1501 ? [item.thumbnailImageId, 999] : [item.thumbnailImageId]
          return send(res, 200, { itemId: item.itemId, itemNo: item.itemNo, academicYear: item.academicYear,
            category: item.category, subcategory: item.subcategory, colors: item.colors,
            imageIds, images: imageIds.map(imageId => ({ imageId, url: imageId === 999 ? placeholderPath : photoUrl(imageId) })),
            isBookmarked: adminPreview ? null : bookmarked.has(item.itemId) })
        }
        const imageId = pathname.match(/^\/api\/images\/(\d+)$/)
        if (imageId && method === 'GET') return Number(imageId[1]) === 130
          ? error(res, 500, 'INTERNAL_SERVER_ERROR', '画像URLを再発行できません')
          : send(res, 200, { imageId: Number(imageId[1]), url: photoUrl(Number(imageId[1])) })
        if (['POST', 'DELETE'].includes(method) && req.headers['x-csrf-token'] !== 's01-local-mock')
          return error(res, 403, 'FORBIDDEN', 'CSRFトークンが無効です')
        if (pathname === '/api/bookmarks' && method === 'POST') {
          const body = await readJson(req)
          const itemId = body && typeof body === 'object' && 'itemId' in body ? Number(body.itemId) : NaN
          if (!mockItems.some(item => item.itemId === itemId))
            return error(res, lossReports ? 404 : 400, lossReports ? 'NOT_FOUND' : 'INVALID_REQUEST', '対象がありません')
          if (lossReports && bookmarked.has(itemId)) return error(res, 409, 'CONFLICT', '登録済みです')
          bookmarked.add(itemId)
          return send(res, 201, { itemId })
        }
        const bookmarkId = pathname.match(/^\/api\/bookmarks\/(\d+)$/)
        if (bookmarkId && method === 'DELETE') {
          if (!bookmarked.delete(Number(bookmarkId[1])) && lossReports) return error(res, 404, 'NOT_FOUND', '対象がありません')
          return send(res, 204)
        }
        if (pathname === '/api/auth/logout' && method === 'POST') {
          if (lossReports) endPreview(); else authenticated = false
          return send(res, 204)
        }
        return error(res, 404, 'NOT_FOUND', 'S-01モック対象外のAPIです')
      })().catch(() => error(res, 400, 'INVALID_REQUEST', 'モックリクエストを処理できません'))
    })
  } }
}