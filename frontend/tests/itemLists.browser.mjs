import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'item-lists-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const results = [], calls = [], errors = [], measurements = []
async function check(name, fn) { try { await fn(); results.push({ name, pass: true }); console.log('PASS', name) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
async function fresh(width, height, mode) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 1280, serviceWorkers: 'block', colorScheme: 'light' })
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== origin || u.pathname.startsWith('/api/')) { calls.push(u.origin + u.pathname); return r.abort() } return r.continue() })
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + '/ui-preview' + (mode ? '?figma=' + mode : ''))
  await page.locator('.ui-preview').waitFor(); await page.evaluate(() => document.fonts.ready)
  return { ctx, page }
}
const box = loc => loc.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } })
const fits = async page => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no document horizontal scroll')
const summary = page => page.locator('.lf-result-count')
const pager = page => page.locator('.figma-preview > .lf-pagination')
const cards = page => page.locator('.figma-preview__student-results .lf-item-card')
const rows = page => page.locator('.lf-admin-table tbody tr')
async function expand(page) { const filter = page.locator('.lf-search-filter'); if (!await filter.locator('.lf-search-filter__body').isVisible()) await filter.getByRole('button', { name: '検索条件を展開', exact: true }).click(); return filter }
async function shot(page, name) { await page.evaluate(() => { document.activeElement?.blur(); scrollTo({ top: 0, behavior: 'instant' }) }); await page.waitForFunction(() => scrollY === 0); await page.mouse.move(0, 0); await page.screenshot({ path: path.join(evidence, name + '.png'), animations: 'disabled', caret: 'hide' }) }
try {
  for (const [w, h] of (process.env.UI_LIST_INTERACTIONS_ONLY ? [] : [[1920,1080],[1280,800],[1024,768],[768,1024],[430,932],[390,844],[375,812],[360,800]])) for (const mode of ['student', 'admin']) {
    const { ctx, page } = await fresh(w, h, mode)
    try {
      await check(`${mode} ${w}x${h}: count, responsive composition and screenshot`, async () => {
        await fits(page); assert.equal(await summary(page).textContent(), `全47件中 1〜${mode === 'student' ? 20 : 10}件を表示`)
        const header = await box(page.locator('.lf-header')); assert.equal(header.w, w)
        if (w <= 600) {
          assert.equal(header.h, 64); assert.equal(await page.getByRole('button', { name: 'メニューを開く' }).getAttribute('aria-expanded'), 'false')
          assert(!await page.locator('.lf-search-filter__body').isVisible())
        } else {
          assert.equal(await page.locator('.lf-header__menu-toggle').count(), 0)
          assert(await page.locator('.lf-search-filter__body').isVisible())
          if (w >= 960) assert.equal(header.h, w > 1600 ? 103 : w >= 1200 ? 80 : 72)
        }
        if (mode === 'student') {
          assert.equal(await cards(page).count(), 20)
          const geometry = await cards(page).evaluateAll(ns => ns.map(e => { const r = e.getBoundingClientRect(), f = e.querySelector('.lf-item-image').getBoundingClientRect(), n = e.querySelector('.lf-item-card__number'), c = e.querySelector('.lf-item-card__classification'); return { x: r.x, y: r.y, w: r.width, h: r.height, image: f.height, number: getComputedStyle(n).fontSize, classification: getComputedStyle(c).fontSize } }))
          const cols = w >= 960 ? 4 : w >= 375 ? 2 : 1
          assert.equal(geometry.filter(r => Math.abs(r.y - geometry[0].y) < 1).length, cols)
          assert(geometry.every(r => r.x >= 0 && r.x + r.w <= w + .5))
          if (w === 1920) assert.deepEqual({ w: geometry[0].w, h: geometry[0].h, image: geometry[0].image }, { w: 380, h: 375, image: 222 })
          else { assert.equal(geometry[0].number, '18px'); assert.equal(geometry[0].classification, '16px'); assert((await box(cards(page).first().locator('.lf-item-card__bookmark'))).w >= 44) }
          if (cols > 2) { const gaps = geometry.slice(1, cols).map((r, i) => r.x - geometry[i].x - geometry[i].w); assert(Math.max(...gaps) - Math.min(...gaps) < 1) }
          measurements.push({ mode, w, h, header, columns: cols, card: geometry[0], count: 20 })
          await page.locator('.figma-preview__student-results').screenshot({ path: path.join(evidence, `student-${w}-grid.png`), animations: 'disabled' })
        } else {
          assert.equal(await rows(page).count(), 10)
          const scroll = page.locator('.lf-admin-table__scroll'); if (w >= 960) assert(await scroll.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
          measurements.push({ mode, w, h, header, count: 10 })
        }
        await shot(page, `${mode}-${w}x${h}`)
      })
      if (w <= 600) await check(`${mode} ${w}: hamburger overlays, keyboard/touch, selection and logout`, async () => {
        const toggle = page.locator('.lf-header__menu-toggle'), title = page.locator('.lf-page-title'), originalY = (await box(title)).y
        await toggle.tap(); assert.equal(await toggle.getAttribute('aria-expanded'), 'true'); assert.equal((await box(title)).y, originalY)
        const panel = page.locator('.lf-header__mobile-panel'), nav = panel.locator('.lf-navigation__item')
        assert.equal(await nav.count(), 4); assert.equal(await panel.locator('[aria-current="page"]').count(), 1)
        const rects = await nav.evaluateAll(ns => ns.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, h: r.height, right: r.right } }))
        assert(rects.every(r => r.h >= 44 && r.right <= w && r.x >= 0)); assert(rects.slice(1).every((r, i) => r.y >= rects[i].y + rects[i].h))
        await shot(page, `${mode}-${w}-menu-open`)
        await toggle.focus(); await page.keyboard.press('Tab'); assert(await nav.first().evaluate(e => e === document.activeElement))
        await page.keyboard.press('Shift+Tab'); assert(await toggle.evaluate(e => e === document.activeElement))
        await page.keyboard.press('Escape'); assert(!await panel.isVisible()); assert(await toggle.evaluate(e => e === document.activeElement))
        await page.keyboard.press('Enter'); assert(await panel.isVisible()); await toggle.click(); assert(!await panel.isVisible())
        await toggle.tap(); await nav.nth(1).tap(); assert(!await panel.isVisible()); await toggle.tap(); assert.equal(await nav.nth(1).getAttribute('aria-current'), 'page')
        await page.locator('.lf-header__logout').tap(); assert(await page.locator('.lf-toast').isVisible())
        await page.keyboard.press('Escape'); await page.locator('.lf-toast__close').click(); await toggle.tap(); await page.mouse.click(4, 600); assert(!await panel.isVisible()); await fits(page)
      })
    } finally { await ctx.close() }
  }
  for (const mode of ['student', 'admin']) {
    const { ctx, page } = await fresh(1024, 768, mode)
    try {
      await check(`${mode}: zero-based paging, partial last page, size reset and metadata`, async () => {
        const count = mode === 'student' ? cards : rows
        await pager(page).getByRole('button', { name: '次のページ', exact: true }).click()
        assert.equal(await summary(page).textContent(), `全47件中 ${mode === 'student' ? '21〜40' : '11〜20'}件を表示`)
        await pager(page).getByRole('button', { name: '最後のページ', exact: true }).click()
        assert.equal(await summary(page).textContent(), '全47件中 41〜47件を表示'); assert.equal(await count(page).count(), 7)
        assert(await pager(page).getByRole('button', { name: '次のページ', exact: true }).isDisabled())
        if (mode === 'admin') for (const size of [20, 50, 100, 10]) {
          await page.getByRole('combobox', { name: '1ページの表示件数' }).selectOption(String(size))
          assert.equal(await pager(page).locator('[aria-current="page"]').textContent(), '1'); assert.equal(await count(page).count(), Math.min(size, 47))
          assert.equal(await summary(page).textContent(), `全47件中 1〜${Math.min(size, 47)}件を表示`)
        }
      })
      await check(`${mode}: draft/reset/search reset page; No priority, one result and zero results`, async () => {
        const filter = await expand(page), input = filter.getByLabel('拾得物ナンバー検索')
        await input.fill(mode === 'student' ? '1100' : '1203'); assert.equal(await pager(page).locator('[aria-current="page"]').textContent(), '1')
        await filter.locator('.lf-category-chips button').nth(10).click() // deliberately conflicts with No
        await filter.getByRole('button', { name: '検索', exact: true }).click(); assert.equal(await summary(page).textContent(), '全1件中 1〜1件を表示')
        await input.fill('999999'); await filter.getByRole('button', { name: '検索', exact: true }).click(); assert.equal(await summary(page).textContent(), '全0件')
        assert.equal(await pager(page).getByRole('button').count(), 0)
        await filter.getByRole('button', { name: '条件をクリア', exact: true }).click(); assert.match(await summary(page).textContent(), /^全47件中 1〜/)
        assert.equal(await input.inputValue(), ''); assert.equal(await pager(page).locator('[aria-current="page"]').textContent(), '1')
      })
    } finally { await ctx.close() }
  }
  {
    const { ctx, page } = await fresh(390, 844, 'student')
    try {
      await check('mobile filters: collapsed initially, keep values, condition count, category cascade, color-only and clear', async () => {
        const filter = await expand(page), input = filter.getByLabel('拾得物ナンバー検索')
        await input.fill('1100'); await filter.getByRole('button', { name: '検索条件を折り畳む', exact: true }).tap()
        assert(!await filter.locator('.lf-search-filter__body').isVisible()); assert.match(await filter.locator('.lf-search-filter__toggle').textContent(), /1条件/)
        await expand(page); assert.equal(await input.inputValue(), '1100'); await filter.getByRole('button', { name: '条件をクリア', exact: true }).click()
        const chips = filter.locator('.lf-category-chips button'), sub = filter.locator('.lf-multi__trigger').nth(0), color = filter.locator('.lf-multi__trigger').nth(1)
        await chips.nth(1).tap(); await sub.tap(); let panel = page.locator('#' + await sub.getAttribute('aria-controls'))
        await panel.getByRole('checkbox', { name: 'サブカテゴリ', exact: true }).check(); await sub.tap(); assert.match(await sub.textContent(), /サブカテゴリ/)
        await chips.nth(2).tap(); assert.match(await sub.textContent(), /未選択/); await sub.tap(); panel = page.locator('#' + await sub.getAttribute('aria-controls')); assert.equal(await panel.getByRole('checkbox').count(), 1); assert.match(await panel.textContent(), /Type-C/); await page.keyboard.press('Escape')
        await filter.getByRole('button', { name: '条件をクリア', exact: true }).click(); await color.tap(); panel = page.locator('#' + await color.getAttribute('aria-controls'))
        await panel.getByRole('checkbox', { name: '白', exact: true }).check(); await color.tap(); await filter.getByRole('button', { name: '検索', exact: true }).click()
        assert.equal(await summary(page).textContent(), '全8件中 1〜8件を表示')
        await shot(page, 'student-390-filter-open'); await filter.getByRole('button', { name: '検索条件を折り畳む', exact: true }).tap(); assert.match(await filter.locator('.lf-search-filter__toggle').textContent(), /1条件/)
        await page.setViewportSize({ width: 1024, height: 768 }); await filter.locator('.lf-search-filter__body').waitFor({ state: 'visible' }); assert.match(await color.textContent(), /白/)
      })
      await check('compact cards: image tap, bookmark, detail modal and keyboard focus restoration', async () => {
        await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.lf-search-filter__toggle[aria-expanded="false"]').waitFor()
        const filter = await expand(page); await filter.getByRole('button', { name: '条件をクリア', exact: true }).click()
        await filter.getByRole('button', { name: '検索条件を折り畳む', exact: true }).click()
        const card = cards(page).first(), open = card.locator('.lf-item-card__open'), bookmark = card.locator('.lf-item-card__bookmark')
        await bookmark.tap(); assert.equal(await bookmark.getAttribute('aria-pressed'), 'true')
        await card.locator('.lf-item-image').scrollIntoViewIfNeeded(); const image = await box(card.locator('.lf-item-image')); await page.touchscreen.tap(image.x + image.w / 2, image.y + image.h / 2)
        const dialog = page.locator('.lf-item-detail-modal[open]'); await dialog.waitFor(); assert.match(await dialog.textContent(), /No.1100/)
        await page.keyboard.press('Escape'); assert(!await dialog.isVisible()); assert(await open.evaluate(e => e === document.activeElement))
        await open.focus(); await page.keyboard.press('Space'); await dialog.waitFor(); await page.keyboard.press('Escape'); await fits(page)
      })
    } finally { await ctx.close() }
  }
  {
    const { ctx, page } = await fresh(390, 844)
    try {
      await check('catalog mobile: existing components fit; compact restricted variants remain local/whitelisted', async () => {
        await fits(page)
        for (const theme of ['student', 'admin']) {
          const section = page.locator(`[data-item-theme="${theme}"]`)
          await section.getByRole('button', { name: 'コンパクトカードを切替', exact: true }).click()
          assert.equal(await section.locator('[data-item-node]').count(), 11)
          for (const key of ['private', 'planned', 'returned', 'disposed']) {
            const card = section.locator(`[data-availability-case="${key}"] .lf-item-card`)
            assert.equal(await card.locator('.lf-item-card__classification,.lf-item-card__colors,.lf-item-image > img').count(), 0)
            assert.equal(await card.locator('.lf-item-unavailable img').count(), 1); assert(!/年度|2026|カテゴリ/.test(await card.textContent()))
            await card.locator('.lf-item-card__open').click(); await page.locator('.lf-item-detail-modal[open]').waitFor()
            assert.equal(await page.locator('.lf-item-detail-modal .lf-item-detail__colors,.lf-item-detail-modal .lf-item-detail__content > h4,.lf-item-detail-modal .lf-item-image > img').count(), 0)
            await page.keyboard.press('Escape')
          }
          await section.locator('[data-availability-comparison]').screenshot({ path: path.join(evidence, theme + '-compact-restricted.png') })
          const long = section.locator('[data-item-state="long"] .lf-item-card__classification')
          assert.equal(await long.evaluate(e => getComputedStyle(e).textOverflow), 'ellipsis'); assert(await long.evaluate(e => e.scrollWidth > e.clientWidth))
          await section.locator('[data-item-state="long"] .lf-item-card__open').click(); await page.locator('.lf-item-detail-modal[open]').waitFor()
          assert.match(await page.locator('.lf-item-detail__content > h4').textContent(), /長いサブカテゴリ名/); await page.keyboard.press('Escape')
        }
        assert(!/漏洩検出|private-secret|private-photo-should-not-load/.test(await page.locator('html').evaluate(e => e.outerHTML)))
        await fits(page)
      })
    } finally { await ctx.close() }
  }
  {
    const { ctx, page } = await fresh(390, 844, 'student')
    try {
      await check('mobile default header links: Router route selection, disabled destinations, close after navigation, logout callback', async () => {
        const [navigation, main] = await Promise.all(['/src/components/layout/Navigation.tsx', '/src/main.tsx'].map(async route => (await fetch(origin + route)).text()))
        const dep = (text, name) => { const url = text.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))?.[1]; assert(url); return url }
        const fixture = `<!doctype html><html lang="ja"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body style="margin:0"><div id="root"></div><script type="module">
import React from '${dep(main, 'react')}';import DOM from '${dep(main, 'react-dom_client')}';import {MemoryRouter,useLocation} from '${dep(navigation, 'react-router-dom')}';import {StudentHeader} from '/src/components/layout/StudentHeader.tsx';import {AdminHeader} from '/src/components/layout/AdminHeader.tsx';import '/src/styles/tokens.css';import '/src/styles/themes.css';
const h=React.createElement,admin=location.search.includes('admin');function Example(){const loc=useLocation(),[count,setCount]=React.useState(0);return h(React.Fragment,null,h(admin?AdminHeader:StudentHeader,{userLabel:'固定見本',onLogout:()=>setCount(n=>n+1)}),h('output',{id:'path'},loc.pathname),h('output',{id:'logout-count'},count))}DOM.createRoot(document.getElementById('root')).render(h(MemoryRouter,{initialEntries:[admin?'/admin/register':'/student/items']},h(Example)));
</script></body></html>`
        await ctx.route(origin + '/__mobile-header-fixture__*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture }))
        await page.goto(origin + '/__mobile-header-fixture__?student'); await page.getByRole('button', { name: 'メニューを開く' }).click()
        assert.equal(await page.locator('.lf-navigation [aria-disabled="true"]').count(), 3)
        await page.locator('.lf-navigation a').click(); assert(!await page.locator('.lf-header__mobile-panel').isVisible()); assert.equal(await page.locator('#path').textContent(), '/student/items')
        await page.goto(origin + '/__mobile-header-fixture__?admin'); await page.getByRole('button', { name: 'メニューを開く' }).tap()
        await page.locator('.lf-navigation a[href="/admin/search"]').tap(); await page.waitForFunction(() => document.querySelector('#path')?.textContent === '/admin/search')
        assert(!await page.locator('.lf-header__mobile-panel').isVisible()); assert.equal(await page.locator('#path').textContent(), '/admin/search')
        await page.getByRole('button', { name: 'メニューを開く' }).tap(); assert.equal(await page.locator('.lf-navigation a[aria-current="page"]').getAttribute('href'), '/admin/search')
        await page.locator('.lf-header__logout').tap(); assert.equal(await page.locator('#logout-count').textContent(), '1')
      })
    } finally { await ctx.close() }
  }
  await check('no API/external calls or runtime errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []) })
} finally {
  await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify({ results, measurements, calls, errors }, null, 2))
  await browser.close()
}
