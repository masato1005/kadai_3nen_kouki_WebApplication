import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { registrationOptions } from '../src/pages/dev/foundItemFixtures.ts'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'a01-image-race-'))
await fs.mkdir(evidence, { recursive: true })
const jpeg = await fs.readFile(new URL('./image-picker-probe.jpg', import.meta.url))
const png = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = []
const pause = () => { let release; const promise = new Promise(resolve => { release = resolve }); return { promise, release } }
const photo = (name = 'photo.jpg') => ({ name, mimeType: name.endsWith('.png') ? 'image/png' : 'image/jpeg', buffer: name.endsWith('.png') ? png : jpeg })

async function check(name, action) {
  try { await action(); results.push({ name, pass: true }); console.log('PASS', name) }
  catch (error) { results.push({ name, pass: false, error: String(error.stack || error) }); throw error }
}
async function setup(route = '/admin/register', { touch = false, firstGate = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: touch, serviceWorkers: 'block' })
  const control = { calls: [], gate: firstGate, response: 200, errors: [] }
  await ctx.addInitScript(() => {
    localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.now(), locked: false, pendingLogout: false }))
  })
  await ctx.route('**/*', async routeRequest => {
    const request = routeRequest.request(), url = new URL(request.url())
    if (url.origin !== origin) return routeRequest.abort()
    if (!url.pathname.startsWith('/api/')) return routeRequest.continue()
    control.calls.push({ path: url.pathname, method: request.method() })
    const json = (body, status = 200) => routeRequest.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/api/items/options') return json(registrationOptions)
    if (url.pathname === '/api/admin/me') {
      assert.equal(request.method(), 'GET')
      assert.equal(url.search, '')
      assert.equal(request.postData(), null)
      assert(!Object.keys(request.headers()).some(key => key.toLowerCase().includes('csrf')))
      const gate = control.gate, response = control.response
      if (gate) await gate.promise
      if (response === 'network') return routeRequest.abort('failed')
      return json(response === 200 ? { role: 'ADMIN' } : {}, response)
    }
    throw new Error(`Unexpected API request: ${request.method()} ${url.pathname}`)
  })
  const page = await ctx.newPage()
  page.on('pageerror', error => control.errors.push(error.message))
  await page.goto(origin + route)
  return { ctx, page, control }
}
async function ready(page) {
  await page.getByRole('form', { name: '拾得物新規登録' }).waitFor()
  await page.getByRole('button', { name: '画像を追加する', exact: true }).waitFor()
  // Wait for the initial API-30 promise and its cleanup before scheduling a recheck.
  await page.waitForTimeout(80)
}
async function picker(page) {
  const choice = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '画像を追加する', exact: true }).click()
  return choice
}
const count = async page => Number((await page.locator('.lf-image-upload > .lf-admin-hint').textContent()).match(/^\d+/)[0])
const adminCalls = control => control.calls.filter(call => call.path === '/api/admin/me').length
const writes = control => control.calls.filter(call => call.method !== 'GET')
async function startRecheck(page, control, eventName) {
  const before = adminCalls(control)
  control.gate = pause()
  await page.evaluate(name => name === 'focus'
    ? window.dispatchEvent(new Event('focus'))
    : document.dispatchEvent(new Event('visibilitychange')), eventName)
  await page.locator('.admin-auth-rechecking').waitFor()
  assert.equal(adminCalls(control), before + 1)
  return control.gate
}

try {
  for (const route of ['/dev/a01', '/admin/register']) await check(`${route}: normal JPEG/PNG selection`, async () => {
    const { ctx, page, control } = await setup(route)
    try {
      await ready(page)
      for (const [name, expected] of [['photo.jpg', 1], ['photo.png', 2]]) {
        const choice = await picker(page)
        await choice.setFiles(photo(name))
        await page.waitForFunction(count => document.querySelector('.lf-image-upload > .lf-admin-hint')?.textContent?.startsWith(`${count}枚`), expected)
        assert.equal(await count(page), expected)
        assert(await page.locator('.lf-image-upload img[src^="blob:"]').first().evaluate(image => image.complete && image.naturalWidth > 0))
      }
      assert.deepEqual(writes(control), [])
      assert.deepEqual(control.errors, [])
    } finally { await ctx.close() }
  })

  for (const eventName of ['focus', 'visibilitychange']) await check(`/admin/register: ${eventName} before native change keeps input mounted`, async () => {
    const { ctx, page, control } = await setup('/admin/register', { touch: true })
    try {
      await ready(page)
      const choice = await picker(page), input = choice.element()
      const gate = await startRecheck(page, control, eventName)
      assert(await input.evaluate(element => element.isConnected))
      assert(await page.getByRole('form', { name: '拾得物新規登録' }).isVisible())
      await page.locator('form.a01-form').evaluate(element => element.requestSubmit())
      assert.equal(await page.locator('dialog.a01-confirm-dialog[open]').count(), 0)
      await page.locator('a[href="/admin/search"]').first().evaluate(element => element.click())
      assert(page.url().endsWith('/admin/register'))
      await page.screenshot({ path: path.join(evidence, `${eventName}-checking.png`), animations: 'disabled' })
      await choice.setFiles(photo())
      await page.waitForFunction(() => document.querySelector('.lf-image-upload > .lf-admin-hint')?.textContent?.startsWith('1枚'))
      assert.equal(await count(page), 1)
      assert(await input.evaluate(element => element.isConnected && element.files.length === 0))
      assert(await page.locator('.lf-image-upload img[src^="blob:"]').first().evaluate(image => image.complete && image.naturalWidth > 0))
      assert.deepEqual(writes(control), [])
      gate.release(); control.gate = null
      await page.locator('.admin-auth-rechecking').waitFor({ state: 'detached' })
      assert.equal(await count(page), 1)
      await page.screenshot({ path: path.join(evidence, `${eventName}-after.png`), animations: 'disabled' })
      assert.deepEqual(control.errors, [])
    } finally { control.gate?.release(); await ctx.close() }
  })

  await check('existing photo survives delayed API-30, cancelled selection and same-file reselection', async () => {
    const { ctx, page, control } = await setup()
    try {
      await ready(page)
      let choice = await picker(page); await choice.setFiles(photo())
      assert.equal(await count(page), 1)
      choice = await picker(page)
      const gate = await startRecheck(page, control, 'focus')
      await choice.setFiles([])
      assert.equal(await count(page), 1)
      gate.release(); control.gate = null
      await page.locator('.admin-auth-rechecking').waitFor({ state: 'detached' })
      choice = await picker(page); await choice.setFiles(photo())
      assert.equal(await count(page), 2)
      assert.deepEqual(writes(control), [])
      assert.deepEqual(control.errors, [])
    } finally { control.gate?.release(); await ctx.close() }
  })

  for (const status of [401, 403, 500, 'network']) await check(`API-30 ${status} during picker blocks actions and never restores stale access`, async () => {
    const { ctx, page, control } = await setup()
    try {
      await ready(page)
      const choice = await picker(page)
      control.response = status
      const gate = await startRecheck(page, control, 'focus')
      assert(await choice.element().evaluate(element => element.isConnected))
      await choice.setFiles(photo())
      assert.equal(await count(page), 1)
      assert.deepEqual(writes(control), [])
      gate.release(); control.gate = null
      if (status === 401 || status === 403) {
        await page.waitForURL(origin + '/admin/login')
        assert.equal(await page.locator('form.a01-form').count(), 0)
        assert.equal(await page.locator('.admin-auth-rechecking').count(), 0)
      } else {
        await page.getByRole('heading', { name: 'ログイン状態を確認できません', exact: true }).waitFor()
        assert.equal(await page.locator('form.a01-form').count(), 0)
        control.response = 200
        await page.getByRole('button', { name: 'ログイン状態を再確認', exact: true }).click()
        await ready(page)
        assert.equal(await count(page), 1)
      }
      assert.deepEqual(writes(control), [])
      assert.deepEqual(control.errors, [])
    } finally { control.gate?.release(); await ctx.close() }
  })

  await check('initial API-30 pending never exposes admin form', async () => {
    const gate = pause(), { ctx, page, control } = await setup('/admin/register', { firstGate: gate })
    try {
      await page.getByRole('status').filter({ hasText: '管理者のログイン状態を確認しています' }).waitFor()
      assert.equal(await page.locator('form.a01-form').count(), 0)
      gate.release(); control.gate = null
      await ready(page)
      assert(adminCalls(control) >= 1)
    } finally { gate.release(); await ctx.close() }
  })
} finally {
  await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify(results, null, 2))
  await browser.close()
}
