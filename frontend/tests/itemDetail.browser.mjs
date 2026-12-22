import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'detail-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' }), results = [], metrics = [], calls = [], errors = [], requests = []
async function check(name, fn) { try { await fn(); results.push({ name, pass: true }); console.log('PASS', name) } catch (error) { results.push({ name, pass: false, error: error.stack }); throw error } }
async function fresh(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 1280, serviceWorkers: 'block', colorScheme: 'light' })
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); requests.push(u.pathname); if (u.origin !== origin || u.pathname.startsWith('/api/')) { calls.push(u.origin + u.pathname); return r.abort() } return r.continue() })
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + '/ui-preview?figma=details'); await page.locator('[data-detail-preview]').waitFor(); return { ctx, page }
}
const rect = loc => loc.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } })
const intersects = (a, b) => a.x < b.right - .5 && b.x < a.right - .5 && a.y < b.bottom - .5 && b.y < a.bottom - .5
const dialogOf = p => p.locator('.lf-item-detail-modal[open]')
async function open(page, id) { const trigger = page.locator(`[data-detail-example="${id}"]`); await trigger.click(); await dialogOf(page).waitFor(); await page.evaluate(() => document.fonts.ready); return trigger }
async function safeGeometry(page, w, h) {
  const modal = dialogOf(page), box = await rect(modal), year = await rect(modal.locator('.lf-item-detail__identity > span')), close = await rect(modal.locator('.lf-modal__close'))
  assert(box.x >= 0 && box.y >= 0 && box.right <= w + .5 && box.bottom <= h + .5)
  assert(close.w >= 44 && close.h >= 44); assert(!intersects(year, close), 'year must not intersect close target')
  assert.equal(await modal.locator('.lf-modal__close img').evaluate(e => e.getBoundingClientRect().width), 21)
  assert(await modal.locator('.lf-modal__body').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const buttons = await modal.locator('.lf-item-detail__actions button').all()
  for (let i = 0; i < buttons.length; i++) { const a = await rect(buttons[i]); assert(a.h >= 44 && a.x >= box.x && a.right <= box.right + .5); for (const other of buttons.slice(i + 1)) assert(!intersects(a, await rect(other))) }
  return { box, year, close, image: await rect(modal.locator('.lf-item-detail > :first-child')) }
}
try {
  for (const [w, h] of (process.env.UI_DETAIL_ONLY_LOADING ? [] : [[1920,1080],[1280,800],[1024,768],[768,1024],[430,932],[390,844],[375,812],[360,800]])) {
    const { ctx, page } = await fresh(w, h)
    try {
      for (const theme of ['student', 'admin']) {
        if (theme === 'admin') await page.getByRole('button', { name: 'テーマ切替：student', exact: true }).click()
        for (const [kind, id, expectedW, expectedH] of [['public','10463:1736',1286,655],['private','10463:1713',1283,655],['ended','10463:1610',1279,607]]) {
          await check(`${theme} ${kind} ${w}x${h}: Figma layout, no overlap/overflow, restriction, close/focus`, async () => {
            const trigger = await open(page, id), modal = dialogOf(page), measure = await safeGeometry(page, w, h)
            if (w === 1920) { assert.equal(measure.box.w, expectedW); assert.equal(measure.box.h, expectedH) }
            if (w >= 1024) assert((await rect(modal.locator('.lf-item-detail__content'))).x > measure.image.x)
            else assert((await rect(modal.locator('.lf-item-detail__content'))).y >= measure.image.bottom - .5)
            if (kind !== 'public') {
              assert.equal(await modal.locator('.lf-item-detail__classification,.lf-item-detail__colors,.lf-item-image').count(), 0)
              assert.equal(await modal.getByRole('button', { name: 'QRコードを表示', exact: true }).count(), 0)
              assert.equal(await modal.getByRole('button', { name: 'ブックマークに登録', exact: true }).count(), 0)
              assert.equal(await modal.locator('.lf-item-unavailable__caption').textContent(), kind === 'private' ? '非表示中' : '取扱終了')
              assert(!/非公開分類|非公開詳細|非公開色|private-secret|private-photo-should-not-load/.test(await modal.evaluate(e => e.outerHTML)))
            } else {
              assert.equal(await modal.locator('.lf-item-detail__classification').textContent(), 'マウス / ワイヤレス')
              assert.equal(await modal.getByRole('button', { name: 'QRコードを表示', exact: true }).count(), 1)
              assert.equal(await modal.locator('.lf-item-detail__colors .lf-color-swatch').first().evaluate(e => e.getBoundingClientRect().width), 16)
            }
            metrics.push({ theme, kind, w, h, ...measure })
            await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(0, 0)
            await page.screenshot({ path: path.join(evidence, `${theme}-${kind}-${w}x${h}.png`), animations: 'disabled' })
            await modal.getByRole('button', { name: 'ダイアログを閉じる' }).click(); assert(!await dialogOf(page).isVisible()); assert(await trigger.evaluate(e => e === document.activeElement))
          })
        }
      }
      await check(`${w}: Escape/backdrop, native focus loop, scroll lock and long text`, async () => {
        const trigger = await open(page, '10463:1736'), modal = dialogOf(page), close = modal.locator('.lf-modal__close'), qr = modal.getByRole('button', { name: 'QRコードを表示', exact: true })
        await close.focus(); await page.keyboard.press('Shift+Tab'); assert(await qr.evaluate(e => e === document.activeElement)); await page.keyboard.press('Tab'); assert(await close.evaluate(e => e === document.activeElement))
        await page.keyboard.press('Escape'); assert(!await dialogOf(page).isVisible()); assert(await trigger.evaluate(e => e === document.activeElement))
        await open(page, '10463:1736'); await page.mouse.click(2, 2); assert(!await dialogOf(page).isVisible())
        await page.getByRole('button', { name: '長文見本を切替', exact: true }).click(); await open(page, '10463:1736')
        const body = dialogOf(page).locator('.lf-modal__body'), scrollY = await page.evaluate(() => window.scrollY)
        assert(await body.evaluate(e => e.scrollWidth <= e.clientWidth + 1)); assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden')
        assert(await body.evaluate(e => e.scrollHeight > e.clientHeight)); await body.evaluate(e => { e.scrollTop = e.scrollHeight })
        await page.mouse.wheel(0, 500); assert.equal(await page.evaluate(() => window.scrollY), scrollY)
        assert(await close.isVisible()); await close.click(); assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden')
      })
    } finally { await ctx.close() }
  }
  if (!process.env.UI_DETAIL_ONLY_LOADING) {
    const { ctx, page } = await fresh(1920, 1080)
    try {
      await check('all 9 Figma variants have their measured desktop size and permitted controls', async () => {
        const variants = [['10463:1567',1258,607,'閉じる'],['10463:1589',1258,607,'遺失物候補から削除'],['10463:1610',1279,607,'ブックマークから削除'],['10463:1631',1303,655,'閉じる'],['10463:1652',1303,655,'閉じる'],['10463:1670',1307,655,'ブックマークから削除'],['10463:1693',1310,655,'ブックマークから削除'],['10463:1713',1283,655,null],['10463:1736',1286,655,'ブックマークに登録']]
        for (const [id, width, height, button] of variants) {
          await open(page, id); const d = dialogOf(page), m = await safeGeometry(page, 1920, 1080); assert.equal(m.box.w, width); assert.equal(m.box.h, height)
          if (button) assert.equal(await d.getByRole('button', { name: button, exact: true }).count(), 1)
          await page.keyboard.press('Escape')
        }
        const cdp = await ctx.newCDPSession(page); await open(page, '10463:1736'); await cdp.send('DOM.enable'); await cdp.send('CSS.enable'); const { root } = await cdp.send('DOM.getDocument')
        for (const selector of ['.lf-item-detail__identity h3', '.lf-item-detail__guidance p']) {
          const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector }), data = await cdp.send('CSS.getPlatformFontsForNode', { nodeId }); assert(data.fonts.some(font => font.familyName === 'Noto Sans JP')); metrics.push({ selector, fonts: data.fonts })
        }
        await page.keyboard.press('Escape')
      })
      await check('bookmark callback is single-flight, disables QR/close while busy, and switches to Figma bookmarked state', async () => {
        await open(page, '10463:1736'); let d = dialogOf(page); const button = d.getByRole('button', { name: 'ブックマークに登録', exact: true }), before = await rect(button)
        await button.dblclick({ delay: 10 }); assert.equal(await page.locator('[data-detail-operations]').textContent(), '1')
        assert(await d.locator('.lf-modal__close').isDisabled()); assert(await d.getByRole('button', { name: 'QRコードを表示', exact: true }).isDisabled())
        assert.equal((await rect(button)).w, before.w); assert.equal((await rect(button)).h, before.h); await page.keyboard.press('Escape'); assert(await d.isVisible())
        await d.getByRole('button', { name: 'ブックマークから削除', exact: true }).waitFor(); assert.equal((await rect(d)).w, 1310)
        await d.getByRole('button', { name: 'QRコードを表示', exact: true }).click(); assert.equal(await page.locator('[data-detail-qr]').textContent(), '1')
        await page.keyboard.press('Escape'); await open(page, '10463:1652'); await dialogOf(page).getByRole('button', { name: '閉じる', exact: true }).click(); assert(!await dialogOf(page).isVisible())
      })
      await check('resize while open preserves modal state and the safe year/close layout', async () => {
        await open(page, '10463:1736')
        for (const [w,h] of [[1024,768],[390,844],[1280,800],[1920,1080]]) { await page.setViewportSize({ width: w, height: h }); await safeGeometry(page, w, h); assert(await dialogOf(page).isVisible()) }
        await page.keyboard.press('Escape')
      })
    } finally { await ctx.close() }
  }
  {
    const main = await (await fetch(origin + '/src/main.tsx')).text(), dep = name => { const url = main.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))?.[1]; assert(url); return url }
    const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body><div id="root"></div><script type="module">import React from '${dep('react')}';import DOM from '${dep('react-dom_client')}';import {AppButton} from '/src/components/CustomButton.tsx';import {Loading} from '/src/components/ui/Loading.tsx';import '/src/styles/tokens.css';import '/src/styles/themes.css';import '/node_modules/bootstrap/dist/css/bootstrap.min.css';const h=React.createElement;function Example(){const [busy,setBusy]=React.useState(false);return h('div',{style:{padding:16,display:'grid',justifyItems:'start',gap:16}},h('button',{id:'toggle',onClick:()=>setBusy(v=>!v)},'Loading切替'),...['lg','compact','login','long'].map(size=>h(AppButton,{key:size,id:size,label:size==='long'?'長い日本語のLoadingラベルを折り返して表示します':'Loading',size:size==='long'?'compact':size,loading:busy,style:{maxWidth:300}})),h(Loading,{message:'Loading'}))}DOM.createRoot(document.getElementById('root')).render(h(Example));</script></body></html>`
    for (const [w,h] of [[1920,1080],[1280,800],[1024,768],[768,1024],[430,932],[390,844],[375,812],[360,800]]) {
      const { ctx, page } = await fresh(w, h)
      try { await check(`${w}: loading spinner never covers text; button width/height stable for all sizes`, async () => {
        await ctx.route(origin + '/__loading-fixture__', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html })); await page.goto(origin + '/__loading-fixture__'); await page.locator('#toggle').waitFor(); await page.evaluate(() => document.fonts.ready)
        const before = {}; for (const id of ['lg','compact','login','long']) before[id] = await rect(page.locator('#' + id))
        await page.locator('#toggle').click()
        for (const id of ['lg','compact','login','long']) {
          const button = page.locator('#' + id), after = await rect(button), spinner = await rect(button.locator('.app-button__spinner')), label = await rect(button.locator('.app-button__label'))
          assert.equal(after.w, before[id].w); assert.equal(after.h, before[id].h); assert(!intersects(spinner, label))
          // A rotating circle stays inside its diameter; its rotated square's bounding box grows.
          const diameter = await button.locator('.app-button__spinner').evaluate(e => e.offsetWidth)
          assert(label.x - (spinner.x + spinner.w/2 + diameter/2) >= 3.5, `${id}: spinner/text gap`)
        }
        const loading = page.locator('.lf-loading'), spinner = await rect(loading.locator('.app-button__spinner')), label = await rect(loading.locator('span').last())
        const diameter = await loading.locator('.app-button__spinner').evaluate(e => e.offsetWidth)
        assert(label.x - (spinner.x + spinner.w/2 + diameter/2) >= 11.9); assert(Math.abs(spinner.y + spinner.h/2 - label.y - label.h/2) < 1)
        await page.screenshot({ path: path.join(evidence, `loading-${w}.png`), animations: 'disabled' })
      }) } finally { await ctx.close() }
    }
  }
  await check('no API/private photo requests or runtime errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []); assert(!requests.some(p => /private-secret|private-photo-should-not-load/.test(p))) })
} finally { await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify({ results, metrics, calls, errors }, null, 2)); await browser.close() }
