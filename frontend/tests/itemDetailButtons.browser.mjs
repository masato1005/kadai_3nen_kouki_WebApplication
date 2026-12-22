import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'detail-buttons-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const results = [], metrics = [], calls = [], errors = []
const check = async (name, fn) => {
  try { await fn(); results.push({ name, pass: true }); console.log('PASS', name) }
  catch (error) { results.push({ name, pass: false, error: error.stack }); throw error }
}
const near = (value, expected) => assert(Math.abs(value - expected) < .2, `${value} should equal ${expected}`)
const box = locator => locator.evaluate(e => {
  const r = e.getBoundingClientRect()
  return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }
})
const dialog = page => page.locator('.lf-item-detail-modal[open]')
async function fresh(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w <= 1280, colorScheme: 'light', serviceWorkers: 'block' })
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || url.pathname.startsWith('/api/')) { calls.push(url.pathname); return route.abort() }
    return route.continue()
  })
  const page = await ctx.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + '/ui-preview?figma=details')
  await page.locator('[data-detail-preview]').waitFor()
  return { ctx, page }
}
async function open(page, id) {
  const trigger = page.locator(`[data-detail-example="${id}"]`)
  await trigger.click(); await dialog(page).waitFor(); await page.evaluate(() => document.fonts.ready)
  return trigger
}
async function measure(page, w, kind) {
  const modal = dialog(page), actions = modal.locator('.lf-item-detail__actions')
  const root = await box(modal), area = await box(actions), buttons = await actions.locator('button').all()
  const data = []
  for (const button of buttons) {
    const b = await box(button), label = await box(button.locator('.app-button__label'))
    assert(b.h >= 44 && b.x >= root.x && b.right <= root.right + .2)
    assert(label.w + 2 <= b.w && label.h <= 29.2, 'label must fit on one line')
    assert(await button.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    const css = await button.evaluate(e => {
      const s = getComputedStyle(e)
      return { bg: s.backgroundColor, color: s.color, font: s.fontFamily, size: s.fontSize, weight: s.fontWeight,
        line: s.lineHeight, radius: s.borderRadius, border: s.border, shadow: s.boxShadow, padding: s.padding }
    })
    assert.equal(css.color, 'rgb(255, 255, 255)'); assert.equal(css.weight, '700')
    assert.equal(css.radius, '12px'); assert.equal(css.border, '1px solid rgb(103, 103, 103)'); assert.equal(css.shadow, 'none')
    assert(css.font.startsWith('"Noto Sans JP"')); assert.equal(await button.locator('svg,img').count(), 0, 'Figma buttons have no icon')
    data.push({ box: b, css })
  }
  assert.equal(buttons.length, 2)
  assert.equal(data[0].css.bg, kind === 'bookmarked' ? 'rgb(45, 55, 72)' : 'rgb(43, 108, 176)')
  assert.equal(data[1].css.bg, 'rgb(43, 108, 176)')
  if (w === 1920) {
    near(root.w, kind === 'bookmarked' ? 1310 : 1286); near(root.h, 655)
    near(data[0].box.w, kind === 'bookmarked' ? 306 : 282); near(data[1].box.w, 245)
    near(data[0].box.h, 79); near(data[1].box.h, 79); near(area.x - root.x, 703); near(area.y - root.y, 528)
    near(root.right - data[1].box.right, 48); near(root.bottom - data[0].box.bottom, 48)
    for (const d of data) { assert.equal(d.css.size, '24px'); assert.equal(d.css.line, '29px'); assert.equal(d.css.padding, '24px 32px') }
  }
  if (w >= 1024) { near(data[1].box.x - data[0].box.right, 8); near(data[0].box.y, data[1].box.y); near(data[1].box.right, area.right) }
  else { near(data[0].box.x, data[1].box.x); near(data[0].box.w, area.w); near(data[1].box.w, area.w); near(data[1].box.y - data[0].box.bottom, 8) }
  assert(await modal.locator('.lf-modal__body').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  return { w, kind, root, area, buttons: data }
}
try {
  for (const [w, h] of [[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]]) {
    const { ctx, page } = await fresh(w, h)
    try {
      for (const [kind, id] of [['default','10463:1736'],['bookmarked','10463:1693']]) {
        await check(`${w}x${h} ${kind}: Figma slots, typography, single-line labels, responsive alignment`, async () => {
          await open(page, id); metrics.push(await measure(page, w, kind))
          const actions = dialog(page).locator('.lf-item-detail__actions')
          await actions.scrollIntoViewIfNeeded(); await page.mouse.move(0, 0); await page.evaluate(() => document.activeElement?.blur())
          await page.screenshot({ path: path.join(evidence, `${kind}-${w}x${h}.png`), animations: 'disabled' })
          for (const button of await actions.locator('button').all()) {
            const before = await button.evaluate(e => getComputedStyle(e).backgroundColor)
            await button.hover()
            assert.equal(await button.evaluate(e => getComputedStyle(e).backgroundColor), before)
            assert.equal(await button.evaluate(e => getComputedStyle(e).filter), 'none')
            await page.keyboard.press('Tab'); await button.focus()
            assert.equal(await button.evaluate(e => getComputedStyle(e).outlineStyle), 'solid')
          }
          if (w === 1920) {
            const cdp = await ctx.newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
            const { root } = await cdp.send('DOM.getDocument')
            for (const selector of ['.lf-item-detail__action--bookmark .app-button__label', '.lf-item-detail__action--qr .app-button__label']) {
              const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
              const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
              assert(fonts.some(f => f.familyName === 'Noto Sans JP')); metrics.push({ selector, fonts })
            }
            await cdp.detach()
          }
          await page.keyboard.press('Escape'); assert(!await dialog(page).isVisible())
        })
      }
      await check(`${w}: Enter/Space or touch preserve QR and bookmark callbacks, focus restoration`, async () => {
        const trigger = await open(page, '10463:1736'), d = dialog(page)
        const qr = d.getByRole('button', { name: 'QRコードを表示', exact: true })
        await qr.focus(); await page.keyboard.press('Enter'); assert.equal(await page.locator('[data-detail-qr]').textContent(), '1')
        await page.keyboard.press('Space'); assert.equal(await page.locator('[data-detail-qr]').textContent(), '2')
        if (w <= 1280) { await qr.tap(); assert.equal(await page.locator('[data-detail-qr]').textContent(), '3') }
        const register = d.getByRole('button', { name: 'ブックマークに登録', exact: true })
        await register.focus(); await page.keyboard.press('Space')
        assert.equal(await page.locator('[data-detail-operations]').textContent(), '1')
        await d.getByRole('button', { name: 'ブックマークから削除', exact: true }).waitFor()
        await measure(page, w, 'bookmarked')
        const remove = d.getByRole('button', { name: 'ブックマークから削除', exact: true })
        if (w <= 1280) await remove.tap(); else await remove.click()
        await d.getByRole('button', { name: 'ブックマークに登録', exact: true }).waitFor()
        assert.equal(await page.locator('[data-detail-operations]').textContent(), '2')
        await page.keyboard.press('Escape'); assert(await trigger.evaluate(e => e === document.activeElement))
      })
    } finally { await ctx.close() }
  }
  const { ctx, page } = await fresh(1920, 1080)
  try {
    await check('restricted variants: no registration/QR/private data; existing removal/close callbacks remain', async () => {
      for (const [id, button] of [['10463:1713',null],['10463:1670','ブックマークから削除'],['10463:1610','ブックマークから削除'],['10463:1631','閉じる']]) {
        await open(page, id); const d = dialog(page)
        assert.equal(await d.getByRole('button', { name: 'QRコードを表示', exact: true }).count(), 0)
        assert.equal(await d.getByRole('button', { name: 'ブックマークに登録', exact: true }).count(), 0)
        assert.equal(await d.locator('.lf-item-image,.lf-item-detail__classification,.lf-item-detail__colors').count(), 0)
        assert(!/private-secret|private-photo-should-not-load|非公開分類|非公開色/.test(await d.evaluate(e => e.outerHTML)))
        if (button) { await d.getByRole('button', { name: button, exact: true }).click(); if (button !== '閉じる') await page.waitForFunction(() => document.querySelector('.lf-item-detail-modal')?.getAttribute('aria-busy') !== 'true') }
        if (await dialog(page).isVisible()) await page.keyboard.press('Escape')
      }
    })
    await check('shared action styling preserves admin theme and single-flight loading sizes', async () => {
      await page.getByRole('button', { name: 'テーマ切替：student', exact: true }).click()
      await open(page, '10463:1736'); await measure(page, 1920, 'default')
      const d = dialog(page), button = d.getByRole('button', { name: 'ブックマークに登録', exact: true }), before = await box(button)
      await button.dblclick({ delay: 10 })
      assert(await button.isDisabled()); assert(await d.getByRole('button', { name: 'QRコードを表示', exact: true }).isDisabled())
      assert.equal((await box(button)).w, before.w); assert.equal((await box(button)).h, before.h)
      assert.equal(await page.locator('[data-detail-operations]').textContent(), '3')
      await d.getByRole('button', { name: 'ブックマークから削除', exact: true }).waitFor()
      await page.keyboard.press('Escape')
    })
  } finally { await ctx.close() }
  await check('no API, external or private image requests and no browser errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []) })
} finally {
  await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify({ results, metrics, calls, errors }, null, 2))
  await browser.close()
}
