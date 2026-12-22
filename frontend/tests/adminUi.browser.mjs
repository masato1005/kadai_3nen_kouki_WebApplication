import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'admin-ui-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const results = [], calls = [], errors = []
async function check(name, action) { try { await action(); results.push({ name, pass: true }); console.log('PASS', name) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
async function context(options = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 }, ...options })
  await ctx.route('**/*', route => { const url = new URL(route.request().url()); if (url.origin !== origin || url.pathname.startsWith('/api/')) { calls.push(url.origin + url.pathname); return route.abort() } return route.continue() })
  await ctx.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    window.__urls = { created: [], revoked: [] }
    URL.createObjectURL = value => { const url = create(value); window.__urls.created.push(url); return url }
    URL.revokeObjectURL = url => { window.__urls.revoked.push(url); revoke(url) }
  })
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); return { ctx, page }
}
const buffer = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
const file = name => ({ name, mimeType: 'image/png', buffer })
const live = page => page.evaluate(() => window.__urls.created.filter(url => !window.__urls.revoked.includes(url)))
try {
  const { ctx, page } = await context()
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({ width, height }); await page.goto(origin + '/ui-preview'); await page.locator('[data-admin-preview]').waitFor()
    await check(`four-size layout ${width}x${height}: both themes, desktop/compact image slots, native switch, scoped overflow`, async () => {
      for (const theme of ['student', 'admin']) {
        const section = page.locator(`[data-admin-theme="${theme}"]`)
        const geometry = await section.locator('.lf-image-upload__add').evaluate(el => { const r = el.getBoundingClientRect(); const image = el.querySelector('img').getBoundingClientRect(); return [r.width, r.height, image.width, image.height, getComputedStyle(el).borderRadius] })
        assert.deepEqual(geometry, [width > 1600 ? 300 : 240,width > 1600 ? 300 : 240,68,68,'12px'])
        const size = await section.getByRole('switch').evaluate(el => [el.offsetWidth, el.offsetHeight]); assert.deepEqual(size, [98,50])
        await section.getByLabel('長い拾得場所', { exact: true }).check()
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await section.getByLabel('長い拾得場所', { exact: true }).uncheck()
        const scroll = section.locator('[data-admin-search-table] .lf-admin-table__scroll'); await scroll.focus(); await page.keyboard.press('ArrowRight')
        await section.screenshot({ path: path.join(evidence, `${theme}-${width}.png`), animations: 'disabled' })
      }
    })
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(origin + '/ui-preview')
  const admin = page.locator('[data-admin-theme="admin"]'), upload = admin.locator('.lf-image-upload'), picker = upload.locator('input[type=file]')
  await check('image picker opens from button/Enter, multiple files stay local, no automatic upload', async () => {
    const chosen = page.waitForEvent('filechooser'); await upload.getByRole('button', { name: '画像エリアから追加', exact: true }).focus(); await page.keyboard.press('Enter'); await (await chosen).setFiles([file('one.png'), file('two.png')])
    await upload.locator('.lf-image-upload__item').nth(1).waitFor()
    assert.equal(await upload.locator('img[src^="blob:"]').count(), 2)
    assert.equal((await live(page)).length, 2)
  })
  await check('explicit max rejects whole over-limit batch and allows third; full disables adding', async () => {
    await picker.setInputFiles([file('three.png'), file('four.png')]); assert.equal(await upload.locator('.lf-image-upload__item').count(), 2)
    assert.match(await upload.getByRole('alert').textContent(), /最大3枚/)
    await picker.setInputFiles(file('three.png')); assert.equal(await upload.locator('.lf-image-upload__item').count(), 3)
    assert(await upload.getByRole('button', { name: '画像を追加する', exact: true }).isDisabled())
  })
  await check('remove cancel preserves; confirm deletes and revokes only removed URL', async () => {
    await upload.getByRole('button', { name: '1枚目の画像を削除', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'キャンセル', exact: true }).click()
    assert.equal(await upload.locator('.lf-image-upload__item').count(), 3)
    await upload.getByRole('button', { name: '1枚目の画像を削除', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: '削除する', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' }); assert.equal(await upload.locator('.lf-image-upload__item').count(), 2)
    assert.equal((await live(page)).length, 2)
  })
  await check('replace keeps ID/count, accepts same filename, revokes previous URL', async () => {
    const chooser = page.waitForEvent('filechooser'); await upload.getByRole('button', { name: '1枚目を差し替え', exact: true }).click(); await (await chooser).setFiles(file('two.png'))
    await page.waitForFunction(() => window.__urls.created.filter(url => !window.__urls.revoked.includes(url)).length === 2)
    assert.equal(await upload.locator('.lf-image-upload__item').count(), 2)
    assert.equal((await live(page)).length, 2)
  })
  await check('non-image selection produces accessible error without new preview URL', async () => {
    await picker.setInputFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') })
    assert.match(await upload.getByRole('alert').textContent(), /画像ファイル/)
    assert.equal((await live(page)).length, 2)
  })
  await check('viewer changes images, bounds and keyboard operation work', async () => {
    const viewer = admin.getByRole('group', { name: '拾得物の画像', exact: true })
    assert(await viewer.getByRole('button', { name: '前の画像', exact: true }).isDisabled())
    await viewer.getByRole('button', { name: '次の画像', exact: true }).focus(); await page.keyboard.press('Space')
    assert.equal(await viewer.locator('img[alt="プレビュー用の仮画像2"]').count(), 1)
    assert(await viewer.getByRole('button', { name: '次の画像', exact: true }).isDisabled())
  })
  await check('publication uses native keyboard; search multi and permitted edit statuses are independent', async () => {
    const sw = admin.getByRole('switch'); await sw.focus(); await page.keyboard.press('Space'); assert(await sw.isChecked())
    const search = admin.locator('.lf-status-selector--search'); await search.getByRole('button', { name: 'ステータス検索', exact: true }).click()
    const statusPanel = page.getByRole('group', { name: 'ステータス検索の候補', exact: true })
    await statusPanel.getByRole('checkbox', { name: '処分予定', exact: true }).check()
    assert.equal(await statusPanel.getByRole('checkbox', { checked: true }).count(), 2); await page.keyboard.press('Escape')
    const edit = admin.getByRole('group', { name: 'ステータス編集', exact: true }); assert.equal(await edit.getByRole('radio').count(), 2)
    await edit.getByRole('radio', { name: '処分予定', exact: true }).check(); assert(await edit.getByRole('radio', { name: '処分予定', exact: true }).isChecked())
    assert.equal(await edit.getByRole('radio', { checked: true }).count(), 1)
  })
  const selection = admin.locator('[data-admin-selection-table]')
  await check('all/none/partial native indeterminate and duplicate-No internal identity', async () => {
    const all = selection.locator('.lf-admin-table__selection input')
    assert(await all.isChecked()); await all.uncheck(); assert.equal(await selection.getByRole('checkbox', { checked: true }).count(), 0)
    await selection.locator('[data-item-id="1501"] input').check()
    assert(await all.evaluate(el => el.indeterminate)); assert(!(await selection.locator('[data-item-id="1502"] input').isChecked()))
    await all.check(); assert.equal(await selection.locator('tbody input:checked').count(), 3)
    await admin.getByLabel('3行目の操作を無効化', { exact: true }).check()
    assert(await selection.locator('[data-item-id="1503"] input').isDisabled())
    await all.uncheck(); assert(await selection.locator('[data-item-id="1503"] input').isChecked())
    assert.match(await selection.getByRole('status').textContent(), /1件選択中/)
  })
  await check('row callback identifies year+itemId; pagination uses zero-based boundary', async () => {
    await admin.locator('[data-admin-search-table] [data-item-id="1502"] button').click()
    assert.match(await admin.locator('[data-admin-action]').textContent(), /2025年度 No.1203 \/ itemId=1502/)
    await admin.getByRole('button', { name: '最後のページ', exact: true }).click(); assert.match(await admin.locator('[data-admin-action]').textContent(), /表示ページ：4/)
    assert(await admin.getByRole('button', { name: '次のページ', exact: true }).isDisabled())
  })
  for (const phase of ['disabled','loading','error','empty']) await check(`${phase} states across upload/status/table/viewer`, async () => {
    await admin.getByLabel('確認状態', { exact: true }).selectOption(phase)
    if (['disabled','loading'].includes(phase)) {
      assert(await upload.getByRole('button', { name: '画像を追加する', exact: true }).isDisabled()); assert(await admin.getByRole('switch').isDisabled())
      assert(await admin.locator('.lf-status-selector--edit fieldset').evaluate(el => el.disabled))
      assert.equal(await admin.locator('.lf-status-selector--edit input:enabled').count(), 0)
      if (phase === 'disabled') assert.equal(await selection.locator('input:not(:disabled)').count(), 0)
      else assert.match(await selection.textContent(), /読み込み中/)
    } else if (phase === 'error') { assert(await selection.getByRole('alert').isVisible()); assert.equal(await selection.locator('tbody').count(), 0) }
    else { assert.match(await selection.textContent(), /該当する拾得物はありません/); assert(await selection.getByRole('checkbox').isDisabled()); assert.match(await admin.getByRole('group', { name: '拾得物の画像', exact: true }).textContent(), /写真はありません/) }
  })
  await ctx.close()
  // An intercepted test-only document exercises mount/unmount and external controlled updates.
  const main = await (await fetch(origin + '/src/main.tsx')).text()
  const dep = name => main.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))[1]
  const fixture = `<!doctype html><html lang="ja"><head><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body><div id="root"></div><script type="module">
import React from '${dep('react')}';import ReactDOM from '${dep('react-dom_client')}';import {ImageUpload} from '/src/components/admin/ImageUpload.tsx';import {ImageViewer} from '/src/components/admin/ImageViewer.tsx';import {PublicationSwitch} from '/src/components/admin/PublicationSwitch.tsx';import '/src/styles/tokens.css';import '/src/styles/themes.css';
const h=React.createElement;function F(){const [images,setImages]=React.useState([]),[mounted,setMounted]=React.useState(true),[index,setIndex]=React.useState(0);return h('div',null,h('button',{onClick:()=>setMounted(false)},'unmount'),h('button',{onClick:()=>setImages([])},'external-clear'),mounted&&h(ImageUpload,{value:images,onChange:setImages,maxImages:undefined}),h(ImageViewer,{index,onIndexChange:setIndex,images:[{id:'a',src:'/src/components/items/assets/reference-placeholder.png',alt:'A'},{id:'b',src:'/src/components/items/assets/reference-placeholder.png',alt:'B'}]}),h(PublicationSwitch,{defaultChecked:true,label:'uncontrolled-publication'}))}ReactDOM.createRoot(document.getElementById('root')).render(h(F));</script></body></html>`
  const hctx = await context(); await hctx.ctx.route('**/__admin_ui_fixture__', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture }))
  await hctx.page.goto(origin + '/__admin_ui_fixture__')
  await check('controlled external clear/unmount release all object URLs; unlimited count; native uncontrolled switch', async () => {
    const p = hctx.page, picker = p.locator('input[type=file]')
    await picker.setInputFiles([file('a.png'), file('b.png'), file('c.png'), file('d.png')]); await p.waitForFunction(() => window.__urls.created.filter(url => !window.__urls.revoked.includes(url)).length === 4)
    await p.getByRole('button', { name: 'external-clear', exact: true }).click(); await p.waitForFunction(() => window.__urls.created.length === window.__urls.revoked.length)
    await picker.setInputFiles(file('a.png')); await p.waitForFunction(() => window.__urls.created.filter(url => !window.__urls.revoked.includes(url)).length === 1)
    await p.getByRole('button', { name: 'unmount', exact: true }).click(); await p.waitForFunction(() => window.__urls.created.length === window.__urls.revoked.length)
    assert(await p.getByRole('switch').isChecked()); await p.getByRole('switch').uncheck(); assert(!(await p.getByRole('switch').isChecked()))
    await p.getByRole('button', { name: '次の画像', exact: true }).click(); assert.equal(await p.locator('img[alt="B"]').count(), 1)
  })
  await hctx.ctx.close()
  const touch = await context({ hasTouch: true, viewport: { width: 768, height: 1024 } }); await touch.page.goto(origin + '/ui-preview')
  await check('touch: switch, radio, table selection, viewer', async () => {
    const s = touch.page.locator('[data-admin-theme="admin"]'); await s.getByRole('switch').tap(); assert(await s.getByRole('switch').isChecked())
    await s.getByRole('radio', { name: '処分予定', exact: true }).tap(); assert(await s.getByRole('radio', { name: '処分予定', exact: true }).isChecked())
    const all = s.locator('.lf-admin-table__selection input'); await all.tap(); assert(!(await all.isChecked()))
    const viewer = s.getByRole('group', { name: '拾得物の画像', exact: true })
    await viewer.getByRole('button', { name: '次の画像', exact: true }).tap(); assert.equal(await viewer.locator('img[alt="プレビュー用の仮画像2"]').count(), 1)
    const chosen = touch.page.waitForEvent('filechooser'); await s.getByRole('button', { name: '画像エリアから追加', exact: true }).tap(); await (await chosen).setFiles(file('touch.png')); await s.locator('img[src^="blob:"]').waitFor()
  })
  await touch.ctx.close()
  await check('no API or external traffic; no runtime errors', async () => { assert.deepEqual(calls, []); assert.deepEqual(errors, []) })
} finally { await fs.writeFile(path.join(evidence, 'results.json'), JSON.stringify({ results, calls, errors }, null, 2)); await browser.close() }
