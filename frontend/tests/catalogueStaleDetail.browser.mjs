import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5197'
const evidence = process.env.UI_EVIDENCE_DIR
if (!evidence) throw Error('UI_EVIDENCE_DIR required')
await fs.mkdir(evidence, { recursive: true })
const photo = await fs.readFile('src/pages/dev/assets/figma-mouse.png')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = []
async function fixture(audience) {
 const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: 'block' })
 await context.addInitScript(() => localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.now(), locked: false, pendingLogout: false })))
 const state = { count: 22, status: 200, calls: [], list: [], imageCalls: 0, revision: 0, gate: null, hold: false, release: null, identityStatus: 200 }
 const item = id => ({ itemId: id, itemNo: id, academicYear: 2026, category: '電子機器', subcategory: 'マウス', colors: ['黒', '白'], isBookmarked: audience === 'student' ? false : null })
 await context.route('**/api/**', async route => {
  const u = new URL(route.request().url()), p = u.pathname
  if (!p.startsWith('/api/')) return route.continue()
  const send = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) }).catch(() => {})
  if (p === '/api/admin/me') return send({ role: 'ADMIN' }, state.identityStatus)
  if (p === '/api/students/me') return send({ studentId: 'test0001', name: 'テスト学生' }, state.identityStatus)
  if (p === '/api/auth/csrf') return send({ token: 'test-only', headerName: 'X-CSRF-TOKEN' })
  if (p === '/api/auth/logout') { state.identityStatus = 401; return route.fulfill({ status: 204 }) }
  if (p === '/api/items/options') return send({ categories: [{ id: 1, name: '電子機器' }], subcategories: [{ id: 2, categoryId: 1, name: 'マウス' }], colors: [{ id: 1, name: '黒' }] })
  if (p === '/api/found-items') {
   state.list.push(u.search)
   const page = Number(u.searchParams.get('page') || 0)
   const items = Array.from({ length: state.count }, (_, i) => ({ ...item(i + 1), thumbnailImageId: i + 1, thumbnailUrl: 'https://images.example.invalid/thumb-' + i }))
   const visible = state.status === 404 ? items.filter(i => i.itemId !== 21) : items
   return send({ items: visible.slice(page * 20, page * 20 + 20), page, size: 20, totalElements: visible.length, totalPages: Math.ceil(visible.length / 20) })
  }
  if (/^\/api\/found-items\/\d+$/.test(p)) {
   const id = Number(p.split('/').at(-1))
   state.calls.push(id)
   const responseStatus = state.status
   if (state.hold) { state.gate = new Promise(resolve => { state.release = resolve }); await state.gate }
   if (responseStatus === 'network') return route.abort().catch(() => {})
   const revision = ++state.revision
   return send({ ...item(id), imageIds: [101, 102], images: [101, 102].map(imageId => ({ imageId, url: 'https://images.example.invalid/' + imageId + '?signature=' + revision })), internal: 'SQL_SECRET /srv/private session=secret' }, responseStatus)
  }
  return send({}, 404)
 })
 await context.route('https://images.example.invalid/**', route => { state.imageCalls++; return route.fulfill({ status: 200, contentType: 'image/png', body: photo }) })
 const page = await context.newPage(), errors = []
 page.on('pageerror', e => errors.push(e.message))
 const url = origin + (audience === 'student' ? '/student/items' : '/admin/student-view')
 await page.goto(url); await page.locator('.lf-item-card').first().waitFor()
 const detail = () => page.getByRole('dialog', { name: '落とし物の詳細', exact: true })
 const open = async (n = 0) => { await page.locator('.lf-item-card__open').nth(n).click(); await detail().waitFor() }
 const until = async f => { const deadline = Date.now() + 5000; while (!f() && Date.now() < deadline) await page.waitForTimeout(20); assert(f(), 'fixture response not reached') }
 return { context, page, state, errors, detail, open, until }
}
async function check(audience, name, run) {
 if (process.env.DETAIL_CASE && name !== process.env.DETAIL_CASE) return
 const f = await fixture(audience)
 try { await run(f); assert.deepEqual(f.errors, []); results.push({ audience, name, pass: true }); console.log('PASS', audience, name) }
 catch (error) { results.push({ audience, name, pass: false, error: error.message }); console.log('FAIL', audience, name, error.message); await f.page.screenshot({ path: path.join(evidence, audience + '-' + name.replaceAll(/[^a-z0-9-]/gi, '_') + '-failure.png') }).catch(() => {}) }
 finally { f.state.release?.(); await f.context.close() }
}
try {
 for (const audience of ['student', 'adminPreview']) {
  for (const change of ['visibility', 'scheduled']) await check(audience, change, async f => {
   const { page, state, detail } = f
   await page.getByRole('button', { name: '電子機器', exact: true }).click()
   await page.getByRole('button', { name: '検索', exact: true }).click()
   await page.getByRole('button', { name: '2ページへ', exact: true }).click()
   await page.locator('.lf-item-card__open').first().waitFor()
   await f.open()
   const changed = Date.now(); state.status = 404
   await detail().waitFor({ state: 'hidden', timeout: 9000 })
   const milliseconds = Date.now() - changed
   await page.getByRole('alert').filter({ hasText: '現在閲覧できません' }).waitFor()
   await f.until(() => state.list.length >= 4)
   assert.match(state.list.at(-1), /categoryId=1/); assert.match(state.list.at(-1), /page=1/)
   await page.locator('.lf-item-card__open').first().waitFor(); assert.match(await page.locator('.lf-item-card').innerText(), /No\.22/)
   assert(milliseconds < 8500); results.push({ audience, change, milliseconds })
   await page.screenshot({ path: path.join(evidence, audience + '-' + change + '.png') })
  })
  await check(audience, 'last-page-removal-clamps-only-invalid-page', async f => {
   f.state.count = 21
   await f.page.getByRole('button', { name: '電子機器', exact: true }).click()
   await f.page.getByRole('button', { name: '検索', exact: true }).click()
   await f.page.getByRole('button', { name: '2ページへ', exact: true }).click()
   await f.page.locator('.lf-item-card__open').first().waitFor()
   await f.open(); await f.page.clock.install(); f.state.status = 404
   await f.page.clock.fastForward(5100); await f.detail().waitFor({ state: 'hidden' })
   await f.until(() => f.state.list.at(-1)?.includes('page=0'))
   await f.page.locator('.lf-item-card').first().waitFor()
   assert.equal(await f.page.locator('.lf-item-card').count(), 20)
   assert.match(f.state.list.at(-1), /categoryId=1/)
  })
  await check(audience, 'stable-images-and-stop', async f => {
   await f.open()
   await f.page.getByRole('button', { name: '次の画像', exact: true }).click()
   const img = f.detail().locator('.lf-item-image img')
   await img.evaluate(el => { el.dataset.original = 'same-node' })
   const src = await img.getAttribute('src'), lists = f.state.list.length
   await f.page.clock.install()
   await f.page.clock.fastForward(5100)
   await f.until(() => f.state.calls.length === 2)
   await f.page.waitForTimeout(100)
   assert.equal(await img.getAttribute('src'), src)
   assert.equal(await img.getAttribute('data-original'), 'same-node')
   assert.match(await f.detail().locator('.lf-image-viewer__navigation').innerText(), /2 \/ 2/)
   assert.equal(f.state.list.length, lists)
   await f.page.keyboard.press('Escape')
   await f.page.clock.fastForward(20000); await f.page.waitForTimeout(100)
   assert.equal(f.state.calls.length, 2)
  })
  for (const status of [500, 'network', 403, 401]) await check(audience, 'error-' + status, async f => {
   await f.open(); await f.page.clock.install()
   f.state.status = status
   if (status === 401) f.state.identityStatus = 401
   await f.page.clock.fastForward(5100)
   await f.detail().waitFor({ state: 'hidden' })
   assert.equal(await f.page.locator('.s01-detail-loading[open]').count(), 0)
   assert(!/SQL_SECRET|srv\/private|session=secret/.test(await f.page.locator('body').innerText()))
   if (status !== 401) await f.page.getByRole('alert').filter({ hasText: '詳細を閉じました' }).waitFor()
   const count = f.state.calls.length
   await f.page.clock.fastForward(20000); await f.page.waitForTimeout(100)
   assert.equal(f.state.calls.length, count)
   if (status === 500 || status === 'network') { f.state.status = 200; await f.open(); assert(await f.detail().isVisible()) }
  })
  await check(audience, 'nonoverlap-focus-timeout', async f => {
   await f.open(); await f.page.clock.install(); f.state.hold = true
   await f.page.clock.fastForward(5100); await f.until(() => f.state.calls.length === 2)
   await f.page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
   await f.page.clock.fastForward(10000); await f.page.waitForTimeout(100)
   assert.equal(f.state.calls.length, 2)
   await f.page.clock.fastForward(5100)
   await f.detail().waitFor({ state: 'hidden' })
   await f.page.getByRole('alert').filter({ hasText: 'タイムアウト' }).waitFor()
   f.state.release(); await f.page.waitForTimeout(100)
   assert.equal(await f.detail().count(), 0)
  })
  await check(audience, 'focus-rechecks-without-waiting', async f => {
   await f.open(); f.state.status = 404
   const start = Date.now()
   await f.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
   await f.detail().waitFor({ state: 'hidden' })
   assert(Date.now() - start < 2500)
  })
  await check(audience, 'late-response-after-switch', async f => {
   await f.open(); await f.page.clock.install(); f.state.hold = true
   await f.page.clock.fastForward(5100); await f.until(() => f.state.calls.length === 2)
   await f.page.keyboard.press('Escape')
   const release = f.state.release; f.state.hold = false
   await f.open(1); assert.match(await f.detail().innerText(), /No\.2\b/)
   release(); await f.page.waitForTimeout(150)
   assert.match(await f.detail().innerText(), /No\.2\b/)
  })
  await check(audience, 'navigation-during-recheck', async f => {
   await f.open(); await f.page.clock.install(); f.state.hold = true
   await f.page.clock.fastForward(5100); await f.until(() => f.state.calls.length === 2)
   // Route navigation while the response is pending must invalidate the whole session.
   await f.page.evaluate(next => { history.pushState({}, '', next); dispatchEvent(new PopStateEvent('popstate')) }, audience === 'student' ? '/student/bookmarks' : '/admin/items')
   await f.detail().waitFor({state:'hidden'}) // Wait for React to commit the route unmount before advancing its clock.
   f.state.release(); const count = f.state.calls.length
   await f.page.clock.fastForward(20000); await f.page.waitForTimeout(150)
   assert.equal(f.state.calls.length, count); assert.equal(await f.detail().count(), 0)
  })
  await check(audience, 'logout-stops-session', async f => {
   await f.open(); await f.page.clock.install(); f.state.hold = true
   await f.page.clock.fastForward(5100); await f.until(() => f.state.calls.length === 2)
   await f.page.keyboard.press('Escape')
   await f.page.getByRole('banner').getByRole('button', { name: 'ログアウト', exact: true }).click()
   await f.page.getByRole('dialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト', exact: true }).click()
   f.state.release(); const count = f.state.calls.length
   await f.page.clock.fastForward(20000); await f.page.waitForTimeout(150)
   assert.equal(f.state.calls.length, count); assert.equal(await f.detail().count(), 0)
   await f.page.waitForURL(audience === 'student' ? '**/login' : '**/admin/login', {timeout:12000})
   assert(!f.page.url().includes(audience === 'student' ? '/student/items' : '/admin/student-view'))
  })
  await check(audience, 'initial-read-unmount', async f => {
   f.state.hold = true
   await f.page.locator('.lf-item-card__open').first().click()
   await f.until(() => f.state.calls.length === 1)
   // Popstate exercises route unmount even while the busy modal blocks user input.
   await f.page.evaluate(() => { history.pushState({}, '', '/not-found'); dispatchEvent(new PopStateEvent('popstate')) })
   f.state.release(); await f.page.waitForTimeout(150)
   assert.equal(await f.detail().count(), 0); assert.equal(await f.page.locator('.s01-detail-loading[open]').count(), 0)
  })
 }
} finally {
 await browser.close()
 await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify(results, null, 2))
}
const checks = results.filter(x => 'pass' in x)
console.log(JSON.stringify({ tests: checks.length, pass: checks.filter(x => x.pass).length, fail: checks.filter(x => !x.pass).length, timings: results.filter(x => 'milliseconds' in x) }))
if (checks.some(x => !x.pass)) process.exitCode = 1
