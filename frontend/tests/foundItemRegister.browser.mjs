import { chooseTime, readTimeSelection, confirmClear, openImagePicker, chooseBuilding, chooseFloor, locationValue } from './a01WheelHelpers.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { registrationOptions as options } from '../src/pages/dev/foundItemFixtures.ts'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'a01-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const geometry = []
const results = [], unexpected = [], errors = [], apiCalls = [], posts = []
const buffer = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
const photo = name => ({ name, mimeType: 'image/png', buffer })
async function check(name, action) { try { await action(); results.push({ name, pass: true }); console.log('PASS',name) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
async function context({ guest = false, touch = false } = {}) {
  const control = { guest, optionsError: false, csrfError: false, postStatus: 201, postDelay: 0, verifyDelay: 0 }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: touch, serviceWorkers: 'block' })
  await ctx.addInitScript(({ guest }) => {
    if (!guest) localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.parse('2026-11-05T00:15:00Z'), locked: false, pendingLogout: false }))
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    window.__urls = { created: [], revoked: [] }
    URL.createObjectURL = value => { const url = create(value); window.__urls.created.push(url); return url }
    URL.revokeObjectURL = value => { window.__urls.revoked.push(value); revoke(value) }
  }, { guest })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.pathname.startsWith('/api/')) {
      apiCalls.push({ method: req.method(), path: url.pathname })
      const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
      if (url.pathname === '/api/items/options') { if(control.optionsGate)await control.optionsGate;return control.optionsError ? json({ message: 'SECRET_OPTIONS_ERROR' }, 500) : json(options) }
      if (url.pathname === '/api/admin/found-items/photo-suggestions') return json({}, 503)
      if (url.pathname === '/api/auth/csrf') return json(control.csrfError ? {} : { token: 'test-csrf', headerName: 'X-Test-CSRF' }, control.csrfError ? 500 : 200)
      if (url.pathname === '/api/auth/logout') { control.guest = true; return route.fulfill({ status: 204 }) }
      if (url.pathname === '/api/admin/me' && req.method() === 'GET') {
        if (control.verifyDelay) await new Promise(resolve => setTimeout(resolve, control.verifyDelay))
        return control.guest ? json({}, 401) : json(control.verifyStatus && control.verifyStatus !== 200 ? {} : { role: 'ADMIN' }, control.verifyStatus ?? 200)
      }
      if (url.pathname === '/api/admin/found-items' && req.method() === 'POST') {
        const body = await new Request(url, { method: 'POST', headers: req.headers(), body: req.postDataBuffer() }).formData()
        const data = JSON.parse(await body.get('data').text())
        const captured = { data, images: body.getAll('images').map(file => ({ name: file.name, size: file.size, type: file.type })), contentType: req.headers()['content-type'], csrf: req.headers()['x-test-csrf'], dataType: body.get('data').type }
        posts.push(captured)
        if (control.postDelay) await new Promise(resolve => setTimeout(resolve, control.postDelay))
        if (control.postStatus === 0) return route.abort()
        return json(control.postStatus === 201 ? { itemId: 1501, itemNo: 1204, academicYear: 2026, createdDay: '2026-11-02', itemStatus: '保管中' } : { message: 'SECRET_DB_ERROR' }, control.postStatus)
      }
      unexpected.push(req.method() + ' ' + url.pathname); return route.abort()
    }
    if (url.origin === 'https://fonts.googleapis.com' && url.pathname === '/css2' && req.resourceType() === 'stylesheet') {
      return route.fulfill({ contentType: 'text/css', body: '' })
    }
    if (url.origin !== origin) { unexpected.push(url.origin + url.pathname); return route.abort() }
    return route.continue()
  })
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date('2026-11-05T00:15:00Z')); page.on('pageerror', e => errors.push(e.message)); return { ctx, page, control }
}
async function load(page) { await page.goto(origin + '/admin/register'); await page.getByRole('form', { name: '拾得物新規登録' }).waitFor(); await page.getByLabel('カテゴリ', { exact: true }).waitFor({ state: 'visible' }); await page.locator('.a01-category button:not(:disabled)').first().waitFor() }
async function choosePhoto(page, name = 'photo.png') {
  const picker = await openImagePicker(page)
  await picker.setFiles(photo(name)); await page.locator('.lf-image-upload img[src^="blob:"]').first().waitFor()
}

async function minimum(page) {
  await chooseCategory(page,'1'); await page.getByLabel('拾得日', { exact: true }).fill('2026-11-02')
  await chooseBuilding(page, '1'); await choosePhoto(page)
}
const form = page => page.getByRole('form', { name: '拾得物新規登録' })
const dialog = page => page.locator('dialog.a01-confirm-dialog[open]')

async function chooseCategory(page,id) {
  const button=page.getByLabel('カテゴリ',{exact:true}); if(await button.getAttribute('aria-expanded')!=='true')await button.click();
  await page.getByRole('group',{name:'カテゴリの候補',exact:true}).getByRole('button',{name:options.categories.find(row=>String(row.id)===String(id)).name,exact:true}).click();
  await page.keyboard.press('Escape');
}
const categoryValue=page=>page.locator('.a01-category input[name=categoryId]').inputValue();
async function imageCount(page) { return Number((await page.locator('.lf-image-upload > .lf-admin-hint').textContent()).match(/^(\d+)/)[1]) }
async function setHour(page,hour) { await chooseTime(page,String(hour)) }
async function complete(page) { const done=page.getByRole('dialog',{name:'拾得物を登録しました',exact:true});await done.waitFor();assert.match(await done.textContent(),/No.1204/);await done.getByRole('button',{name:'閉じる',exact:true}).click() }

try {
  const { ctx, page, control } = await context(); await load(page)
  await check('required fields and photo errors block confirmation; initial publication=false', async () => {
    assert(!(await page.getByRole('switch', { name: '公開設定', exact: true }).isChecked()))
    await form(page).getByRole('button', { name: '登録する', exact: true }).click(); assert.equal(await dialog(page).count(), 0)
    assert.match(await page.locator('.a01-form .lf-error-message').allTextContents().then(rows=>rows.join(' ')), /カテゴリ/); assert.match(await page.locator('.a01-form .lf-error-message').allTextContents().then(rows=>rows.join(' ')), /写真/)
    assert.equal(posts.length, 0)
  })
  await check('cascades clear foreign subcategory/floor; empty category children supported', async () => {
    await chooseCategory(page,'1')
    await page.getByRole('button', { name: 'サブカテゴリ', exact: true }).click(); await page.getByRole('button', { name: 'USBメモリ', exact: true }).click(); await page.keyboard.press('Escape')
    await chooseCategory(page,'2'); assert(!await page.locator('.a01-category').textContent().then(x => x.includes('USBメモリ')))
    await chooseCategory(page,'3'); assert.match(await page.locator('.a01-category').textContent(), /未選択/)
    await chooseBuilding(page, '1'); await chooseFloor(page, '11')
    await chooseBuilding(page, '2'); assert.equal(await locationValue(page, 'floorId'), '')
    await page.getByLabel('階', {exact:true}).click(); assert.equal(await page.getByRole('group',{name:'階の候補',exact:true}).getByRole('button',{name:'1階',exact:true}).count(), 0); await page.keyboard.press('Escape')
  })
  await check('color maximum3 and unregister always allowed; place 51 chars blocks confirmation', async () => {
    await page.getByRole('button', { name: '色', exact: true }).click()
    for (const label of ['黒','白','青']) await page.getByRole('checkbox', { name: label, exact: true }).check()
    assert(await page.getByRole('checkbox', { name: '緑', exact: true }).isDisabled()); await page.getByRole('checkbox', { name: '白', exact: true }).uncheck()
    assert(await page.getByRole('checkbox', { name: '緑', exact: true }).isEnabled()); await page.keyboard.press('Escape')
    await page.getByLabel('具体的な場所', { exact: true }).fill('教'.repeat(51)); await form(page).getByRole('button', { name: '登録する', exact: true }).click()
    assert.match(await page.locator('.a01-form .lf-error-message').allTextContents().then(rows=>rows.join(' ')), /50文字/); assert.equal(await dialog(page).count(), 0)
  })
  await check('native image picker, preview/removal, info icon, clear reset', async () => {
    await choosePhoto(page, 'first.png'); assert.equal(await page.locator('input[type=file][capture]').count(), 0)
    await choosePhoto(page); assert.equal(await page.locator('input[type=file]:not([capture])').getAttribute('capture'), null)
    assert.equal(await imageCount(page), 2)
    await page.getByRole('button', { name: '前の画像', exact: true }).click()
    await page.getByRole('button', { name: '1枚目の画像を削除', exact: true }).click(); await page.getByRole('dialog', { name: '画像を削除しますか？', exact: true }).getByRole('button', { name: '削除する', exact: true }).click()
    assert.equal(await imageCount(page), 1)
    await page.getByRole('switch', { name: '公開設定', exact: true }).check()
    await page.getByRole('button', { name: '公開設定の説明', exact: true }).click(); await page.getByRole('dialog', { name: '公開設定について', exact: true }).waitFor(); await page.keyboard.press('Escape')
    const icon = await page.locator('.a01-publication__label img').evaluate(el => [el.getBoundingClientRect().width,el.getBoundingClientRect().height,el.naturalWidth]); assert.deepEqual(icon.slice(0,2), [32,32]); assert(icon[2] > 0)
    await confirmClear(page)
    assert.equal(await categoryValue(page), ''); assert.equal(await imageCount(page), 0)
    assert(!(await page.getByRole('switch').isChecked())); assert.equal(await readTimeSelection(page), ''); assert.equal(await page.getByLabel('拾得日', { exact: true }).inputValue(), '')
    await page.waitForFunction(() => window.__urls.created.length === window.__urls.revoked.length)
  })
  await minimum(page); await setHour(page, 0)
  await check('window-focus auth recheck preserves draft/photo/0-hour without weakening auth guard', async () => {
    control.verifyDelay = 200
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.getByText('管理者のログイン状態を確認しています…').waitFor()
    await form(page).waitFor(); assert.equal(await readTimeSelection(page), '0')
    assert.equal(await categoryValue(page), '1'); await page.locator('.lf-image-upload img[src^="blob:"]').first().waitFor(); control.verifyDelay = 0
  })
  await check('confirmation contains only Figma copy/actions; cancellation keeps form data and sends no POST', async () => {
    await form(page).getByRole('button', { name: '登録する', exact: true }).click(); assert.equal(await dialog(page).locator('dl,img').count(),0); assert.equal(await readTimeSelection(page),'0')
    await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).click(); assert.equal(await imageCount(page), 1); assert.equal(posts.length, 0)
  })
  for (const status of [400,403,409,500,0]) await check(`mock registration failure ${status}: safe error, draft/photo retained, can retry`, async () => {
    control.postStatus = status
    await form(page).getByRole('button', { name: '登録する', exact: true }).click(); await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
    await dialog(page).getByRole('alert').waitFor(); assert(!await dialog(page).textContent().then(x => /SECRET/.test(x)))
    await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).click()
    assert.equal(await categoryValue(page), '1'); assert.equal(await imageCount(page), 1)
  })
  await check('CSRF failure prevents registration POST and preserves input', async () => {
    const count = posts.length; control.csrfError = true
    await form(page).getByRole('button', { name: '登録する', exact: true }).click(); await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
    await dialog(page).getByRole('alert').waitFor(); assert.equal(posts.length, count); await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).click(); control.csrfError = false
  })
  await check('201: exactly one multipart POST with dynamic CSRF, JSON whitelist, 0-hour, binary images; A-02 success notice', async () => {
    const count = posts.length; control.postStatus = 201; control.postDelay = 700
    await form(page).getByRole('button', { name: '登録する', exact: true }).click()
    await dialog(page).getByRole('button', { name: '登録する', exact: true }).dblclick({ delay: 10 })
    assert(await dialog(page).getByRole('button', { name: '登録する', exact: true }).isDisabled())
    assert(await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).isDisabled())
    await page.keyboard.press('Escape');assert(await dialog(page).isVisible())
    control.verifyDelay = 1000
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.getByText('管理者のログイン状態を確認しています…').waitFor()
    await page.getByRole('dialog',{name:'拾得物を登録しました',exact:true}).waitFor()
    await page.getByRole('dialog',{name:'拾得物を登録しました',exact:true}).getByRole('button',{name:'閉じる',exact:true}).evaluate(button => button.click())
    assert(page.url().endsWith('/admin/register'))
    await page.locator('.admin-auth-rechecking').waitFor({state:'detached'})
    await complete(page); await page.waitForURL(origin + '/admin/search'); await page.getByText('拾得物を登録しました', { exact: true }).waitFor(); assert.equal(posts.length, count + 1)
    control.verifyDelay = 0
    const post = posts.at(-1); assert.equal(post.dataType, 'application/json'); assert.match(post.contentType, /^multipart\/form-data; boundary=/); assert.equal(post.csrf, 'test-csrf')
    assert.equal(post.data.foundTimeSlot, 0); assert.equal(post.data.subcategoryId, null); assert.equal(post.data.floorId, null); assert.deepEqual(post.data.colorIds, [])
    assert.deepEqual(Object.keys(post.data).sort(), ['categoryId','subcategoryId','colorIds','foundDay','foundTimeSlot','buildingId','floorId','foundPlace','isPublic'].sort())
    assert.equal(post.images.length, 1); assert.equal(post.images[0].name, 'photo.png'); assert(post.images[0].size > 0)
  })
  await load(page)
  await check('existing header routes A-02/A-05/A-06 and logout AUTH-02 remain guarded', async () => {
    for (const [label, routePath] of [['拾得物検索','search'],['拾得物処分','dispose'],['学生画面閲覧','student-view']]) {
      await page.getByRole('link', { name: label, exact: true }).click(); await page.waitForURL(origin + '/admin/' + routePath); await page.locator('.admin-session').waitFor(); await load(page)
    }
    await page.getByRole('button', { name: 'ログアウト', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'ログアウト', exact: true }).click()
    await page.waitForURL(origin + '/admin/login'); await page.goto(origin + '/admin/register'); await page.waitForURL(origin + '/admin/login'); assert.equal(await form(page).count(), 0)
  })
  await ctx.close()
  const fresh = await context(); fresh.control.optionsError = true; await fresh.page.goto(origin + '/admin/register')
  await check('options failure/retry/loading is explicit and blocks registration', async () => {
    await fresh.page.getByRole('button', { name: '選択肢を再取得', exact: true }).waitFor(); assert(await form(fresh.page).getByRole('button', { name: '登録する', exact: true }).isDisabled())
    fresh.control.optionsError = false; await fresh.page.getByRole('button', { name: '選択肢を再取得', exact: true }).click(); await chooseCategory(fresh.page,'1')
  })
  for (const [width,height] of [[1920,1080],[1280,800],[1024,768],[768,1024],[430,932],[390,844],[375,812],[360,800]]) await check(`A-01 actual screen ${width}x${height}: responsive image area`, async () => {
    await fresh.page.setViewportSize({ width,height }); await load(fresh.page)
    const rect = await fresh.page.locator('.lf-image-upload__add').evaluate(el => [el.getBoundingClientRect().width,el.getBoundingClientRect().height]); assert.equal(rect[0], rect[1]); assert.equal(rect[0], width > 1600 ? 300 : 240)
    assert(await fresh.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await fresh.page.screenshot({ path:path.join(evidence,`a01-${width}.png`),fullPage:true,animations:'disabled' })
  })
  await check('existing 60-minute lock erases draft and returns to AUTH-02', async () => {
    await fresh.page.getByLabel('具体的な場所', { exact: true }).fill('draft to erase')
    await fresh.page.evaluate(() => { localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.parse('2026-11-05T00:15:00Z')-3600001,locked:false,pendingLogout:false })); window.dispatchEvent(new Event('focus')) })
    await fresh.page.waitForURL(origin + '/admin/login'); assert.equal(await form(fresh.page).count(),0)
  })
  await fresh.ctx.close()
  const touch = await context({ touch:true }); await touch.page.setViewportSize({width:768,height:1024}); await load(touch.page)
  await check('tablet touch + keyboard: switch and direct native file input', async () => {
    await touch.page.getByRole('switch').tap(); assert(await touch.page.getByRole('switch').isChecked())
    const chooser=await openImagePicker(touch.page,{touch:true}); await chooser.setFiles(photo('touch.png'))
    await touch.page.locator('.lf-image-upload__item').waitFor(); await touch.page.getByRole('switch').focus(); await touch.page.keyboard.press('Space'); assert(!(await touch.page.getByRole('switch').isChecked()))
  })
  await touch.ctx.close()
  const preview = await context()
  await check('development A-01 preview reuses actual form with zero API traffic', async () => {
    const count=apiCalls.length; await preview.page.goto(origin+'/dev/a01'); await form(preview.page).waitFor(); assert.equal(apiCalls.length,count)
    await minimum(preview.page); await form(preview.page).getByRole('button',{name:'登録する',exact:true}).click(); await dialog(preview.page).getByRole('button',{name:'登録する',exact:true}).click(); await complete(preview.page); await preview.page.getByRole('button',{name:'A-01をもう一度確認する',exact:true}).waitFor(); assert.equal(apiCalls.length,count)
  })
  await preview.ctx.close()
  const loading=await context();let releaseOptions;loading.control.optionsGate=new Promise(resolve=>{releaseOptions=resolve})
  await check('actual API-05 pending response shows Loading and disables inputs and registration',async()=>{
    await loading.page.goto(origin+'/admin/register');await loading.page.getByRole('status').filter({hasText:'選択肢を読み込み中です'}).waitFor()
    assert(await form(loading.page).getByRole('button',{name:'登録する',exact:true}).isDisabled())
    assert(await loading.page.getByLabel('カテゴリ',{exact:true}).isDisabled());releaseOptions()
    await chooseCategory(loading.page,'1')
  })
  await loading.ctx.close()
  const details = await context(); await load(details.page)
  await check('native picker supports multiple files and subcategory max1 replaces the previous selection', async () => {
    const p=details.page
    await chooseCategory(p,'1')
    await p.getByRole('button',{name:'サブカテゴリ',exact:true}).click()
    await p.getByRole('button',{name:'USBメモリ',exact:true}).click(); await p.getByRole('button',{name:'サブカテゴリ',exact:true}).click()
    await p.getByRole('button',{name:'ワイヤレスイヤホン',exact:true}).click()
    assert.equal(await p.locator('.a01-category input[name=subcategoryId]').count(), 1); assert.match(await p.getByRole('button',{name:'サブカテゴリ',exact:true}).textContent(), /ワイヤレスイヤホン/)
    await p.keyboard.press('Escape');await p.getByLabel('拾得日',{exact:true}).fill('2026-11-04')
    await chooseBuilding(p, '1')
    const picker=await openImagePicker(p);assert(picker.isMultiple());await picker.setFiles([photo('写真'.repeat(25)+'.png'),photo('second.png'),photo('third.png')])
    await p.locator('.lf-image-upload__item').last().waitFor();assert.equal(await imageCount(p),3)
    await p.getByLabel('具体的な場所',{exact:true}).fill('教'.repeat(50))
  })
  await check('temporary API-30 500 blocks the page but retry restores the draft and files',async()=>{
    const p=details.page;details.control.verifyStatus=500;await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await p.getByRole('heading',{name:'ログイン状態を確認できません',exact:true}).waitFor();assert.equal(await form(p).count(),0)
    details.control.verifyStatus=200;await p.getByRole('button',{name:'ログイン状態を再確認',exact:true}).click();await form(p).waitFor()
    assert.equal(await p.getByLabel('具体的な場所',{exact:true}).inputValue(),'教'.repeat(50));assert.equal(await imageCount(p),3)
  })
  for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]])await check(`confirmation ${width}x${height}: no input summary/photos, Figma controls and focus trap`,async()=>{
    const p=details.page;await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready)
    await form(p).getByRole('button',{name:'登録する',exact:true}).click();await dialog(p).waitFor()
    assert.equal(await dialog(p).locator('dl,dt,dd,img').count(),0);assert(!((await dialog(p).textContent()).includes('ワイヤレスイヤホン')))
    const measure=await dialog(p).evaluate(e=>{const r=e.getBoundingClientRect(),f=e.querySelector('footer').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,footer:{x:f.x,y:f.y,w:f.width,h:f.height},overflow:e.scrollWidth>e.clientWidth}})
    assert(measure.x>=0&&measure.y>=0&&measure.x+measure.w<=width&&measure.y+measure.h<=height);assert(!measure.overflow)
    assert(measure.footer.y+measure.footer.h<=measure.y+measure.h)
    if(width>=960){assert.equal(measure.w,885);assert.equal(measure.h,377);assert.deepEqual(await dialog(p).locator('footer button').evaluateAll(ns=>ns.map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height])),[[354,88],[322,88]])}
    const cancel=dialog(p).getByRole('button',{name:'キャンセル',exact:true}),submit=dialog(p).getByRole('button',{name:'登録する',exact:true})
    await cancel.focus();await p.keyboard.press('Tab');assert(await submit.evaluate(e=>e===document.activeElement));await p.keyboard.press('Tab');assert(await cancel.evaluate(e=>e===document.activeElement));await p.keyboard.press('Shift+Tab');assert(await submit.evaluate(e=>e===document.activeElement))
    await p.screenshot({path:path.join(evidence,`confirmation-${width}x${height}.png`),animations:'disabled'});geometry.push({width,height,...measure});await p.keyboard.press('Escape');assert.equal(await dialog(p).count(),0)
  })
  await check('confirmation allocates no photo URLs; close preserves form previews; clear releases all',async()=>{
    const p=details.page,before=await p.evaluate(()=>({...window.__urls,created:window.__urls.created.length,revoked:window.__urls.revoked.length}))
    await form(p).getByRole('button',{name:'登録する',exact:true}).click();await dialog(p).waitFor();assert.equal(await dialog(p).locator('img').count(),0)
    assert.equal(await p.evaluate(()=>window.__urls.created.length),before.created);await dialog(p).getByRole('button',{name:'キャンセル',exact:true}).click();assert.equal(await p.evaluate(()=>window.__urls.revoked.length),before.revoked)
    assert.equal(await imageCount(p),3);await confirmClear(p);await p.waitForFunction(()=>window.__urls.created.length===window.__urls.revoked.length);assert(!(await p.getByRole('switch',{name:'公開設定',exact:true}).isChecked()))
  })
  await details.ctx.close()
  const ended=await context();await load(ended.page);await minimum(ended.page)
  await check('business API-24 401 rechecks API-30 and removes protected data when the session has expired',async()=>{
    ended.control.postStatus=401;ended.control.verifyStatus=401
    await form(ended.page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(ended.page).getByRole('button',{name:'登録する',exact:true}).click()
    await ended.page.waitForURL(origin+'/admin/login');assert.equal(await form(ended.page).count(),0)
  })
  await ended.ctx.close()
  await check('no real/unexpected API, external calls, runtime errors', async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])})
} finally { await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,geometry,apiCalls,posts,unexpected,errors},null,2));await browser.close() }
