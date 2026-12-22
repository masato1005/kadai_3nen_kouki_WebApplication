import { confirmClear, openImagePicker, chooseBuilding } from './a01WheelHelpers.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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
const results = [], unexpected = [], errors = [], apiCalls = [], posts = []
const buffer = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
const photoHash = value => createHash('sha256').update(value).digest('hex')
const photo = name => ({ name, mimeType: 'image/png', buffer })
async function check(name, action) { try { await action(); results.push({ name, pass: true }); console.log('PASS',name) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
async function context({ guest = false, touch = false, instant = '2026-11-05T00:15:00Z', timezoneId = 'America/Los_Angeles' } = {}) {
  const control = { guest, optionsError: false, csrfError: false, postStatus: 201, postDelay: 0, verifyDelay: 0 }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: touch, timezoneId, serviceWorkers: 'block' })
  await ctx.addInitScript(({ guest, instant }) => {
    if (!guest) localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.parse(instant), locked: false, pendingLogout: false }))
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    window.__urls = { created: [], revoked: [] }
    URL.createObjectURL = value => { const url = create(value); window.__urls.created.push(url); return url }
    URL.revokeObjectURL = value => { window.__urls.revoked.push(value); revoke(value) }
  }, { guest, instant })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.pathname.startsWith('/api/')) {
      apiCalls.push({ method: req.method(), path: url.pathname })
      const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
      if (url.pathname === '/api/items/options') { if(control.optionsGate)await control.optionsGate;return control.optionsError ? json({ message: 'SECRET_OPTIONS_ERROR' }, 500) : json(options) }
      if (url.pathname === '/api/admin/found-items/photo-suggestions') {
        assert.equal(req.method(), 'POST')
        assert.equal(req.headers()['x-test-csrf'], 'test-csrf')
        const body = await new Request(url, { method: 'POST', headers: req.headers(), body: req.postDataBuffer() }).formData()
        assert.deepEqual([...body.keys()], ['image'])
        if (control.analysis) return control.analysis(route, body.get('image'))
        return json({}, 503)
      }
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
        captured.imageHashes = await Promise.all(body.getAll('images').map(async file => photoHash(Buffer.from(await file.arrayBuffer()))))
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
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(instant)); page.on('pageerror', e => errors.push(e.message)); return { ctx, page, control }
}
async function load(page) { await page.goto(origin + '/admin/register'); await page.getByRole('form', { name: '拾得物新規登録' }).waitFor(); await page.getByLabel('カテゴリ', { exact: true }).waitFor({ state: 'visible' }); await page.locator('.a01-category button:not(:disabled)').first().waitFor() }
async function choosePhoto(page, name = 'photo.png') {
  const picker = await openImagePicker(page)
  await picker.setFiles(photo(name)); await page.locator('.lf-image-upload img[src^="blob:"]').first().waitFor()
}

const form = page => page.getByRole('form', { name: '拾得物新規登録' })
const dialog = page => page.locator('dialog.a01-confirm-dialog[open]')

async function chooseCategory(page,id) {
  const button=page.getByLabel('カテゴリ',{exact:true}); if(await button.getAttribute('aria-expanded')!=='true')await button.click();
  await page.getByRole('group',{name:'カテゴリの候補',exact:true}).getByRole('button',{name:options.categories.find(row=>String(row.id)===String(id)).name,exact:true}).click();
  await page.keyboard.press('Escape');
}

const count=async page=>Number((await page.locator('.lf-image-upload > .lf-admin-hint').textContent()).match(/^(\d+)/)[1])
const current=page=>page.locator('.lf-image-upload img[src^="blob:"]')
const nativeInput=page=>page.locator('.lf-image-upload input[type=file]')
async function deleteCurrent(page){
 await page.getByRole('button',{name:/^\d+枚目の画像を削除$/}).click();await page.getByRole('dialog',{name:'画像を削除しますか？',exact:true}).getByRole('button',{name:'削除する',exact:true}).click()
}
const fixtures=[]

const spinner = page => page.getByRole('status').filter({ hasText: '写真を解析中…' })
const analysed = page => page.getByText('写真の解析が終わりました。登録内容をご確認ください。')
const suggestion = { categoryId: 1, subcategoryId: 12, colorIds: [1, 2] }
const analysisCalls = () => apiCalls.filter(row => row.path.endsWith('/photo-suggestions')).length
const aiButton = page => page.getByRole('button', { name: '自動で入力する', exact: true })
const analysisDialog = page => page.getByRole('dialog', { name: '写真から自動入力しますか？', exact: true })

async function confirmAnalysis(page) {
  await aiButton(page).click()
  await analysisDialog(page).getByRole('button', { name: '自動入力を開始', exact: true }).click()
}
const photoHint = page => page.getByText('※個人情報が写っている場合は自動入力ではなく手入力してください', { exact: true })

function gateAnalysis(control, responses = {}) {
  const requests = []
  control.analysis = async (route, file) => {
    const result = responses[file.name] ?? suggestion
    const hash = photoHash(Buffer.from(await file.arrayBuffer()))
    await new Promise(resolve => requests.push({ name: file.name, hash, resolve }))
    await route.fulfill({ json: result })
  }
  return {
    requests,
    async expectNames(names) {
      const deadline = Date.now() + 5000
      while (requests.length < names.length && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 15))
      assert.deepEqual(requests.map(entry => entry.name), names)
    },
  }
}

async function geometry(page) {
  return page.locator('.a01-form, .a01-classification, .a01-dates').evaluateAll(nodes => nodes.map(node => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return { x: x + scrollX, y: y + scrollY, width, height }
  }))
}

try {
 for (const width of [1440, 1376, 768]) {
   await check(`A-01 only the selected photo count is bold at ${width}px`, async () => {
     const { ctx, page } = await context()
     try {
       await page.setViewportSize({ width, height: 1032 })
       await load(page)
       const hint = page.locator('.lf-image-upload > .lf-admin-hint')

       for (let photos = 0; photos <= 3; photos++) {
         if (photos) await choosePhoto(page, `count-${photos}.png`)
         assert(await hint.isVisible())
         assert.deepEqual(await hint.locator('strong').allTextContents(), [`${photos}枚`])
         assert.equal(
           (await hint.textContent()).replace(/\s/g, ''),
           `${photos}枚選択中（最大3枚）・写真が1枚以上必要です`,
         )
         assert(await hint.evaluate(node => node.scrollWidth <= node.clientWidth
           && Number(getComputedStyle(node).fontWeight) === 400
           && Number(getComputedStyle(node.querySelector('strong')).fontWeight) >= 700))
       }
     } finally {
       await ctx.close()
     }
   })
 }

 for (const width of [1440, 768]) {
   await check(`Photo upload spacing holds for 0–3 photos at ${width}px`, async () => {
     const { ctx, page } = await context()
     await page.setViewportSize({ width, height: 900 })
     await load(page)

     const add = page.getByRole('button', { name: '画像を追加する', exact: true })
     const hint = page.locator('.lf-image-upload > .lf-admin-hint')
     const gaps = []
     for (let photos = 0; photos <= 3; photos++) {
       if (photos > 0) await choosePhoto(page, `spacing-${photos}.png`)
       assert.equal(await count(page), photos)
       assert(await hint.isVisible())
       if (photos === 0) assert.match(await hint.textContent(), /写真が1枚以上必要です/)
       const hintBox = await hint.boundingBox()
       const aiBox = await aiButton(page).boundingBox()
       const gap = aiBox.y - hintBox.y - hintBox.height
       assert(gap >= 16 && gap <= 24, `Unexpected hint-to-button gap: ${gap}px`)
       const addBox = await add.boundingBox()
       assert(aiBox.y - addBox.y - addBox.height >= 16)
       if (photos > 0) {
         const replaceBox = await page.getByRole('button', { name: /^\d+枚目を差し替え$/ }).boundingBox()
         assert(aiBox.y - replaceBox.y - replaceBox.height >= 16)
       }
       assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
       gaps.push(gap)
     }
     console.log(`  Hint-to-button gaps (0–3 photos): ${gaps.join(', ')}px`)
     await ctx.close()
   })

   await check(`AI confirmation matches registration and requires consent at ${width}px`, async () => {
     const { ctx, page, control } = await context()
     await page.setViewportSize({ width, height: 900 })
     await load(page)
     await choosePhoto(page, 'consent.png')
     assert.equal(await page.getByText('1枚目のプレビューを確認してから押してください。', { exact: true }).count(), 0)
     const hint = photoHint(page)
     assert(await hint.isVisible())
     assert.deepEqual(await hint.locator('strong').allTextContents(), ['個人情報が写っている場合'])
     assert(await hint.evaluate(node => node.scrollWidth <= node.clientWidth
       && node.getBoundingClientRect().top >= node.previousElementSibling.getBoundingClientRect().bottom))
     await chooseCategory(page, '1')
     await chooseBuilding(page, '1')
     const place = page.getByLabel('具体的な場所', { exact: true })
     await place.fill('入力を保持')
     await page.getByRole('switch', { name: '公開設定', exact: true }).check()
     const measure = modal => modal.evaluate(node => ({
       width: node.offsetWidth,
       padding: getComputedStyle(node).padding,
       font: getComputedStyle(node.querySelector('.lf-modal__body')).fontSize,
       buttons: [...node.querySelectorAll('.lf-modal__actions button')].map(button => ({
         height: button.offsetHeight, color: getComputedStyle(button).backgroundColor,
       })),
     }))
     await form(page).getByRole('button', { name: '登録する', exact: true }).click()
     const registrationStyle = await measure(dialog(page))
     await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).click()

     const first = analysisCalls()
     const gate = gateAnalysis(control)
     const modal = analysisDialog(page)
     await aiButton(page).click()
     await modal.waitFor()
     assert(await modal.getByText('先頭の写真1枚を外部AI（Google Gemini）に送信し、カテゴリ・サブカテゴリ・色の候補を入力します。', { exact: true }).isVisible())
     const privacy = modal.getByText('※氏名・学籍番号・学生証などの個人情報が写っている場合は、キャンセルして手入力してください。', { exact: true })
     assert(await privacy.isVisible())
     assert.deepEqual(await privacy.locator('strong').allTextContents(), ['個人情報が写っている場合'])
     const spacing = await privacy.evaluate(paragraph => ({
       gap: paragraph.getBoundingClientRect().top - paragraph.previousElementSibling.getBoundingClientRect().bottom,
       smallerThanBody: parseFloat(getComputedStyle(paragraph).fontSize) < parseFloat(getComputedStyle(paragraph.previousElementSibling).fontSize),
       paragraphsFit: [...paragraph.parentElement.querySelectorAll('p')].every(p => p.scrollWidth <= p.clientWidth),
     }))
     assert.deepEqual(spacing, { gap: 8, smallerThanBody: true, paragraphsFit: true })
     assert.deepEqual(await measure(modal), registrationStyle)
     assert.equal(analysisCalls(), first)
     await modal.screenshot({ path: path.join(evidence, `photo-ai-confirm-${width}.png`) })
     await modal.getByRole('button', { name: 'キャンセル', exact: true }).click()
     await modal.waitFor({ state: 'hidden' })
     await aiButton(page).click()
     await modal.waitFor()
     await page.keyboard.press('Escape')
     await modal.waitFor({ state: 'hidden' })
     assert.equal(analysisCalls(), first)
     assert.equal(await count(page), 1)
     assert.equal(await place.inputValue(), '入力を保持')
     assert.equal(await page.locator('input[name=categoryId]').inputValue(), '1')

     await aiButton(page).click()
     const start = modal.getByRole('button', { name: '自動入力を開始', exact: true })
     await start.evaluate(button => { button.click(); button.click() })
     await modal.waitFor({ state: 'hidden' })
     await gate.expectNames(['consent.png'])
     gate.requests[0].resolve()
     await analysed(page).waitFor()
     assert.equal(analysisCalls(), first + 1)
     await ctx.close()
   })
 }
 await check('AI click sends only the first photo; API24 receives all three original files', async () => {
   const { ctx, page, control } = await context()
   await load(page)
   const source = await fs.readFile(new URL('../src/pages/dev/assets/figma-mouse.png', import.meta.url))
   assert.equal(await photoHint(page).isVisible(), true)
   assert.equal(await aiButton(page).isDisabled(), true)
   const before = posts.length
   const calls = analysisCalls()
   const gate = gateAnalysis(control)
   const picker = await openImagePicker(page)
   await picker.setFiles({ name: 'mouse.png', mimeType: 'image/png', buffer: source })
   await choosePhoto(page, 'second.png')
   await choosePhoto(page, 'third.png')
   assert.equal(analysisCalls() - calls, 0)
   assert.equal(await spinner(page).count(), 0)
   // The last-added photo is showing. The explicitly requested analysis still sends only photo 1.
   await confirmAnalysis(page)
   await gate.expectNames(['mouse.png'])
   assert.equal(gate.requests[0].hash, photoHash(source))
   assert.equal(await aiButton(page).isDisabled(), true)
   assert.equal(analysisCalls() - calls, 1)
   await spinner(page).waitFor()
   assert.equal(await spinner(page).locator('.app-button__spinner').isVisible(), true)
   gate.requests[0].resolve()
   await analysed(page).waitFor()
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '1')
   assert.equal(await page.locator('input[name=subcategoryId]').inputValue(), '12')
   await spinner(page).waitFor({ state: 'hidden' })
   await page.getByRole('button', { name: '色', exact: true }).click()
   await page.getByRole('checkbox', { name: '白', exact: true }).uncheck()
   await page.keyboard.press('Escape')
   await chooseBuilding(page, '1')
   await form(page).getByRole('button', { name: '登録する', exact: true }).click()
   assert.equal(posts.length, before)
   await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
   await page.getByRole('dialog', { name: '拾得物を登録しました', exact: true }).waitFor()
   assert.equal(analysisCalls() - calls, 1)
   assert.equal(posts.length, before + 1)
   assert.deepEqual(posts.at(-1).data, {
     categoryId: 1, subcategoryId: 12, colorIds: [1], foundDay: '2026-11-05', foundTimeSlot: 9,
     buildingId: 1, floorId: null, foundPlace: null, isPublic: false,
   })
   assert.deepEqual(posts.at(-1).images, [
     { name: 'mouse.png', size: source.length, type: 'image/png' },
     { name: 'second.png', size: buffer.length, type: 'image/png' },
     { name: 'third.png', size: buffer.length, type: 'image/png' },
   ])
   assert.deepEqual(posts.at(-1).imageHashes, [photoHash(source), photoHash(buffer), photoHash(buffer)])
   await ctx.close()
 })

 await check('adding, replacing or deleting photos requires a fresh explicit AI click to analyze', async () => {
   const { ctx, page, control } = await context()
   await load(page)
   const calls = analysisCalls()
   const gate = gateAnalysis(control, {
     'old.png': { categoryId: 2, subcategoryId: 21, colorIds: [4] },
     'second.png': { categoryId: 2, subcategoryId: 21, colorIds: [3] },
   })
   const previousPhoto = () => page.getByRole('button', { name: '前の画像', exact: true }).click()
   const keepFirst = () => assert.equal(analysisCalls() - calls, 1)
   await choosePhoto(page, 'old.png')
   await confirmAnalysis(page)
   await gate.expectNames(['old.png'])
   await choosePhoto(page, 'second-old.png')
   let picker = await openImagePicker(page, { name: '2枚目を差し替え' })
   await picker.setFiles(photo('second.png'))
   keepFirst()
   await choosePhoto(page, 'third-old.png')
   picker = await openImagePicker(page, { name: '3枚目を差し替え' })
   await picker.setFiles(photo('third.png'))
   await deleteCurrent(page)
   keepFirst()
   await deleteCurrent(page)
   keepFirst()
   await choosePhoto(page, 'second.png')
   await previousPhoto()
   picker = await openImagePicker(page, { name: '1枚目を差し替え' })
   await picker.setFiles(photo('replacement.png'))
   await spinner(page).waitFor({ state: 'hidden' })
   keepFirst()
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '')
   await confirmAnalysis(page)
   await gate.expectNames(['old.png', 'replacement.png'])
   gate.requests[1].resolve()
   await analysed(page).waitFor()
   gate.requests[0].resolve()
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '1')
   await deleteCurrent(page)
   await analysed(page).waitFor({ state: 'hidden' })
   assert.equal(analysisCalls() - calls, 2)
   await confirmAnalysis(page)
   await gate.expectNames(['old.png', 'replacement.png', 'second.png'])
   gate.requests[2].resolve()
   await analysed(page).waitFor()
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '2')
   assert.equal(await page.locator('input[name=subcategoryId]').inputValue(), '21')
   assert.equal(analysisCalls() - calls, 3)
   await ctx.close()
 })

 await check('manual category, subcategory and color win; all-deleted and cleared photos cannot fill fields', async () => {
   const { ctx, page, control } = await context()
   await load(page)
   const calls = analysisCalls()
   const gate = gateAnalysis(control)
   await choosePhoto(page, 'manual.png')
   await confirmAnalysis(page)
   await gate.expectNames(['manual.png'])
   await spinner(page).waitFor()
   await chooseCategory(page, '1')
   await page.getByRole('button', { name: 'サブカテゴリ', exact: true }).click()
   await page.getByRole('button', { name: 'USBメモリ', exact: true }).click()
   await page.keyboard.press('Escape')
   await page.getByRole('button', { name: '色', exact: true }).click()
   await page.getByRole('checkbox', { name: '青', exact: true }).check()
   await page.keyboard.press('Escape')
   gate.requests[0].resolve()
   await analysed(page).waitFor()
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '1')
   assert.equal(await page.locator('input[name=subcategoryId]').inputValue(), '11')
   assert.match(await page.getByRole('button', { name: '色', exact: true }).textContent(), /青/)
   await confirmClear(page)
   await choosePhoto(page, 'deleted.png')
   await confirmAnalysis(page)
   await gate.expectNames(['manual.png', 'deleted.png'])
   await deleteCurrent(page)
   gate.requests[1].resolve()
   await spinner(page).waitFor({ state: 'hidden' })
   assert.equal(await count(page), 0)
   await choosePhoto(page, 'cleared.png')
   await confirmAnalysis(page)
   await gate.expectNames(['manual.png', 'deleted.png', 'cleared.png'])
   await confirmClear(page)
   gate.requests[2].resolve()
   await spinner(page).waitFor({ state: 'hidden' })
   assert.equal(await count(page), 0)
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '')
   assert.equal(analysisCalls() - calls, 3)
   await ctx.close()
 })

 async function statusAppearance(locator) {
   return locator.evaluate(node => {
     const range = document.createRange()
     range.selectNodeContents(node)
     const { x, y } = range.getBoundingClientRect()
     const { color, fontWeight, fontSize } = getComputedStyle(node)
     return { x: x + scrollX, y: y + scrollY, color, fontWeight, fontSize }
   })
 }
 async function classificationAppearance(page) {
   return page.locator('.a01-classification button.lf-form-control').evaluateAll(nodes => nodes.map(node => {
     const { backgroundColor, borderColor, opacity } = getComputedStyle(node)
     return { backgroundColor, borderColor, opacity, disabled: node.disabled }
   }))
 }

 for (const [width, height] of [[1920, 1080], [1440, 900], [1024, 768], [768, 1024], [390, 844], [360, 800]]) {
   await check(`shared A-01 status position, theme, focus and stable form at ${width}px`, async () => {
     const { ctx, page, control } = await context()
     await page.setViewportSize({ width, height })
     let releaseOptions
     control.optionsGate = new Promise(resolve => { releaseOptions = resolve })
     await page.goto(origin + '/admin/register')
     const optionsMessage = page.getByText('選択肢を読み込み中です', { exact: true })
     await optionsMessage.waitFor()
     await page.evaluate(() => document.fonts.ready)
     const optionsAppearance = await statusAppearance(optionsMessage)
     assert.equal(optionsAppearance.color, 'rgb(221, 107, 32)')
     assert.equal(optionsAppearance.fontWeight, '700')
     const optionsGeometry = await geometry(page)
     releaseOptions()
     await optionsMessage.waitFor({ state: 'hidden' })
     assert.deepEqual(await geometry(page), optionsGeometry)

     const untinted = await classificationAppearance(page)
     const gate = gateAnalysis(control)
     await choosePhoto(page, 'layout.png')
     const buttonStyle = button => button.evaluate(node => {
       const { color, backgroundColor, borderRadius, fontWeight, fontSize } = getComputedStyle(node)
       return { color, backgroundColor, borderRadius, fontWeight, fontSize, height: node.offsetHeight }
     })
     const ai = aiButton(page)
     const register = form(page).getByRole('button', { name: '登録する', exact: true })
     const input = page.getByLabel('カテゴリ', { exact: true })
     const { height: aiHeight, fontSize, ...aiDesign } = await buttonStyle(ai)
     const { height: registerHeight, fontSize: registerFont, ...registerDesign } = await buttonStyle(register)
     assert.deepEqual(aiDesign, registerDesign)
     assert.equal(aiHeight, await input.evaluate(node => node.offsetHeight))
     assert.equal(fontSize, await input.evaluate(node => getComputedStyle(node).fontSize))
     assert(aiHeight <= registerHeight)
     assert(parseFloat(fontSize) < parseFloat(registerFont))
     const fit = await ai.evaluate(node => {
       const column = node.closest('.a01-image-area')
       const label = node.querySelector('.app-button__label')
       return {
         button: node.offsetWidth, column: column.clientWidth,
         oneLine: label.offsetHeight === parseFloat(getComputedStyle(label).lineHeight),
       }
     })
     assert.equal(fit.button, fit.column)
     assert(fit.oneLine)
     fixtures.push({ width, aiButton: { width: fit.button, ...await buttonStyle(ai) } })
     if (width === 1440 || width === 768 || width === 390) {
       await page.locator('.a01-image-area').screenshot({ path: path.join(evidence, `ai-button-${width}.png`) })
     }
     await confirmAnalysis(page)
     await gate.expectNames(['layout.png'])
     await spinner(page).waitFor()
     assert.deepEqual(await statusAppearance(spinner(page).getByText('写真を解析中…')), optionsAppearance)
     const loading = await geometry(page)
     assert.equal(await photoHint(page).isVisible(), true)
     assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
     assert.deepEqual(loading.slice(1), optionsGeometry.slice(1))
     const tinted = await classificationAppearance(page)
     assert.equal(tinted.length, 3)
     for (const [index, appearance] of tinted.entries()) {
       assert.notEqual(appearance.backgroundColor, untinted[index].backgroundColor)
       assert.notEqual(appearance.borderColor, untinted[index].borderColor)
       assert.equal(appearance.opacity, '1')
       assert.equal(appearance.disabled, false)
     }
     const category = page.getByLabel('カテゴリ', { exact: true })
     await page.keyboard.press('Tab')
     await category.focus()
     const focus = await category.evaluate(node => {
       const { outlineColor, outlineWidth, borderColor } = getComputedStyle(node)
       return { outlineColor, outlineWidth, borderColor, focusVisible: node.matches(':focus-visible') }
     })
     assert.equal(focus.focusVisible, true)
     assert.equal(focus.outlineColor, 'rgb(221, 107, 32)')
     assert.equal(focus.outlineWidth, '3px')
     assert.equal(focus.borderColor, 'rgb(221, 107, 32)')
     await category.blur()
     await page.screenshot({ path: path.join(evidence, `analysis-loading-${width}.png`), fullPage: true })
     gate.requests[0].resolve()
     await analysed(page).waitFor()
     assert.deepEqual(await statusAppearance(analysed(page)), optionsAppearance)
     assert.deepEqual(await geometry(page), loading)
     assert.deepEqual(await classificationAppearance(page), untinted)
     await page.screenshot({ path: path.join(evidence, `analysis-success-${width}.png`), fullPage: true })

     let releaseFailure
     const failure = new Promise(resolve => { releaseFailure = resolve })
     control.analysis = async route => {
       await failure
       await route.fulfill({ status: 503, json: {} })
     }
     const request = page.waitForRequest(req => new URL(req.url()).pathname.endsWith('/photo-suggestions'))
     const picker = await openImagePicker(page, { name: '1枚目を差し替え' })
     await picker.setFiles(photo('failure.png'))
     await analysed(page).waitFor({ state: 'hidden' })
     await confirmAnalysis(page)
     await request
     await spinner(page).waitFor()
     assert.equal(await analysed(page).count(), 0)
     releaseFailure()
     const error = page.getByRole('alert').filter({ hasText: '写真を解析できませんでした。手入力で登録できます。' })
     await error.waitFor()
     assert.equal(await error.evaluate(node => getComputedStyle(node).color), 'rgb(229, 62, 62)')
     assert.deepEqual(await geometry(page), loading)
     assert.deepEqual(await classificationAppearance(page), untinted)
     await confirmClear(page)
     assert.equal(await page.locator('.a01-form-status').textContent(), '')
     assert.deepEqual((await geometry(page)).slice(1), optionsGeometry.slice(1))
     await ctx.close()
   })
 }
 await check('timed-out analysis preserves manual fields and the selected photo for registration', async () => {
   const { ctx, page, control } = await context()
   await page.clock.install({ time: new Date('2026-11-05T00:15:00Z') })
   await load(page)
   let release
   control.analysis = async route => {
     await new Promise(resolve => { release = resolve })
     await route.fulfill({ json: suggestion })
   }
   const starting = page.waitForRequest(req => new URL(req.url()).pathname.endsWith('/photo-suggestions'))
   await choosePhoto(page)
   await confirmAnalysis(page)
   await starting
   await spinner(page).waitFor()
   await chooseCategory(page, '2')
   await chooseBuilding(page, '1')
   await page.clock.fastForward(15_100)
   await page.getByText('写真を解析できませんでした。手入力で登録できます。').waitFor()
   await spinner(page).waitFor({ state: 'hidden' })
   assert.equal(await page.locator('input[name=categoryId]').inputValue(), '2')
   assert.equal(await count(page), 1)
   const before = posts.length
   await form(page).getByRole('button', { name: '登録する', exact: true }).click()
   assert.equal(posts.length, before)
   await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
   await page.getByRole('dialog', { name: '拾得物を登録しました', exact: true }).waitFor()
   assert.equal(posts.length, before + 1)
   assert.equal(posts.at(-1).data.categoryId, 2)
   release()
   await ctx.close()
 })
 await check('registration failure after analysis failure retains form and can be retried', async () => {
   const { ctx, page, control } = await context()
   await load(page)
   await chooseCategory(page, '2')
   await chooseBuilding(page, '1')
   await choosePhoto(page, 'manual-register.png')
   await confirmAnalysis(page)
   await page.getByText('写真を解析できませんでした。手入力で登録できます。').waitFor()
   const before = posts.length
   control.postStatus = 500
   await form(page).getByRole('button', { name: '登録する', exact: true }).click()
   await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
   await dialog(page).getByRole('alert').waitFor()
   assert.doesNotMatch(await dialog(page).getByRole('alert').textContent(), /SECRET_DB_ERROR/)
   assert.equal(posts.length, before + 1)
   assert.equal(await page.getByRole('dialog', { name: '拾得物を登録しました', exact: true }).count(), 0)
   control.postStatus = 201
   await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
   await page.getByRole('dialog', { name: '拾得物を登録しました', exact: true }).waitFor()
   assert.equal(posts.length, before + 2)
   assert.deepEqual(posts.at(-1), { ...posts.at(-2), contentType: posts.at(-1).contentType })
   await ctx.close()
 })

 const{ctx,page}=await context();await load(page);
 await check('button directly raises native filechooser with image/*, multiple, no capture or custom chooser DOM',async()=>{
  await page.evaluate(()=>{window.__nativeActivation=[];document.addEventListener('click',event=>{if(event.target instanceof HTMLInputElement&&event.target.type==='file')window.__nativeActivation.push(navigator.userActivation.isActive)},true)});
  const calls=apiCalls.length,picker=await openImagePicker(page);assert(picker.isMultiple());assert.equal(await nativeInput(page).count(),1);assert.equal(await nativeInput(page).getAttribute('capture'),null);assert.equal(await page.locator('dialog[open], .lf-image-source-popover').count(),0);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');assert.equal(await page.evaluate(()=>window.__nativeActivation.at(-1)),true);assert.equal(apiCalls.length,calls);await picker.setFiles([]);assert.equal(await count(page),0)
 });
 await check('multiple images append once and carousel shows one image with working arrows',async()=>{
  const picker=await openImagePicker(page);await picker.setFiles([photo('first.png'),photo('second.png'),photo('third.png')]);assert.equal(await count(page),3);assert.equal(await current(page).count(),1);assert.equal(await page.locator('.lf-image-upload__item').count(),1);assert.match(await page.locator('.lf-image-viewer__navigation').textContent(),/1 \/ 3/);const first=await current(page).getAttribute('src');await page.getByRole('button',{name:'次の画像',exact:true}).click();assert.match(await page.locator('.lf-image-viewer__navigation').textContent(),/2 \/ 3/);assert.notEqual(await current(page).getAttribute('src'),first);await page.getByRole('button',{name:'前の画像',exact:true}).click();assert.equal(await current(page).getAttribute('src'),first)
 });
 await check('native empty/cancel events retain photos, active image and object URLs',async()=>{
  const src=await current(page).getAttribute('src'),urls=await page.evaluate(()=>structuredClone(window.__urls)),picker=await openImagePicker(page,{name:'1枚目を差し替え'});await picker.setFiles([]);await nativeInput(page).dispatchEvent('cancel');assert.equal(await count(page),3);assert.equal(await current(page).getAttribute('src'),src);assert.deepEqual(await page.evaluate(()=>window.__urls),urls)
 });
 await check('D-07 max3 disables additional selection; removing permits a new photo',async()=>{
  assert(await page.getByRole('button',{name:'画像を追加する',exact:true}).isDisabled());await deleteCurrent(page);assert.equal(await count(page),2);await choosePhoto(page,'first.png');assert.equal(await count(page),3);assert.match(await page.locator('.lf-image-viewer__navigation').textContent(),/3 \/ 3/)
 });
 await check('replacement opens directly as single-select; cancel preserves and replace retains image count',async()=>{
  const before=await current(page).getAttribute('src');let picker=await openImagePicker(page,{name:'3枚目を差し替え'});assert(!picker.isMultiple());await picker.setFiles([]);assert.equal(await count(page),3);assert.equal(await current(page).getAttribute('src'),before);picker=await openImagePicker(page,{name:'3枚目を差し替え'});assert(!picker.isMultiple());await picker.setFiles(photo('replacement.png'));assert.equal(await count(page),3);assert.notEqual(await current(page).getAttribute('src'),before)
 });
 await check('existing file validation rejects non-image input without deleting selected photos',async()=>{
  const before=await current(page).getAttribute('src'),picker=await openImagePicker(page,{name:'3枚目を差し替え'});await picker.setFiles({name:'not-image.txt',mimeType:'text/plain',buffer:Buffer.from('fixture only')});await page.locator('.lf-image-upload').getByRole('alert').waitFor();assert.match(await page.locator('.lf-image-upload').getByRole('alert').textContent(),/対応していない画像形式/);assert.equal(await count(page),3);assert.equal(await current(page).getAttribute('src'),before);const valid=await openImagePicker(page,{name:'3枚目を差し替え'});await valid.setFiles(photo('valid.png'));assert.equal(await count(page),3);assert.equal(await page.locator('.lf-image-upload').getByRole('alert').count(),0)
 });
 await check('deletion and clear confirmation still release object URLs and empty the carousel',async()=>{
  await deleteCurrent(page);assert.equal(await count(page),2);assert.match(await page.locator('.lf-image-viewer__navigation').textContent(),/2 \/ 2/);await confirmClear(page);assert.equal(await count(page),0);assert.equal(await current(page).count(),0);await page.waitForFunction(()=>window.__urls.created.length===window.__urls.revoked.length)
 });await ctx.close();
 await check('zero-photo validation still blocks confirmation and native addition clears only the photo error',async()=>{
  const{ctx,page}=await context();await load(page);await chooseCategory(page,'1');await chooseBuilding(page, '1');await form(page).getByRole('button',{name:'登録する',exact:true}).click();assert.equal(await dialog(page).count(),0);assert.match(await page.locator('.lf-image-upload').getByRole('alert').textContent(),/写真を1枚以上/);await choosePhoto(page);assert.equal(await page.locator('.lf-image-upload').getByRole('alert').count(),0);await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).waitFor();await ctx.close()
 });
 await check('manual registration with photos never calls AI, including after a replacement', async () => {
   const { ctx, page } = await context()
   await load(page)
   const start = posts.length
   const analyses = analysisCalls()
   await chooseCategory(page, '1')
   await chooseBuilding(page, '1')
   await choosePhoto(page, 'original.png')
   const picker = await openImagePicker(page, { name: '1枚目を差し替え' })
   await picker.setFiles(photo('replacement-manual.png'))
   await choosePhoto(page, 'two.png')
   assert.equal(analysisCalls(), analyses)
   assert.equal(await spinner(page).count(), 0)
   assert.equal(posts.length, start)
   const urls = await page.evaluate(() => structuredClone(window.__urls))
   await form(page).getByRole('button', { name: '登録する', exact: true }).click()
   await dialog(page).getByRole('button', { name: 'キャンセル', exact: true }).click()
   assert.equal(await count(page), 2)
   assert.deepEqual(await page.evaluate(() => window.__urls), urls)
   await form(page).getByRole('button', { name: '登録する', exact: true }).click()
   await dialog(page).getByRole('button', { name: '登録する', exact: true }).click()
   await page.getByRole('dialog', { name: '拾得物を登録しました', exact: true }).waitFor()
   assert.equal(posts.length, start + 1)
   const post = posts.at(-1)
   assert.match(post.contentType, /multipart\/form-data; boundary=/)
   assert.equal(post.dataType, 'application/json')
   assert.deepEqual(post.images, [
     { name: 'replacement-manual.png', size: buffer.length, type: 'image/png' },
     { name: 'two.png', size: buffer.length, type: 'image/png' },
   ])
   assert.equal(post.data.categoryId, 1)
   assert.equal(post.data.foundDay, '2026-11-05')
   assert.equal(post.data.foundTimeSlot, 9)
   assert.equal(analysisCalls(), analyses)
   await ctx.close()
 })
 for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]])await check(`native picker ${width}x${height}: direct touch/mouse/keyboard, image-area design and cancel`,async()=>{
  const{ctx,page}=await context({touch:width<=1280});await page.setViewportSize({width,height});await load(page);await page.evaluate(()=>document.fonts.ready);await page.locator('.lf-image-upload').scrollIntoViewIfNeeded();await page.mouse.move(0,0);await page.evaluate(()=>document.activeElement?.blur());const area=page.locator('.lf-image-upload');await area.screenshot({path:path.join(evidence,`empty-area-${width}.png`)});const areaRect=await area.boundingBox(),scroll=await page.evaluate(()=>scrollY);fixtures.push({width,height,area:areaRect,scrollY:scroll});await page.screenshot({path:path.join(evidence,`empty-form-${width}.png`),fullPage:true});
  let picker=await openImagePicker(page,{touch:width<=1280});await picker.setFiles([]);const event=page.waitForEvent('filechooser');await page.getByRole('button',{name:'画像エリアから追加',exact:true}).focus();await page.keyboard.press('Enter');picker=await event;assert.equal(await picker.element().getAttribute('capture'),null);await picker.setFiles([photo('a.png'),photo('b.png')]);assert.equal(await count(page),2);assert.equal(await current(page).count(),1);await page.getByRole('button',{name:'次の画像',exact:true})[width<=1280?'tap':'click']();assert.match(await page.locator('.lf-image-viewer__navigation').textContent(),/2 \/ 2/);await area.screenshot({path:path.join(evidence,`selected-area-${width}.png`)});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close()
 });
 await check('development /dev/a01 directly opens native input without any API traffic',async()=>{
  const{ctx,page}=await context({touch:true});await page.setViewportSize({width:390,height:844});const before=apiCalls.length;await page.goto(origin+'/dev/a01');await form(page).waitFor();const picker=await openImagePicker(page,{touch:true});await picker.setFiles([photo('preview1.png'),photo('preview2.png')]);assert.equal(await count(page),2);assert.equal(apiCalls.length,before);await ctx.close()
 });
 await check('loading disables native picker without opening chooser or changing photos',async()=>{
  const{ctx,page}=await context();await page.goto(origin+'/dev/a01');await form(page).waitFor();let opened=0;page.on('filechooser',()=>opened++);await page.getByLabel('確認する応答').selectOption('loading');assert(await page.getByRole('button',{name:'画像を追加する',exact:true}).isDisabled());await page.locator('.lf-image-upload .lf-image-action').last().evaluate(e=>e.click());await page.waitForTimeout(100);assert.equal(opened,0);await ctx.close()
 });
 const main=await(await fetch(origin+'/src/main.tsx')).text();const dep=name=>main.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/'+name+'\\.js\\?v=[^"\']+)'))[1];
 for(const presentation of['dialog','actionSheet','popover'])await check(`shared ImageUpload existing opt-in ${presentation} stays compatible outside A-01`,async()=>{
  const{ctx,page}=await context();const fixture=`<!doctype html><html><head><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body><div id="root"></div><script type="module">import React from '${dep('react')}';import ReactDOM from '${dep('react-dom_client')}';import {ImageUpload} from '/src/components/admin/ImageUpload.tsx';import '/src/styles/tokens.css';import '/src/styles/themes.css';const h=React.createElement;function F(){const[images,setImages]=React.useState([]);return h(ImageUpload,{value:images,onChange:setImages,chooseSource:true,sourcePresentation:${JSON.stringify(presentation)},theme:'admin'})}ReactDOM.createRoot(document.getElementById('root')).render(h(F));</script></body></html>`;
  await ctx.route('**/__native_photo_shared__',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fixture}));await page.goto(origin+'/__native_photo_shared__');await page.getByRole('button',{name:'画像を追加する',exact:true}).click();const d=page.getByRole('dialog',{name:'写真の追加方法',exact:true});await d.waitFor();let event=page.waitForEvent('filechooser');await d.getByRole('button',{name:presentation==='dialog'?'カメラ起動':'カメラを起動する',exact:true}).click();let picker=await event;assert.equal(await picker.element().getAttribute('capture'),'environment');assert(!picker.isMultiple());await picker.setFiles([]);await page.getByRole('button',{name:'画像を追加する',exact:true}).click();await d.waitFor();event=page.waitForEvent('filechooser');await d.getByRole('button',{name:presentation==='dialog'?'アルバムから追加':'アルバムから画像を選択',exact:true}).click();picker=await event;assert.equal(await picker.element().getAttribute('capture'),null);assert(picker.isMultiple());await picker.setFiles(photo('compatibility.png'));await page.locator('.lf-image-upload__item').waitFor();await ctx.close()
 });
 await check('no real/unexpected API, external requests or runtime errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,fixtures,apiCalls,posts,unexpected,errors},null,2));await browser.close()}
