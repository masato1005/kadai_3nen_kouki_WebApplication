import { openImagePicker, chooseBuilding, chooseFloor, locationValue } from './a01WheelHelpers.mjs'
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
  const control = { guest, optionsError: false, csrfError: false, options, postStatus: 201, postDelay: 0, verifyDelay: 0 }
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
      if (url.pathname === '/api/items/options') { if(control.optionsGate)await control.optionsGate;return control.optionsError ? json({ message: 'SECRET_OPTIONS_ERROR' }, 500) : json(control.options) }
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
        return json(control.postStatus === 201 ? { itemId: 1501, itemNo: 1204, academicYear: 2026, createdDay: '2026-11-02', itemStatus: '保管中' } : (control.postBody ?? { message: 'SECRET_DB_ERROR' }), control.postStatus)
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
async function deleteCurrent(page){
 const index=(await page.locator('.lf-image-viewer__navigation').textContent()).match(/(\d+) \/ \d+/)[1];await page.getByRole('button',{name:`${index}枚目の画像を削除`,exact:true}).click();await page.getByRole('dialog',{name:'画像を削除しますか？',exact:true}).getByRole('button',{name:'削除する',exact:true}).click()
}

async function valid(p){await chooseCategory(p,'1');await chooseBuilding(p,'1');await choosePhoto(p)}
function bounds(box,w,h){assert(box.x>=7&&box.y>=7,JSON.stringify(box));assert(box.x+box.width<=w-7&&box.y+box.height<=h-7,JSON.stringify(box))}
const png=(name,size)=>({name,mimeType:'image/png',buffer:size?Buffer.concat([buffer,Buffer.alloc(size-buffer.length)]):buffer});
try{
 await check('D-07 batch4 is rejected without partial addition, 3 accepted and 4th picker disabled',async()=>{
  const f=await context();try{await load(f.page);let pick=await openImagePicker(f.page);await pick.setFiles([1,2,3,4].map(i=>png(`${i}.png`)));assert.equal(await count(f.page),0);assert.equal(await f.page.locator('.lf-image-upload').getByRole('alert').textContent(),'画像は最大3枚まで登録できます。');pick=await openImagePicker(f.page);await pick.setFiles([1,2,3].map(i=>png(`${i}.png`)));assert.equal(await count(f.page),3);assert(await f.page.getByRole('button',{name:'画像を追加する',exact:true}).isDisabled());await deleteCurrent(f.page);assert.equal(await count(f.page),2);await choosePhoto(f.page);assert.equal(await count(f.page),3)}finally{await f.ctx.close()}
 });
 for(const[name,type]of[['a.jpg','image/jpeg'],['a.png','image/png'],['a.heic',''],['A.HEIF','application/octet-stream']])await check(`D-07 native selection keeps ${name}/${type||'empty MIME'} without frontend conversion`,async()=>{
  const f=await context();try{await load(f.page);const pick=await openImagePicker(f.page);await pick.setFiles({name,mimeType:type,buffer});assert.equal(await count(f.page),1);assert.equal(await f.page.locator('.lf-image-upload').getByRole('alert').count(),0);assert.equal(posts.length,0)}finally{await f.ctx.close()}
 });
 await check('HEIF preview failure remains selected and is described as browser-dependent, not corrupt',async()=>{
  const f=await context();try{await load(f.page);const pick=await openImagePicker(f.page);await pick.setFiles({name:'preview.heic',mimeType:'image/heic',buffer:Buffer.from('metadata-only HEIF fixture, no backend decode claim')});await f.page.locator('.lf-image-upload').getByText(/HEIC・HEIFの表示対応/).waitFor();assert.equal(await count(f.page),1);assert.equal(await f.page.locator('.lf-image-upload').getByRole('alert').count(),0)}finally{await f.ctx.close()}
 });
 await check('unsupported format gives exact local message and preserves earlier selection',async()=>{
  const f=await context();try{await load(f.page);await choosePhoto(f.page);const pick=await openImagePicker(f.page);await pick.setFiles({name:'bad.gif',mimeType:'image/gif',buffer});assert.equal(await count(f.page),1);assert.equal(await f.page.locator('.lf-image-upload').getByRole('alert').textContent(),'対応していない画像形式です。JPEG・PNG・HEIC・HEIF形式の画像を選択してください。')}finally{await f.ctx.close()}
 });
 await check('10,485,760 bytes accepted; 10,485,761 rejected; every file in a batch checked',async()=>{
  const f=await context();try{await load(f.page);let pick=await openImagePicker(f.page);await pick.setFiles(png('boundary.png',10485760));assert.equal(await count(f.page),1);pick=await openImagePicker(f.page);await pick.setFiles([png('small.png'),png('too-large.png',10485761)]);assert.equal(await count(f.page),1);assert.equal(await f.page.locator('.lf-image-upload').getByRole('alert').textContent(),'画像のファイルサイズが上限を超えています。1枚10MB以下の画像を選択してください。')}finally{await f.ctx.close()}
 });
 const responses=[
  [400,'INVALID_REQUEST','対応していない画像形式です。JPEG・PNG・HEIC・HEIFを選択してください。'],
  [400,'INVALID_REQUEST','写真は3枚まで登録できます。'],
  [400,'INVALID_REQUEST','画像を読み込めません。破損していない画像を選択してください。'],
  [413,'PAYLOAD_TOO_LARGE','画像1枚の容量は10MB以下にしてください。'],
  [413,'PAYLOAD_TOO_LARGE','送信データ全体の容量が上限を超えています。'],
  [500,'INTERNAL_SERVER_ERROR','画像の変換に失敗しました。時間をおいて再度お試しいただくか、JPEG・PNGを選択してください。'],
 ];
 for(const[status,code,message]of responses)await check(`API-24 ${status}/${message}: exact safe message, retained form/photo and retry`,async()=>{
  const f=await context();try{await load(f.page);await valid(f.page);f.control.postStatus=status;f.control.postBody={code,message};await form(f.page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(f.page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(f.page).getByRole('alert').waitFor();assert.equal(await dialog(f.page).getByRole('alert').textContent(),message);assert.equal(await count(f.page),1);assert.equal(await locationValue(f.page,'buildingId'),'1');assert.equal(await f.page.getByRole('dialog',{name:'拾得物を登録しました',exact:true}).count(),0);f.control.postStatus=201;await dialog(f.page).getByRole('button',{name:'登録する',exact:true}).click();await f.page.getByRole('dialog',{name:'拾得物を登録しました',exact:true}).waitFor()}finally{await f.ctx.close()}
 });
 await check('API-24 unknown/internal text is not displayed or guessed as conversion failure',async()=>{
  const f=await context();try{await load(f.page);await valid(f.page);f.control.postStatus=500;f.control.postBody={code:'INTERNAL_SERVER_ERROR',message:'SECRET SQL failure'};await form(f.page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(f.page).getByRole('button',{name:'登録する',exact:true}).click();const msg=await dialog(f.page).getByRole('alert').textContent();assert(!/SECRET|変換/.test(msg));assert.equal(await count(f.page),1)}finally{await f.ctx.close()}
 });
 await check('building/floor single cascade, optional floor, parent change clears it, multipart keys unchanged',async()=>{
  const f=await context({touch:true});try{await load(f.page);await chooseCategory(f.page,'1');await chooseBuilding(f.page,'1',true);await chooseFloor(f.page,'11',true);assert.equal(await locationValue(f.page,'floorId'),'11');await chooseBuilding(f.page,'2',true);assert.equal(await locationValue(f.page,'floorId'),'');await choosePhoto(f.page);await form(f.page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(f.page).getByRole('button',{name:'登録する',exact:true}).click();await f.page.getByRole('dialog',{name:'拾得物を登録しました',exact:true}).waitFor();assert.equal(posts.at(-1).data.buildingId,2);assert.equal(posts.at(-1).data.floorId,null);assert.match(posts.at(-1).contentType,/multipart\/form-data; boundary=/);assert.equal(posts.at(-1).dataType,'application/json');assert.equal(posts.at(-1).images.length,1)}finally{await f.ctx.close()}
 });
 for(const[w,h]of[[390,844],[768,1024],[820,1180],[1024,768],[1180,820],[1280,800],[1920,1080]])await check(`${w}: bottom/right constrained cascade, scroll, touch/keyboard, screenshots and no page overflow`,async()=>{
  const f=await context({touch:true});try{
   f.control.options=structuredClone(options);f.control.options.floors.push(...Array.from({length:40},(_,i)=>({id:100+i,buildingId:1,name:`確認用${i+3}階`})));
   await f.page.setViewportSize({width:w,height:h});await load(f.page);await f.page.evaluate(()=>document.fonts.ready);
   await f.page.screenshot({path:path.join(evidence,`after-${w}.png`),fullPage:true});await f.page.locator('.lf-image-upload').screenshot({path:path.join(evidence,`after-photo-${w}.png`)});
   await f.page.locator('.a01-building').evaluate(el=>{el.style.position='fixed';el.style.right='8px';el.style.bottom='8px';el.style.width='min(320px, calc(100vw - 16px))';el.style.zIndex='10';el.style.transform='translateZ(0)';el.style.overflow='hidden'});
   await f.page.getByLabel('拾得場所（号館）',{exact:true}).tap();const popup=f.page.locator('.lf-single-cascade__popup');await popup.waitFor();await f.page.getByRole('group',{name:'号館の候補',exact:true}).getByRole('button',{name:'1号館',exact:true}).tap();assert(await popup.isVisible());
   bounds(await popup.boundingBox(),w,h);assert.equal(await popup.locator('input[type=checkbox]').count(),0);
   const children=f.page.getByRole('group',{name:'階の候補',exact:true});await children.getByRole('button').first().focus();await f.page.keyboard.press('End');assert(await children.evaluate(el=>el.scrollTop>0));
   await children.getByRole('button').last().tap();assert.equal(await locationValue(f.page,'floorId'),'139');
   await f.page.getByLabel('階',{exact:true}).tap();await f.page.waitForFunction(({w,h})=>{const box=document.querySelector('.lf-single-cascade__popup')?.getBoundingClientRect();return box&&box.x>=7&&box.y>=7&&box.right<=w-7&&box.bottom<=h-7},{w,h});bounds(await popup.boundingBox(),w,h);await f.page.keyboard.press('Escape');assert(await f.page.getByLabel('階',{exact:true}).evaluate(el=>el===document.activeElement));
   await f.page.getByLabel('拾得場所（号館）',{exact:true}).tap();await f.page.screenshot({path:path.join(evidence,`cascade-edge-${w}.png`)});await f.page.keyboard.press('Escape');
   await f.page.locator('.a01-building').evaluate(el=>el.removeAttribute('style'));await f.page.getByLabel('色',{exact:true}).tap();const colors=f.page.locator('.lf-multi__panel');bounds(await colors.boundingBox(),w,h);await colors.getByLabel('黒',{exact:true}).check();assert(await colors.isVisible());assert.match(await colors.locator('.lf-multi__summary').textContent(),/1 \/ 3/);await f.page.keyboard.press('Escape');
   assert(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await f.ctx.close()}
 });
 await check('touch swipe scrolls within floor column without scrolling page or closing parent popup',async()=>{
  const f=await context({touch:true});try{f.control.options=structuredClone(options);f.control.options.floors.push(...Array.from({length:40},(_,i)=>({id:100+i,buildingId:1,name:`確認用${i+3}階`})));
   await f.page.setViewportSize({width:1024,height:768});await load(f.page);await f.page.getByLabel('拾得場所（号館）',{exact:true}).tap();await f.page.getByRole('group',{name:'号館の候補',exact:true}).getByRole('button',{name:'1号館',exact:true}).tap();const c=f.page.getByRole('group',{name:'階の候補',exact:true}),r=await c.boundingBox(),before=await f.page.evaluate(()=>scrollY);const cd=await f.ctx.newCDPSession(f.page),x=r.x+r.width/2,y=r.y+r.height-20;
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++){await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*Math.min(20,(r.height-40)/8)}]});await f.page.waitForTimeout(25)}await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await f.page.waitForTimeout(200);assert(await c.evaluate(el=>el.scrollTop>0));assert.equal(await f.page.evaluate(()=>scrollY),before);assert(await f.page.locator('.lf-single-cascade__popup').isVisible());await cd.detach()
  }finally{await f.ctx.close()}
 });
 await check('all HTTP APIs were mocked; no unexpected requests or runtime errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,apiCalls,posts,unexpected,errors},null,2));await browser.close()}
