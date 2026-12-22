import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5194').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'admin-session-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = [], metrics = [], errors = [], unexpected = []
const KEY = 'lostfound.admin.activity.v1', NOW = Date.parse('2026-11-04T03:00:00Z'), IDLE_MS = 600_000
const deferred = () => { let release; const promise = new Promise(resolve => { release = resolve }); return { promise, release } }
async function until(fn) { for (let i = 0; i < 500; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 10)) } throw new Error('Fixture condition timed out') }
async function check(name, fn) {
  try { await fn(); results.push({ name, pass: true }); console.log('PASS', name) }
  catch (error) { results.push({ name, pass: false, error: error.stack }); throw error }
}
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(body) })
const wait = (page, fn) => until(() => page.evaluate(fn))
const stateOf = page => page.locator('#state').textContent()
const storage = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY)
async function fixture({ age, width = 1280, height = 800, me = 401, clock = false, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, serviceWorkers: 'block', colorScheme: 'light' })
  const page = await ctx.newPage(), s = { me, role: 'ADMIN', login: 200, logout: 204, calls: [], csrf: 0, lastPin: undefined }
  page.on('pageerror', error => errors.push(error.message))
  if (clock) { await page.clock.install({ time: new Date(NOW) }); await page.clock.pauseAt(new Date(NOW + 1000)) }
  if (age !== undefined) await ctx.addInitScript(({ age, key }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ lastActivity: Date.now() - age, locked: false, pendingLogout: false })) }, { age, key: KEY })
  await ctx.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname
    if (url.origin !== origin) { unexpected.push(pathname); return route.abort() }
    if (!pathname.startsWith('/api/')) return route.continue()
    s.calls.push({ path: pathname, method: request.method() })
    if (pathname === '/api/items/options') return json(route, { categories: [], subcategories: [], colors: [], buildings: [], floors: [] })
    if (pathname === '/api/admin/found-items') return json(route, { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 })
    if (pathname === '/api/found-items') return json(route, { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
    if (pathname === '/api/auth/csrf') {
      const count = ++s.csrf, gate = s.csrfGateAt === count ? s.csrfGate : null
      if (gate) { s.csrfPending = true; await gate.promise }
      if (s.csrfFailureAt === count) return json(route, {}, s.csrfFailure ?? 500)
      return json(route, { token: `fixture-${count}`, headerName: 'X-Auth-Fixture' })
    }
    if (pathname === '/api/admin/me') {
      s.adminCookieSeen = Boolean(request.headers().cookie?.includes('auth02_fixture=student'))
      assert.equal(request.method(), 'GET'); assert.equal(url.search, ''); assert.equal(request.postData(), null)
      assert(!('x-auth-fixture' in request.headers()))
      const status = s.me, role = s.role, gate = s.meGate
      if (gate) { s.mePending = true; await gate.promise }
      if (status === 'network') return route.abort('failed')
      return json(route, status === 200 ? { role } : { message: 'INTERNAL_FIXTURE_DETAIL' }, status)
    }
    if (pathname === '/api/auth/admin/login') {
      const data = request.postDataJSON(); assert.deepEqual(Object.keys(data), ['pin']); s.lastPin = data.pin
      assert.equal(request.headers()['x-auth-fixture'], `fixture-${s.csrf}`)
      const status = s.login, gate = s.loginGate
      if (gate) { s.loginPending = true; await gate.promise }
      if (status === 'network') return route.abort('failed')
      if (status === 200) s.me = 200
      return json(route, status === 200 ? { role: 'ADMIN' } : { message: 'INTERNAL_FIXTURE_DETAIL' }, status)
    }
    if (pathname === '/api/auth/logout') {
      assert.equal(request.method(), 'POST'); assert.equal(request.postData(), null)
      const status = s.logout, gate = s.logoutGate
      if (gate) { s.logoutPending = true; await gate.promise }
      if (status === 'network') return route.abort('failed')
      if (status === 204) { s.me = 401; return route.fulfill({ status: 204 }) }
      return json(route, {}, status)
    }
    if (pathname === '/api/students/me') return s.student ? json(route, { studentId: 'fixture01', name: '検証用学生' }) : json(route, {}, 401)
    unexpected.push(pathname); return json(route, {}, 500)
  })
  return { ctx, page, s }
}
async function form(page) { await page.goto(origin + '/admin/login'); await page.locator('form[aria-busy="false"]').waitFor() }
const count = (s, pathname) => s.calls.filter(c => c.path === pathname).length
const meCount = s => count(s, '/api/admin/me')
async function probe(f) {
  const main = await (await fetch(origin + '/src/main.tsx')).text() + await (await fetch(origin + '/src/App.tsx')).text()
  const dep = name => { const url = main.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))?.[1]; assert(url); return url }
  const html = `<!doctype html><html><head><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body><div id="root"></div><script type="module">import React from '${dep('react')}';import DOM from '${dep('react-dom_client')}';import{BrowserRouter}from '${dep('react-router-dom')}';import{AdminAuthProvider}from'/src/auth/AdminAuthProvider.tsx';import{useAdminAuth}from'/src/auth/AdminAuthContext.ts';const h=React.createElement;function Probe(){const a=useAdminAuth();return h('div',null,h('output',{id:'state'},a.state.status),h('p',{id:'message'},a.state.message||''),h('button',{id:'login',onClick:()=>a.login('907428').catch(()=>{})},'login'),h('button',{id:'logout',onClick:()=>a.logout().catch(()=>{})},'logout'),h('button',{id:'refresh',onClick:()=>void a.refreshSession()},'refresh'),h('button',{id:'noop'},'operation'))}DOM.createRoot(document.getElementById('root')).render(h(BrowserRouter,null,h(AdminAuthProvider,null,h(Probe))));</script></body></html>`
  await f.ctx.route(origin + '/__auth02-test__', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }))
  await f.page.goto(origin + '/__auth02-test__'); await f.page.locator('#state').waitFor()
}
async function guestProbe(f) { await probe(f); await wait(f.page, () => document.querySelector('#state')?.textContent === 'guest') }
async function authProbe(f) { await probe(f); await wait(f.page, () => document.querySelector('#state')?.textContent === 'authenticated') }
async function focus(page) { await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) }) }
try {
  await check('PIN validation, leading zero, mask/toggle, associated label/error and no invalid POST', async () => {
    const f = await fixture(); try { const { page, s } = f; await form(page)
      const input = page.getByLabel('PIN', { exact: true }), submit = page.getByRole('button', { name: '管理者としてログイン', exact: true })
      assert.equal(await input.getAttribute('type'), 'password')
      for (const value of ['', '12345', '1234567', '12a456', '１２３４５６']) {
        await input.fill(value); await submit.click(); assert.equal(await input.getAttribute('aria-invalid'), 'true')
        assert.equal(await input.getAttribute('aria-describedby'), 'admin-pin-error'); assert(await page.locator('#admin-pin-error').isVisible())
      }
      assert.equal(count(s, '/api/auth/admin/login'), 0)
      await input.fill('907428'); await page.getByRole('button', { name: 'PINを表示', exact: true }).click()
      assert.equal(await input.inputValue(), '907428'); assert.equal(await input.getAttribute('type'), 'text')
      await page.getByRole('button', { name: 'PINを隠す', exact: true }).click(); assert.equal(await input.getAttribute('type'), 'password')
      await page.locator('label[for="admin-pin"]').click(); assert(await input.evaluate(e => e === document.activeElement))
    } finally { await f.ctx.close() }
  })
  await check('API-29 → API-02 → API-29, single-flight submit, stable Loading and A-01 navigation', async () => {
    const f = await fixture(); try { const { page, s } = f; await form(page); s.loginGate = deferred()
      await page.getByLabel('PIN', { exact: true }).fill('907428'); const submit = page.locator('.admin-login__submit'), before = await submit.boundingBox()
      await submit.click(); await page.waitForFunction(() => document.querySelector('form')?.getAttribute('aria-busy') === 'true')
      await until(() => s.loginPending)
      await page.locator('form').evaluate(e => e.requestSubmit()); assert.equal(count(s, '/api/auth/admin/login'), 1)
      assert(await submit.isDisabled()); assert(await page.getByLabel('PIN', { exact: true }).isDisabled()); assert(await page.getByRole('button', { name: 'PINを表示', exact: true }).isDisabled())
      const after = await submit.boundingBox(); assert.equal(before.width, after.width); assert.equal(before.height, after.height)
      const spinner = await submit.locator('.app-button__spinner').boundingBox(), label = await submit.locator('.app-button__label').boundingBox()
      assert(spinner.x + spinner.width < label.x)
      s.loginGate.release(); await page.waitForURL(origin + '/admin/register'); await page.getByRole('heading', { name: '拾得物登録' }).waitFor()
      assert.equal(s.lastPin, '907428'); assert.equal(s.csrf, 2)
      assert.deepEqual(s.calls.filter(c => !['/api/admin/me', '/api/items/options'].includes(c.path)).map(c => c.path), ['/api/auth/csrf','/api/auth/admin/login','/api/auth/csrf'])
      for (const [pathValue, title] of [['search','拾得物検索'],['manage','A-03 拾得物情報管理'],['return','受け取り確認'],['dispose','A-05 拾得物処分'],['student-view','拾得物検索']]) {
        await page.goto(origin + `/admin/${pathValue}`); await page.getByRole('heading', { name: title, exact: true }).waitFor()
      }
      await page.getByRole('button', { name: 'ログアウト', exact: true }).click(); await page.getByRole('button', { name: 'キャンセル', exact: true }).click()
      assert(page.url().endsWith('/admin/student-view'))
      await page.getByRole('button', { name: 'ログアウト', exact: true }).click(); await page.locator('dialog').getByRole('button', { name: 'ログアウト', exact: true }).click()
      await page.waitForURL(origin + '/admin/login'); await page.locator('form[aria-busy="false"]').waitFor()
      assert.equal((await storage(page)).locked, true)
      await page.goto(origin + '/admin/search'); await page.waitForURL(origin + '/admin/login')
    } finally { await f.ctx.close() }
  })
  for (const status of [401,403,500,'network']) await check(`API-02 ${status}: no A-01, safe distinct message`, async () => {
    const f = await fixture(); try { await form(f.page); f.s.login = status; await f.page.getByLabel('PIN', { exact: true }).fill('907428'); await f.page.locator('.admin-login__submit').click()
      await f.page.locator('.admin-login__error').waitFor(); assert(f.page.url().endsWith('/admin/login'))
      const text = await f.page.locator('.admin-login__error').textContent(); assert(!text.includes('INTERNAL_FIXTURE_DETAIL'))
      if (status === 401) assert(text.includes('PINが正しくありません')); else assert(!text.includes('PINが正しくありません'))
      assert.equal(await f.page.getByLabel('PIN', { exact: true }).inputValue(), '')
    } finally { await f.ctx.close() }
  })
  for (const status of [401,403,500,'network']) await check(`API-30 ${status}: protected route, distinguish expiry/role/temporary failure and retry`, async () => {
    const f = await fixture({ age: 1000, me: status }); try { await f.page.goto(origin + '/admin/search')
      if (status === 401 || status === 403) { await f.page.waitForURL(origin + '/admin/login'); await f.page.locator('.admin-login .alert-warning').filter({ hasText: status === 401 ? '失効' : '管理者権限がありません' }).waitFor() }
      else { await f.page.getByRole('heading', { name: 'ログイン状態を確認できません', exact: true }).waitFor(); assert(!f.page.url().endsWith('/admin/login'))
        assert.equal((await storage(f.page)).locked, false); f.s.me = 200; await f.page.getByRole('button', { name: 'ログイン状態を再確認', exact: true }).click(); await f.page.getByRole('heading', { name: '拾得物検索', exact: true }).waitFor()
      }
      assert.equal(count(f.s, '/api/auth/logout'), 0)
    } finally { await f.ctx.close() }
  })
  await check('post-login CSRF failure has retry UI and does not misreport a correct PIN', async () => {
    const f = await fixture(); try { await form(f.page); f.s.csrfFailureAt = 2; f.s.csrfFailure = 401
      await f.page.getByLabel('PIN', { exact: true }).fill('907428'); await f.page.locator('.admin-login__submit').click()
      await f.page.getByRole('button', { name: 'ログイン状態を再確認', exact: true }).waitFor(); assert(!(await f.page.locator('main').textContent()).includes('PINが正しくありません'))
      await f.page.getByRole('button', { name: 'ログイン状態を再確認', exact: true }).click(); await f.page.waitForURL(origin + '/admin/register'); assert.equal(f.s.csrf, 3)
    } finally { await f.ctx.close() }
  })
  await check('pre-login CSRF 401 is not a PIN rejection and sends no PIN POST', async () => {
    const f = await fixture(); try { await form(f.page); f.s.csrfFailureAt = 1; f.s.csrfFailure = 401
      await f.page.getByLabel('PIN', { exact: true }).fill('907428'); await f.page.locator('.admin-login__submit').click()
      await f.page.locator('.admin-login__error').waitFor(); assert(!(await f.page.locator('main').textContent()).includes('PINが正しくありません'))
      assert.equal(count(f.s, '/api/auth/admin/login'), 0)
    } finally { await f.ctx.close() }
  })
  await check('student fixture Cookie is sent to API-30; 403 blocks admin without logging out the student', async () => {
    const f = await fixture({ me: 403 }); try {
      f.s.student = true; await f.ctx.addCookies([{ name: 'auth02_fixture', value: 'student', url: origin, httpOnly: true, sameSite: 'Lax' }])
      await f.page.goto(origin + '/login'); await f.page.waitForURL(origin + '/student/items')
      await f.page.goto(origin + '/admin/search'); await f.page.waitForURL(origin + '/admin/login')
      await f.page.locator('.admin-login .alert-warning').filter({ hasText: '管理者権限がありません' }).waitFor()
      assert(f.s.adminCookieSeen); assert.equal(count(f.s, '/api/auth/logout'), 0)
      await f.page.goto(origin + '/login'); await f.page.waitForURL(origin + '/student/items')
    } finally { await f.ctx.close() }
  })
  await check('under-10-minute focus/visibility return and reload verify without changing the operation timestamp', async () => {
    const f = await fixture({ age: 0, me: 200, clock: true }); try { await authProbe(f); const activity = await storage(f.page), calls = meCount(f.s)
      await f.page.clock.setSystemTime(NOW + 1000 + IDLE_MS - 1); await focus(f.page); await wait(f.page, () => document.querySelector('#state')?.textContent === 'authenticated')
      assert.equal(meCount(f.s), calls + 1); assert.equal((await storage(f.page)).lastActivity, activity.lastActivity)
      await f.page.reload(); await wait(f.page, () => document.querySelector('#state')?.textContent === 'authenticated'); assert.equal((await storage(f.page)).lastActivity, activity.lastActivity)
    } finally { await f.ctx.close() }
  })
  await check('focus after 10 minutes checks the lock first: no API-30 and failed logout stays locked after reload', async () => {
    const f = await fixture({ age: 0, me: 200, clock: true }); try { await authProbe(f); const calls = meCount(f.s); f.s.logout = 500
      await f.page.clock.setSystemTime(NOW + 1000 + IDLE_MS + 1); await focus(f.page); await wait(f.page, () => document.querySelector('#state')?.textContent === 'locked')
      await f.page.waitForFunction(() => JSON.parse(localStorage.getItem('lostfound.admin.activity.v1'))?.pendingLogout)
      assert.equal(meCount(f.s), calls); assert.equal((await storage(f.page)).locked, true)
      await f.page.goto(origin + '/admin/login'); await f.page.getByRole('button', { name: 'セッション終了を再試行', exact: true }).waitFor()
      assert.equal(meCount(f.s), calls); f.s.logout = 204; await f.page.getByRole('button', { name: 'セッション終了を再試行', exact: true }).click()
      await f.page.locator('form[aria-busy="false"]').waitFor(); assert.equal((await storage(f.page)).pendingLogout, false)
    } finally { await f.ctx.close() }
  })
  await check('idle locks A-02 at 10 minutes despite periodic HTTP and opens PIN login', async () => {
    const f = await fixture({ age: 0, me: 200, clock: true })
    try {
      const { page, s } = f
      const search = page.getByRole('heading', { name: '拾得物検索', exact: true })
      await page.goto(origin + '/admin/search')
      await search.waitFor()
      const timestamp = (await storage(page)).lastActivity
      const calls = meCount(s)
      const completed = []
      await page.exposeFunction('recordBackgroundStatus', status => completed.push(status))
      await page.evaluate(() => {
        const timer = setInterval(async () => {
          if (location.pathname !== '/admin/search') { clearInterval(timer); return }
          window.recordBackgroundStatus((await fetch('/api/admin/me')).status)
        }, 120_000)
      })
      await page.clock.runFor(IDLE_MS - 1)
      await until(() => completed.length === 4)
      assert.deepEqual(completed, [200, 200, 200, 200])
      assert.equal(meCount(s), calls + 4)
      assert.equal((await storage(page)).lastActivity, timestamp)
      assert(await search.isVisible())
      assert.equal(count(s, '/api/auth/logout'), 0)

      await page.clock.runFor(1)
      await page.waitForURL(origin + '/admin/login')
      await page.getByText('10分間操作がなかったためロックしました。再度PINを入力してください。').waitFor()
      assert(!await search.isVisible())
      assert.equal(count(s, '/api/auth/logout'), 1)
      await page.getByLabel('PIN', { exact: true }).fill('907428')
      await page.getByRole('button', { name: '管理者としてログイン', exact: true }).click()
      await page.waitForURL(origin + '/admin/register')
      await page.getByRole('heading', { name: '拾得物登録', exact: true }).waitFor()
    } finally { await f.ctx.close() }
  })
  await check('real keyboard/pointer/touch input updates the local deadline without auxiliary requests', async () => {
    const f = await fixture({ age: 0, me: 200, clock: true, touch: true }); try { await authProbe(f); const calls = f.s.calls.length, before = (await storage(f.page)).lastActivity
      await f.page.clock.runFor(300_001); await f.page.locator('#noop').tap(); assert((await storage(f.page)).lastActivity > before)
      const second = (await storage(f.page)).lastActivity; await f.page.clock.runFor(1000); await f.page.locator('#noop').focus(); await f.page.keyboard.press('Space'); assert((await storage(f.page)).lastActivity > second)
      assert.equal(f.s.calls.length, calls)
      await f.page.clock.runFor(IDLE_MS - 1)
      assert.equal(await stateOf(f.page), 'authenticated')
      await f.page.clock.runFor(1)
      await wait(f.page, () => document.querySelector('#state')?.textContent === 'guest')
    } finally { await f.ctx.close() }
  })
  await check('initial expired activity in React StrictMode locks before API-30 and finishes logout', async () => {
    const f = await fixture({ age: IDLE_MS + 100, me: 200 }); try { await form(f.page); assert.equal(meCount(f.s), 0); assert.equal(count(f.s, '/api/auth/logout'), 1)
      assert.equal((await storage(f.page)).locked, true)
    } finally { await f.ctx.close() }
  })
  await check('API-30 pending across the idle deadline cannot restore auth after the lock', async () => {
    const f = await fixture({ age: IDLE_MS - 20, me: 200, clock: true }); try { f.s.meGate = deferred(); await probe(f); await until(() => f.s.mePending)
      await f.page.clock.runFor(20); await wait(f.page, () => document.querySelector('#state')?.textContent === 'guest')
      assert.equal(meCount(f.s), 1); f.s.meGate.release(); await new Promise(r => setTimeout(r, 50)); assert.equal(await stateOf(f.page), 'guest'); assert.equal((await storage(f.page)).locked, true)
    } finally { await f.ctx.close() }
  })
  await check('coalesced rechecks and a late successful API-30 cannot restore auth after logout', async () => {
    const f = await fixture({ age: 1000, me: 200 }); try { await authProbe(f); f.s.meGate = deferred(); const calls = meCount(f.s)
      await f.page.locator('#refresh').click(); await focus(f.page); await focus(f.page)
      await f.page.waitForFunction(() => document.querySelector('#state')?.textContent === 'rechecking'); assert.equal(meCount(f.s), calls + 1)
      await f.page.locator('#logout').click(); await wait(f.page, () => document.querySelector('#state')?.textContent === 'guest')
      f.s.meGate.release(); await f.page.evaluate(() => new Promise(r => setTimeout(r, 50))); assert.equal(await stateOf(f.page), 'guest'); assert.equal((await storage(f.page)).locked, true)
    } finally { await f.ctx.close() }
  })
  for (const phase of ['pin','csrf']) await check(`late ${phase} login response cannot undo logout, and focus does not start verification mid-login`, async () => {
    const f = await fixture(); try { await guestProbe(f)
      if (phase === 'pin') f.s.loginGate = deferred(); else { f.s.csrfGateAt = 2; f.s.csrfGate = deferred() }
      await f.page.locator('#login').click()
      await until(() => phase === 'pin' ? f.s.loginPending : f.s.csrfPending)
      const calls = meCount(f.s); await f.page.locator('#refresh').click(); await focus(f.page); assert.equal(meCount(f.s), calls)
      await f.page.locator('#logout').click(); await wait(f.page, () => document.querySelector('#state')?.textContent === 'guest')
      const gate = phase === 'pin' ? f.s.loginGate : f.s.csrfGate; gate.release(); await f.page.evaluate(() => new Promise(r => setTimeout(r, 50)))
      assert.equal(await stateOf(f.page), 'guest'); assert.equal((await storage(f.page)).locked, true)
    } finally { await f.ctx.close() }
  })
  await check('a stale pre-login API-30 failure cannot overwrite a successful new login', async () => {
    const f = await fixture({ age: 1000, me: 401 }); try { f.s.meGate = deferred(); await probe(f)
      await until(() => f.s.mePending)
      await f.page.locator('#login').click(); await wait(f.page, () => document.querySelector('#state')?.textContent === 'authenticated')
      f.s.meGate.release(); await f.page.evaluate(() => new Promise(r => setTimeout(r, 50))); assert.equal(await stateOf(f.page), 'authenticated')
    } finally { await f.ctx.close() }
  })
  await check('invalid role in API-30 HTTP 200 is unavailable, not a successful admin session', async () => {
    const f = await fixture({ age: 1000, me: 200 }); try { f.s.role = 'STUDENT'; await f.page.goto(origin + '/admin/search'); await f.page.getByRole('heading', { name: 'ログイン状態を確認できません', exact: true }).waitFor(); assert.equal(await f.page.locator('.admin-session__nav').count(), 0) } finally { await f.ctx.close() }
  })
  for (const [width,height] of [[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]]) await check(`${width}x${height}: Figma geometry, actual fonts, no overlap/overflow and touch/focus`, async () => {
    const f = await fixture({ width, height, touch: width <= 1280 }); try { await form(f.page); await f.page.evaluate(() => document.fonts.ready)
      const d = await f.page.locator('.admin-login__panel').evaluate(e => { const r=e.getBoundingClientRect(),get=s=>{const n=e.querySelector(s),b=n.getBoundingClientRect();return{x:b.x-r.x,y:b.y-r.y,w:b.width,h:b.height,font:getComputedStyle(n).font}};return{x:r.x,y:r.y,w:r.width,h:r.height,input:get('input'),button:get('.admin-login__submit'),title:get('h1'),badge:get('.admin-login__badge'),required:get('.lf-required-badge'),eye:get('.admin-login__toggle img')} })
      assert(d.x>=0 && d.x+d.w<=width && d.y>=0 && d.y+d.h<=height)
      assert(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)); assert(d.title.x+d.title.w<=d.badge.x || d.title.y>=d.badge.y+d.badge.h)
      assert.equal(d.eye.w,18);assert.equal(d.eye.h,18);assert(d.eye.x>=d.input.x && d.eye.x+d.eye.w<=d.input.x+d.input.w)
      if(width===1920){assert.equal(d.x,720);assert.equal(d.y,363.5);assert.equal(d.w,480);assert.equal(d.h,353);assert.equal(d.input.w,400);assert.equal(d.input.h,40);assert.equal(d.input.y,153);assert.equal(d.button.y,217);assert.equal(d.button.h,40);assert.equal(d.required.h,29)}
      if(width<=1280){assert(d.input.h>=44);assert(d.button.h>=44);await f.page.getByRole('button',{name:'PINを表示',exact:true}).tap();assert.equal(await f.page.getByLabel('PIN',{exact:true}).getAttribute('type'),'text');await f.page.getByRole('button',{name:'PINを隠す',exact:true}).tap()}
      const cd=await f.ctx.newCDPSession(f.page);await cd.send('DOM.enable');await cd.send('CSS.enable');const{root}=await cd.send('DOM.getDocument')
      for(const selector of['.admin-login label','.admin-login h1']){const{nodeId}=await cd.send('DOM.querySelector',{nodeId:root.nodeId,selector});const{fonts}=await cd.send('CSS.getPlatformFontsForNode',{nodeId});assert(fonts.some(v=>selector.endsWith('h1')?v.familyName==='Noto Sans JP':v.isCustomFont&&v.familyName==='Inter'));metrics.push({width,selector,fonts})}await cd.detach()
      await f.page.keyboard.press('Tab');await f.page.getByRole('button',{name:'PINを表示',exact:true}).focus();assert.equal(await f.page.locator('.admin-login__toggle').evaluate(e=>getComputedStyle(e).outlineStyle),'solid')
      await f.page.evaluate(()=>document.activeElement?.blur());metrics.push({width,height,...d});await f.page.screenshot({path:path.join(evidence,`auth02-${width}x${height}.png`),animations:'disabled'})
    }finally{await f.ctx.close()}
  })
  await check('no unexpected business API/external requests and no runtime/unhandled-promise errors', async () => { assert.deepEqual(unexpected, []); assert.deepEqual(errors, []) })
} finally { await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,metrics,unexpected,errors},null,2));await browser.close() }
