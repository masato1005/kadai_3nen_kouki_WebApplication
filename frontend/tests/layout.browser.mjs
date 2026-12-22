import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'layout-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) })
const results = [], calls = [], errors = []
async function check(name, action) { try { await action(); results.push({ name, pass: true }) } catch (error) { results.push({ name, pass: false, error: error.stack }); throw error } }
async function context(options = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', ...options })
  await ctx.route('**/*', route => { const url = new URL(route.request().url()); if (url.origin !== origin || url.pathname.startsWith('/api/')) { calls.push(url.origin + url.pathname); return route.abort() } return route.continue() })
  const page = await ctx.newPage(); page.on('pageerror', error => errors.push(error.message)); return { ctx, page }
}
// Test-only HTML intercepted by Playwright, never an application route or production file.
// Use the same Vite dependency version as the components, avoiding duplicate Router contexts.
const [navigationModule, mainModule] = await Promise.all(['/src/components/layout/Navigation.tsx', '/src/main.tsx'].map(async route => (await fetch(origin + route)).text()))
const dependencyURL = (source, name) => {
  const url = source.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))?.[1]
  assert(url, `Vite dependency URL missing: ${name}`)
  return url
}
const routerURL = dependencyURL(navigationModule, 'react-router-dom')
const reactURL = dependencyURL(mainModule, 'react')
const domURL = dependencyURL(mainModule, 'react-dom_client')
const fixture = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><script type="module">
import * as RefreshRuntime from '/@react-refresh';
RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;
</script></head><body><div id="root"></div><script type="module">
import React from '${reactURL}';
import ReactDOM from '${domURL}';
import {MemoryRouter,useLocation} from '${routerURL}';
import {StudentHeader} from '/src/components/layout/StudentHeader.tsx';
import {AdminHeader} from '/src/components/layout/AdminHeader.tsx';
import {PageContainer} from '/src/components/layout/PageContainer.tsx';
import {PageTitle} from '/src/components/layout/PageTitle.tsx';
import '/src/styles/tokens.css'; import '/src/styles/themes.css';
const {createRoot}=ReactDOM, h=React.createElement, params=new URLSearchParams(location.search), initial=params.get('path')||'/student/items';
function Fixture(){const location=useLocation(),[count,setCount]=React.useState(0);const Header=initial.startsWith('/admin/')?AdminHeader:StudentHeader;
return h(React.Fragment,null,h(Header,{userLabel:initial.startsWith('/admin/')?'管理者':'24f000',onLogout:()=>setCount(v=>v+1)}),
h(PageContainer,null,h(PageTitle,null,'拾得物登録'),h('p',null,'固定データによるレイアウト試験')),h('output',{id:'location'},location.pathname),h('output',{id:'logouts'},count))}
createRoot(document.getElementById('root')).render(h(MemoryRouter,{initialEntries:[initial]},h(Fixture)));
</script></body></html>`
try {
  const { ctx, page } = await context()
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({ width, height }); await page.goto(origin + '/ui-preview'); await page.locator('[data-layout-theme="admin"]').waitFor()
    await check(`preview ${width}x${height}: both themes, long title, no overflow`, async () => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      for (const theme of ['student','admin']) {
        const section = page.locator(`[data-layout-theme="${theme}"]`)
        const bounds = await section.locator('.lf-header, .lf-page-container, .lf-pagination').evaluateAll(nodes => nodes.map(e => ({ width: e.clientWidth, scroll: e.scrollWidth })))
        assert(bounds.every(e => e.scroll <= e.width + 1))
        await section.screenshot({ path: path.join(evidence, `${theme}-${width}.png`) })
        assert.equal(await section.locator('.lf-page-title').evaluate(e => e.tagName), 'H4')
      }
    })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const theme of ['student','admin']) {
    const section = page.locator(`[data-layout-theme="${theme}"]`)
    const nav = page.locator(`#${theme}-layout-pages`), out = name => section.locator(`[data-layout-output="${name}"]`)
    await check(`${theme}: header callback navigation and native keyboard, no route/auth transition`, async () => {
      const buttons = section.locator('.lf-header .lf-navigation button')
      await buttons.nth(1).click(); assert.equal(await buttons.nth(1).getAttribute('aria-current'), 'page')
      await buttons.nth(2).focus(); await page.keyboard.press('Space'); assert.equal(await buttons.nth(2).getAttribute('aria-current'), 'page')
      await buttons.nth(3).focus(); await page.keyboard.press('Enter'); assert.equal(await buttons.nth(3).getAttribute('aria-current'), 'page')
      assert.equal(new URL(page.url()).pathname, '/ui-preview')
      assert.equal(await section.locator('.lf-header .lf-header__brand').evaluate(e => getComputedStyle(e).color), theme === 'student' ? 'rgb(43, 108, 176)' : 'rgb(221, 107, 32)')
    })
    await check(`${theme}: logout is a callback, disabled/loading blocks operation`, async () => {
      const logout = section.locator('.lf-header__logout')
      await logout.click(); assert.equal(await out('logouts').textContent(), '1')
      await page.locator(`#${theme}-layout-logout-disabled`).click(); assert(await logout.isDisabled()); await logout.click({ force: true }); assert.equal(await out('logouts').textContent(), '1')
      await page.locator(`#${theme}-layout-logout-disabled`).click(); await page.locator(`#${theme}-layout-logout-loading`).click()
      assert(await logout.isDisabled()); assert.equal(await logout.getAttribute('aria-busy'), 'true'); await page.locator(`#${theme}-layout-logout-loading`).click()
    })
    await check(`${theme}: pagination first/previous/next/last and zero-based callback`, async () => {
      assert(await nav.getByRole('button', { name: '最初のページ', exact: true }).isDisabled())
      assert(await nav.getByRole('button', { name: '前のページ', exact: true }).isDisabled())
      await nav.getByRole('button', { name: '次のページ', exact: true }).click(); assert.equal(await out('index').textContent(), '1')
      await nav.getByRole('button', { name: '最後のページ', exact: true }).click(); assert.equal(await out('index').textContent(), '14')
      assert(await nav.getByRole('button', { name: '次のページ', exact: true }).isDisabled())
      await nav.getByRole('button', { name: '前のページ', exact: true }).click(); assert.equal(await out('index').textContent(), '13')
      await nav.getByRole('button', { name: '最初のページ', exact: true }).click(); assert.equal(await out('index').textContent(), '0')
      const current = nav.locator('[aria-current="page"]')
      const color = await current.evaluate(e => getComputedStyle(e).backgroundColor)
      assert.equal(color, theme === 'student' ? 'rgb(44, 82, 130)' : 'rgb(192, 86, 33)')
      await current.click(); assert.equal(await out('changes').textContent(), '4')
    })
    await check(`${theme}: pagination keyboard/focus, disabled, empty and single page`, async () => {
      const second = nav.getByRole('button', { name: '2ページへ', exact: true })
      await second.focus(); await page.keyboard.press('Enter'); assert.equal(await out('index').textContent(), '1')
      await nav.getByRole('button', { name: '3ページへ', exact: true }).focus(); await page.keyboard.press('Space'); assert.equal(await out('index').textContent(), '2')
      assert.equal(await nav.locator(':focus-visible').evaluate(e => getComputedStyle(e).outlineStyle), 'solid')
      await page.locator(`#${theme}-layout-pagination-disabled`).click()
      assert(await nav.getByRole('button').evaluateAll(nodes => nodes.every(e => e.disabled)))
      const before = await out('changes').textContent(); await nav.getByRole('button', { name: '次のページ', exact: true }).click({ force: true }); assert.equal(await out('changes').textContent(), before)
      await page.locator(`#${theme}-layout-pagination-disabled`).click()
      assert.equal(await page.locator(`#${theme}-layout-empty button`).count(), 0)
      assert.match(await page.locator(`#${theme}-layout-empty`).textContent(), /表示するページはありません/)
      const single = page.locator(`#${theme}-layout-single`)
      assert.equal(await single.locator('[aria-current="page"]').textContent(), '1')
      assert.equal(await single.locator('button:disabled').count(), 4)
    })
    await check(`${theme}: page count shrinks, empty/single/many states and caller index reconciliation`, async () => {
      await nav.getByRole('button', { name: '最後のページ', exact: true }).click()
      assert.equal(await out('index').textContent(), '14')
      const total = page.locator(`#${theme}-layout-total`)
      await total.selectOption('3'); assert.equal(await out('index').textContent(), '2')
      assert.equal(await nav.locator('[aria-current="page"]').textContent(), '3')
      await total.selectOption('1'); assert.equal(await out('index').textContent(), '0')
      assert.equal(await nav.locator('button:disabled').count(), 4)
      await total.selectOption('0'); assert.equal(await nav.locator('button').count(), 0)
      await total.selectOption('100'); await nav.getByRole('button', { name: '最後のページ', exact: true }).click()
      assert.equal(await out('index').textContent(), '99'); assert.equal(await nav.locator('[aria-current="page"]').textContent(), '100')
      await total.selectOption('15')
    })
  }
  await page.route(origin + '/__layout-fixture__*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture }))
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({ width, height })
    await check(`isolated default headers ${width}x${height}: real route selection and Figma geometry`, async () => {
      for (const route of ['/student/items','/admin/register']) {
        const theme = route.startsWith('/admin') ? 'admin' : 'student'
        await page.goto(origin + '/__layout-fixture__?path=' + encodeURIComponent(route)); await page.locator('.lf-header').waitFor()
        assert.equal(await page.locator('.lf-navigation [aria-current="page"]').count(), 1)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await page.locator('.lf-header').screenshot({ path: path.join(evidence, `${theme}-header-${width}.png`) })
        if (width === 1920) {
          const geometry = await page.locator('.lf-page-container').evaluate(e => { const s = getComputedStyle(e); return { width: e.clientWidth, padding: s.paddingLeft } })
          assert.deepEqual(geometry, { width: 1920, padding: '80px' })
          assert.equal(await page.locator('.lf-page-title').evaluate(e => getComputedStyle(e).fontSize), '32px')
        }
        if (theme === 'student') { assert.equal(await page.locator('.lf-navigation [aria-disabled="true"]').count(), 0); assert.equal(await page.locator('.lf-navigation a').count(), 4); assert.equal(await page.locator('.lf-navigation a').first().getAttribute('href'), '/student/items') }
      }
    })
  }
  await check('admin existing manage/return routes highlight search, links navigate through React Router', async () => {
    for (const route of ['/admin/manage','/admin/return']) {
      await page.goto(origin + '/__layout-fixture__?path=' + encodeURIComponent(route)); await page.locator('.lf-header').waitFor()
      assert.equal(await page.locator('.lf-navigation [aria-current="page"]').textContent(), '拾得物検索')
      const dispose = page.locator('.lf-navigation a[href="/admin/dispose"]'); await dispose.focus(); await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('#location')?.textContent === '/admin/dispose')
      assert.equal(await page.locator('#location').textContent(), '/admin/dispose')
      assert.equal(await page.locator('.lf-navigation [aria-current="page"]').textContent(), '拾得物処分')
    }
  })
  await ctx.close()
  const { ctx: touchContext, page: touch } = await context({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true })
  await touch.goto(origin + '/ui-preview'); await touch.locator('[data-layout-theme="admin"]').waitFor()
  await check('touch: header menus, logout callback and pagination', async () => {
    for (const theme of ['student','admin']) {
      const section = touch.locator(`[data-layout-theme="${theme}"]`)
      const menu = section.locator('.lf-header .lf-navigation button').nth(2)
      await menu.tap(); assert.equal(await menu.getAttribute('aria-current'), 'page')
      await section.locator('.lf-header__logout').tap(); assert.equal(await section.locator('[data-layout-output="logouts"]').textContent(), '1')
      await touch.locator(`#${theme}-layout-pages`).getByRole('button', { name: '次のページ', exact: true }).tap()
      assert.equal(await section.locator('[data-layout-output="index"]').textContent(), '1')
    }
  })
  await touchContext.close()
  await check('no API/external requests and no browser errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []) })
} finally {
  await fs.writeFile(path.join(evidence,'results.json'), JSON.stringify({ results, calls, errors }, null, 2))
  await browser.close(); console.log(JSON.stringify({ passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, evidence }))
}
