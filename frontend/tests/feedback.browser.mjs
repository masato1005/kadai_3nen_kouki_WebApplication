import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'feedback-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) })
const results = [], calls = [], errors = []
async function check(name, action) { try { await action(); results.push({ name, pass: true }) } catch (error) { results.push({ name, pass: false, error: error.stack }); throw error } }
async function context(options = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', ...options })
  await ctx.route('**/*', route => { const url = new URL(route.request().url()); if (url.origin !== origin || url.pathname.startsWith('/api/')) { calls.push(url.origin + url.pathname); return route.abort() } return route.continue() })
  const page = await ctx.newPage()
  page.on('pageerror', error => errors.push(error.message))
  return { ctx, page }
}
try {
  const { ctx, page } = await context()
  const dialog = () => page.locator('.lf-modal[open]')
  const active = async locator => assert(await locator.evaluate(e => e === document.activeElement))
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({ width, height }); await page.goto(origin + '/ui-preview'); await page.locator('[data-feedback-theme="admin"]').waitFor()
    await check(`layout ${width}x${height}: both themes, long scroll, no overflow`, async () => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      for (const theme of ['student','admin']) {
        const section = page.locator(`[data-feedback-theme="${theme}"]`)
        await section.screenshot({ path: path.join(evidence, `${theme}-${width}.png`) })
        await page.locator(`#${theme}-feedback-long`).click()
        const box = await dialog().boundingBox(); assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)
        assert(await dialog().locator('.lf-modal__body').evaluate(e => e.scrollHeight > e.clientHeight))
        await dialog().screenshot({ path: path.join(evidence, `${theme}-long-${width}.png`) })
        await page.keyboard.press('Escape'); await dialog().waitFor({ state: 'hidden' })
      }
    })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const theme of ['student','admin']) {
    const id = name => page.locator(`#${theme}-feedback-${name}`)
    const section = page.locator(`[data-feedback-theme="${theme}"]`)
    const output = name => section.locator(`[data-feedback-output="${name}"]`)
    await check(`${theme}: initial focus, trap, close button, Escape and focus/scroll restoration`, async () => {
      await id('modal').click(); await active(id('input'))
      assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden')
      const close = dialog().getByRole('button', { name: 'ダイアログを閉じる', exact: true })
      await close.focus(); await page.keyboard.press('Shift+Tab'); await active(dialog().getByRole('button', { name: '閉じる', exact: true }))
      await page.keyboard.press('Tab'); await active(close)
      await page.keyboard.press('Escape'); await active(id('modal'))
      assert.equal(await page.evaluate(() => document.body.style.overflow), '')
      await id('modal').focus(); await page.keyboard.press('Enter'); await close.click(); await active(id('modal'))
    })
    await check(`${theme}: native background inertness and backdrop cancellation`, async () => {
      const before = await output('background').textContent()
      await id('modal').click()
      await id('background').evaluate(e => e.focus())
      assert(await dialog().evaluate(e => e.contains(document.activeElement)))
      const box = await id('background').boundingBox()
      await page.mouse.click(box.x + 8, box.y + 8)
      assert.equal(await output('background').textContent(), before)
      if (await dialog().count()) await page.keyboard.press('Escape')
      await id('modal').click(); await dialog().locator('.lf-modal__body').click(); assert.equal(await dialog().count(), 1)
      await page.mouse.click(2, 2); await dialog().waitFor({ state: 'hidden' }); await active(id('modal'))
    })
    await check(`${theme}: confirm cancel and disabled`, async () => {
      const count = Number(await output('cancels').textContent())
      await id('confirm').click(); await dialog().getByRole('button', { name: 'キャンセル', exact: true }).click()
      assert.equal(Number(await output('cancels').textContent()), count + 1)
      await id('disabled').click(); assert(await dialog().getByRole('button', { name: '登録する', exact: true }).isDisabled())
      await page.keyboard.press('Escape')
    })
    await check(`${theme}: confirm busy blocks repeated execution and cancellation`, async () => {
      const count = Number(await output('executions').textContent())
      await id('confirm').click()
      const confirm = dialog().getByRole('button', { name: '登録する', exact: true })
      await confirm.dblclick({ delay: 10 }); assert(await confirm.isDisabled())
      assert(await dialog().getByRole('button', { name: 'キャンセル', exact: true }).isDisabled())
      await page.keyboard.press('Escape'); await page.mouse.click(2, 2); assert.equal(await dialog().count(), 1)
      await dialog().waitFor({ state: 'hidden' })
      assert.equal(Number(await output('executions').textContent()), count + 1); await active(id('confirm'))
    })
    await check(`${theme}: rejection safely announced without exception content, can retry/cancel`, async () => {
      await id('error').click(); await dialog().getByRole('button', { name: '登録する', exact: true }).click()
      await dialog().getByRole('alert').waitFor(); assert.match(await dialog().getByRole('alert').textContent(), /処理を完了できませんでした/)
      assert(!await dialog().textContent().then(s => s.includes('preview failure')))
      assert(await dialog().getByRole('button', { name: 'キャンセル', exact: true }).isEnabled()); await page.keyboard.press('Escape')
      await id('confirm').click(); assert.equal(await dialog().getByRole('alert').count(), 0); await page.keyboard.press('Escape')
    })
    await check(`${theme}: multiple toast tones, persistent messages, manual dismissal`, async () => {
      for (const tone of ['success','error','info']) await id(`toast-${tone}`).click()
      assert.equal(await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`).count(), 3)
      assert.equal(await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast[data-tone="error"]`).getAttribute('role'), 'alert')
      assert.equal(await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast[data-tone="success"]`).getAttribute('role'), 'status')
      await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`).first().getByRole('button').click(); assert.equal(await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`).count(), 2)
      while (await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`).count()) await page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`).first().getByRole('button').click()
    })
    await check(`${theme}: auto dismissal pauses during hover/focus and resumes`, async () => {
      await id('toast-auto').click(); const toast = page.locator(`[aria-label="${theme}の確認用通知"] .lf-toast`)
      await toast.hover(); await page.waitForTimeout(3150); assert.equal(await toast.count(), 1)
      await toast.getByRole('button').focus(); await page.mouse.move(0, 0); await page.waitForTimeout(3100); assert.equal(await toast.count(), 1)
      await id('toast-auto').focus(); await toast.waitFor({ state: 'hidden', timeout: 4000 })
    })
    await check(`${theme}: loading reuses spinner and theme color`, async () => {
      const loading = section.locator(':scope > .lf-loading')
      assert.equal(await loading.getAttribute('role'), 'status')
      assert.equal(await loading.locator('.app-button__spinner').count(), 1)
      assert.equal(await loading.evaluate(e => getComputedStyle(e).color), theme === 'student' ? 'rgb(43, 108, 176)' : 'rgb(221, 107, 32)')
    })
  }
  await ctx.close()
  const { ctx: touchContext, page: touch } = await context({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true })
  await touch.goto(origin + '/ui-preview'); await touch.locator('[data-feedback-theme="admin"]').waitFor()
  await check('touch: modal, confirm and toast', async () => {
    await touch.locator('#student-feedback-modal').tap(); await touch.locator('.lf-modal[open]').getByRole('button', { name: '閉じる', exact: true }).tap()
    await touch.locator('#admin-feedback-confirm').tap(); await touch.locator('.lf-modal[open]').getByRole('button', { name: 'キャンセル', exact: true }).tap()
    await touch.locator('#admin-feedback-toast-info').tap(); await touch.locator('.lf-toast').getByRole('button').tap(); assert.equal(await touch.locator('.lf-toast').count(), 0)
  })
  await touchContext.close()
  await check('preview makes no API/external requests and has no page errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []) })
} finally {
  await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify({ results, calls, errors }, null, 2))
  await browser.close()
  console.log(JSON.stringify({ passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, evidence }))
}
