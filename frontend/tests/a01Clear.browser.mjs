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
const results = [], unexpected = [], errors = [], apiCalls = [], posts = []
const buffer = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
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
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(instant)); page.on('pageerror', e => errors.push(e.message)); return { ctx, page, control }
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
async function complete(page) { const done=page.getByRole('dialog',{name:'拾得物を登録しました',exact:true});await done.waitFor();assert.match(await done.textContent(),/No.1204/);await done.getByRole('button',{name:'閉じる',exact:true}).click() }

const clearTitle='入力内容をクリアしますか？'
const clearCopy='入力した内容や追加した写真はすべて初期状態に戻ります。この操作は取り消せません。よろしいですか？'
const clearDialog=page=>page.getByRole('dialog',{name:clearTitle,exact:true})
const clearTrigger=page=>form(page).getByRole('button',{name:'条件をクリア',exact:true})
const imageCount=async page=>Number((await page.locator('.lf-image-upload > .lf-admin-hint').textContent()).match(/^(\d+)/)[1])
async function snapshot(page){return{
 category:await page.locator('.a01-category input[name=categoryId]').inputValue(),
 subcategory:await page.locator('.a01-category input[name=subcategoryId]').evaluateAll(rows=>rows.map(row=>row.value)),
 colors:await page.getByRole('button',{name:'色',exact:true}).textContent(),
 day:await page.getByLabel('拾得日',{exact:true}).inputValue(),time:await readTimeSelection(page),
 building:await locationValue(page, 'buildingId'),floor:await locationValue(page, 'floorId'),
 place:await page.getByLabel('具体的な場所',{exact:true}).inputValue(),publication:await page.getByRole('switch',{name:'公開設定',exact:true}).isChecked(),
 images:await imageCount(page),errors:await page.locator('.a01-form .lf-error-message').allTextContents().then(rows=>rows.filter(Boolean)),
}}
async function populate(page){
 await chooseCategory(page,'1');await page.getByRole('button',{name:'サブカテゴリ',exact:true}).click();await page.getByRole('button',{name:'USBメモリ',exact:true}).click();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'色',exact:true}).click();for(const name of['黒','青'])await page.getByRole('checkbox',{name,exact:true}).check();await page.keyboard.press('Escape');
 await page.getByLabel('拾得日',{exact:true}).fill('2026-10-30');await chooseTime(page,'15');await chooseBuilding(page, '1');await chooseFloor(page, '11');await page.getByLabel('具体的な場所',{exact:true}).fill('正門前の案内板付近');await page.getByRole('switch',{name:'公開設定',exact:true}).check();await choosePhoto(page, 'first.png');await choosePhoto(page, 'second.png');
}
async function measure(d){return d.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),title=getComputedStyle(e.querySelector('h2')),body=getComputedStyle(e.querySelector('.a01-confirm-copy'));const rect=n=>{const a=n.getBoundingClientRect(),style=getComputedStyle(n);return{x:a.x-r.x,y:a.y-r.y,width:a.width,height:a.height,bg:style.backgroundColor,color:style.color,border:style.border,radius:style.borderRadius,font:style.font,lineHeight:style.lineHeight,labelHeight:n.querySelector('.app-button__label')?.getBoundingClientRect().height}};return{x:r.x,y:r.y,width:r.width,height:r.height,padding:s.padding,radius:s.borderRadius,bg:s.backgroundColor,titleFont:title.font,bodyFont:body.font,buttons:[...e.querySelectorAll('footer button')].map(rect)}})}
const geometry=[]
try{
 const{ctx,page,control}=await context();await load(page);await populate(page);const before=await snapshot(page),urls=await page.evaluate(()=>structuredClone(window.__urls));const postCount=posts.length,optionCount=apiCalls.filter(row=>row.path==='/api/items/options').length;
 await check('clear opens without resetting; exact copy, cancel initially focused; background scroll locked',async()=>{
  await clearTrigger(page).click();const d=clearDialog(page);await d.waitFor();assert.equal(await d.locator('.a01-confirm-copy').textContent(),clearCopy);assert.equal(await d.getByRole('button').count(),2);assert(await d.getByRole('button',{name:'キャンセル',exact:true}).evaluate(e=>e===document.activeElement));assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');assert.deepEqual(await page.evaluate(()=>window.__urls),urls);assert.equal(posts.length,postCount);
  await page.keyboard.press('Shift+Tab');assert(await d.getByRole('button',{name:'条件をクリア',exact:true}).evaluate(e=>e===document.activeElement));await page.keyboard.press('Tab');assert(await d.getByRole('button',{name:'キャンセル',exact:true}).evaluate(e=>e===document.activeElement));await d.getByRole('button',{name:'キャンセル',exact:true}).click();await d.waitFor({state:'hidden'});
 });
 await check('cancel preserves every field and both photos/object URLs; focus returns to clear trigger',async()=>{
  assert.deepEqual(await snapshot(page),before);assert.deepEqual(await page.evaluate(()=>window.__urls),urls);assert(await clearTrigger(page).evaluate(e=>e===document.activeElement));assert.equal(new URL(page.url()).pathname,'/admin/register');assert.equal(posts.length,postCount);assert.equal(apiCalls.filter(row=>row.path==='/api/items/options').length,optionCount)
 });
 for(const method of['Escape','backdrop'])await check(`${method} cancels without changing draft or photos`,async()=>{
  await clearTrigger(page).click();await clearDialog(page).waitFor();if(method==='Escape')await page.keyboard.press('Escape');else await page.mouse.click(8,8);await clearDialog(page).waitFor({state:'hidden'});assert.deepEqual(await snapshot(page),before);assert.deepEqual(await page.evaluate(()=>window.__urls),urls)
 });
 await check('API-30 recheck while clear confirmation is open preserves the confirmation and draft',async()=>{
  await clearTrigger(page).click();control.verifyDelay=150;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.getByText('管理者のログイン状態を確認しています…').waitFor();await clearDialog(page).waitFor();control.verifyDelay=0;await clearDialog(page).getByRole('button',{name:'キャンセル',exact:true}).click();assert.deepEqual(await snapshot(page),before)
 });await ctx.close();
 await check('initial JST date/hour remain; confirmed clear leaves both unselected after midnight and rerender',async()=>{
  const{ctx,page}=await context({instant:'2026-11-05T14:59:30Z'});await load(page);assert.equal(await page.getByLabel('拾得日',{exact:true}).inputValue(),'2026-11-05');assert.equal(await readTimeSelection(page),'23');await populate(page);const before=await snapshot(page),calls=apiCalls.length,count=posts.length,url=page.url();await clearTrigger(page).click();await clearDialog(page).waitFor();await page.clock.setFixedTime(new Date('2026-11-05T15:00:10Z'));assert.equal(posts.length,count);await clearDialog(page).getByRole('button',{name:'条件をクリア',exact:true}).click();await clearDialog(page).waitFor({state:'hidden'});
  const after=await snapshot(page);assert.equal(before.images,2);assert.deepEqual(after,{category:'',subcategory:[],colors:'未選択',day:'',time:'',building:'',floor:'',place:'',publication:false,images:0,errors:[]});await page.waitForFunction(()=>window.__urls.created.length===window.__urls.revoked.length);assert.equal(apiCalls.length,calls);assert.equal(posts.length,count);assert.equal(page.url(),url);await page.getByLabel('具体的な場所',{exact:true}).fill('次の拾得物');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await form(page).waitFor();assert.equal(await page.getByLabel('拾得日',{exact:true}).inputValue(),'');assert.equal(await readTimeSelection(page),'');await ctx.close()
 });
 await check('validation errors survive cancel and are removed only after confirm',async()=>{
  const{ctx,page}=await context();await load(page);await page.getByLabel('拾得日',{exact:true}).fill('');await page.getByLabel('具体的な場所',{exact:true}).fill('あ'.repeat(51));await form(page).getByRole('button',{name:'登録する',exact:true}).click();const before=await snapshot(page);assert(before.errors.length>=4);await clearTrigger(page).click();await clearDialog(page).getByRole('button',{name:'キャンセル',exact:true}).click();assert.deepEqual(await snapshot(page),before);await confirmClear(page);assert.deepEqual((await snapshot(page)).errors,[]);assert.equal(await page.getByLabel('拾得日',{exact:true}).inputValue(),'');assert.equal(await readTimeSelection(page),'');await ctx.close()
 });
 await check('cleared date is required; cleared time is optional and API-24 sends null',async()=>{
  const{ctx,page}=await context();await load(page);await confirmClear(page);const count=posts.length;
  await form(page).getByRole('button',{name:'登録する',exact:true}).click();assert.match((await page.locator('.a01-dates .lf-error-message').allTextContents()).join(' '),/拾得日/);assert.equal(posts.length,count);
  await minimum(page);assert.equal(await readTimeSelection(page),'');await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();await complete(page);assert.equal(posts.length,count+1);assert.equal(posts.at(-1).data.foundTimeSlot,null);assert.equal(posts.at(-1).data.foundDay,'2026-11-02');assert.equal(posts.at(-1).data.isPublic,false);await ctx.close()
 });
 await check('publication switch still sends true in the API-24 mock payload',async()=>{
  const{ctx,page}=await context();await load(page);await minimum(page);await page.getByRole('switch',{name:'公開設定',exact:true}).check();const count=posts.length;
  await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();await complete(page);assert.equal(posts.length,count+1);assert.equal(posts.at(-1).data.isPublic,true);await ctx.close()
 });
 await check('API registration error survives cancel; clear confirmation removes it without another POST',async()=>{
  const{ctx,page,control}=await context();await load(page);await minimum(page);control.postStatus=500;await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('alert').waitFor();await dialog(page).getByRole('button',{name:'キャンセル',exact:true}).click();const message=await page.locator('.a01-operation-feedback').textContent(),count=posts.length;assert(message.trim());await clearTrigger(page).click();await clearDialog(page).getByRole('button',{name:'キャンセル',exact:true}).click();assert.equal(await page.locator('.a01-operation-feedback').textContent(),message);await confirmClear(page);assert.equal((await page.locator('.a01-operation-feedback').textContent()).trim(),'');assert.equal(posts.length,count);await ctx.close()
 });
 await check('registration pending disables clear; 214 and A-02 navigation remain unchanged',async()=>{
  const{ctx,page,control}=await context();await load(page);await minimum(page);control.postDelay=700;const count=posts.length;await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();assert(await page.locator('button.a01-clear').isDisabled());await page.locator('button.a01-clear').evaluate(e=>e.click());assert.equal(await page.locator('dialog.a01-clear-dialog[open]').count(),0);await complete(page);assert.equal(posts.length,count+1);await page.waitForURL(origin+'/admin/search');await ctx.close()
 });
 for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[768,1024],[430,932],[390,844],[375,812],[360,800]])await check(`clear modal ${width}x${height}: registration design, no overflow, long button label fits`,async()=>{
  const{ctx,page}=await context({touch:width<=1280});await page.setViewportSize({width,height});await load(page);await page.evaluate(()=>document.fonts.ready);const toggle=page.getByRole('switch',{name:'公開設定',exact:true});const toggleStyle=await toggle.evaluate(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,art:getComputedStyle(e).backgroundSize}));assert.deepEqual(toggleStyle,{width:width>1600?129:94,height:width>1600?66:48,art:'100% 100%'});assert.equal(await page.locator('.a01-notice').count(),0);await page.screenshot({path:path.join(evidence,`form-${width}.png`),fullPage:true});await page.locator('.a01-publication').screenshot({path:path.join(evidence,`publication-${width}.png`)});await clearTrigger(page)[width<=1280?'tap':'click']();const d=clearDialog(page);await d.waitFor();await page.mouse.move(0,0);const clear=await measure(d);assert(clear.x>=0&&clear.y>=0&&clear.x+clear.width<=width&&clear.y+clear.height<=height);assert.equal(clear.radius,'0px');for(const b of clear.buttons){assert(b.x>=0&&b.y>=0&&b.x+b.width<=clear.width&&b.y+b.height<=clear.height);assert(b.labelHeight<=parseFloat(b.lineHeight)+1)}if(width>=960){assert.equal(clear.width,885);assert.equal(clear.height,335);assert.equal(clear.padding,'48px');assert.equal(clear.buttons[0].width,354);assert.equal(clear.buttons[1].width,322);assert.equal(clear.buttons[0].height,88);assert.equal(clear.buttons[1].height,88);assert.equal(clear.buttons[1].x-clear.buttons[0].x-clear.buttons[0].width,24)}
  await d.screenshot({path:path.join(evidence,`clear-${width}.png`)});await page.screenshot({path:path.join(evidence,`screen-${width}.png`)});await d.getByRole('button',{name:'キャンセル',exact:true})[width<=1280?'tap':'click']();await minimum(page);await page.getByRole('switch',{name:'公開設定',exact:true}).check();await form(page).getByRole('button',{name:'登録する',exact:true}).click();const registration=page.getByRole('dialog',{name:'拾得物を登録しますか？',exact:true});const normal=await measure(registration);for(const key of['width','padding','radius','bg','titleFont','bodyFont'])assert.equal(clear[key],normal[key],`${width}: ${key}`);if(width>=960){assert.equal(clear.height,normal.height);for(const[i,b]of clear.buttons.entries())for(const key of['x','y','width','height','bg','color','border','radius','font'])assert.equal(b[key],normal.buttons[i][key],`${width}: button${i} ${key}`)}await registration.screenshot({path:path.join(evidence,`registration-212-${width}.png`)});geometry.push({width,height,clear,registration:normal});await ctx.close()
 });
 await check('no real/unexpected API, external requests or runtime errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,geometry,apiCalls,posts,unexpected,errors},null,2));await browser.close()}
