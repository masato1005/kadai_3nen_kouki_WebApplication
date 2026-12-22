import { chooseTime, openImagePicker, chooseBuilding } from './a01WheelHelpers.mjs'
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
async function complete(page) { const done=page.getByRole('dialog',{name:'拾得物を登録しました',exact:true});await done.waitFor();assert.match(await done.textContent(),/No.1204/);await done.getByRole('button',{name:'閉じる',exact:true}).click() }


const readRect=async locator=>locator.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{x:r.x,y:r.y,w:r.width,h:r.height,font:s.font,fontSize:s.fontSize,fontWeight:s.fontWeight,lineHeight:s.lineHeight,color:s.color,bg:s.backgroundColor,border:s.border,radius:s.borderRadius,padding:s.padding}});
try {
 const{ctx,page}=await context();
 for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]]){
  await page.setViewportSize({width,height});await load(page);await page.evaluate(()=>document.fonts.ready);
  const add=page.getByRole('button',{name:'画像を追加する',exact:true}),main=form(page).getByRole('button',{name:'登録する',exact:true});
  await check(`A-01 main button ${width}: Figma geometry, centered label, no extra icon`,async()=>{
   const r=await readRect(main),label=await main.locator('.app-button__label').boundingBox();assert.equal(await main.locator('img,svg').count(),0);assert.equal(r.bg,'rgb(221, 107, 32)');assert.equal(r.color,'rgb(255, 255, 255)');assert.equal(r.radius,'12px');
   if(width>=960){assert.equal(r.w,322);assert.equal(r.h,88);assert.equal(r.fontSize,'32px');assert.equal(r.fontWeight,'700');assert.equal(r.lineHeight,'38px');assert.equal(r.padding,'24px 96px');assert.equal(r.border,'1px solid rgb(103, 103, 103)')}
   if(width===1920){assert.equal(r.x,891.5);assert.equal(r.y,912)}
   assert(Math.abs(label.x+label.width/2-r.x-r.w/2)<.02);assert(Math.abs(label.y+label.height/2-r.y-r.h/2)<.02);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));geometry.push({kind:'main-button',width,height,...r});await main.screenshot({path:path.join(evidence,`button-${width}.png`)});await page.screenshot({path:path.join(evidence,`empty-${width}.png`),fullPage:true});
  });
  await check(`native photo picker ${width}: direct open, cancellation, keyboard, no custom overlay`,async()=>{
   const overflow=await page.evaluate(()=>document.body.style.overflow);let picker=await openImagePicker(page);assert(picker.isMultiple());assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.evaluate(()=>document.body.style.overflow),overflow);await picker.setFiles([]);
   const choices=page.locator('.lf-image-upload input[type=file]');assert.equal(await choices.count(),1);assert.equal(await choices.getAttribute('capture'),null);assert.equal(await page.locator('.lf-image-upload__item').count(),0);
   await page.locator('.lf-image-upload').screenshot({path:path.join(evidence,`native-photo-area-${width}.png`)});await page.screenshot({path:path.join(evidence,`native-photo-context-${width}.png`)});
   for(const key of['Enter','Space']){await add.focus();const event=page.waitForEvent('filechooser');await add.press(key);picker=await event;assert(picker.isMultiple());await picker.setFiles([])}
  });
  await minimum(page);
  for(const pub of[false,true])await check(`Figma${pub?'212':'213'} ${width}: copy only, button/text/spacing dimensions`,async()=>{
   await page.getByRole('switch',{name:'公開設定',exact:true}).setChecked(pub);await main.click();const d=dialog(page);await d.waitFor();assert.equal(await d.locator('dl,dt,dd,img').count(),0);assert.equal(await d.getByRole('button').count(),2);assert.equal(await d.getByRole('region',{name:'登録内容',exact:true}).count(),0);
   const r=await readRect(d),title=await readRect(d.getByRole('heading')),copy=await readRect(d.locator('.a01-confirm-copy')),cancel=await readRect(d.getByRole('button',{name:'キャンセル',exact:true})),submit=await readRect(d.getByRole('button',{name:'登録する',exact:true}));
   assert(r.x>=0&&r.y>=0&&r.x+r.w<=width&&r.y+r.h<=height);assert.equal(r.radius,'0px');
   if(width>=960){assert.equal(r.w,885);assert.equal(r.h,pub?335:377);assert.equal(r.x,(width-885)/2);assert.equal(r.y,(height-r.h)/2);assert.equal(title.x-r.x,48);assert.equal(title.y-r.y,48);assert.equal(title.fontSize,'32px');assert.equal(title.fontWeight,'700');assert.equal(copy.fontSize,'24px');assert.equal(copy.fontWeight,'500');assert.equal(copy.color,'rgb(103, 103, 103)');assert.equal(copy.x-r.x,48);assert.equal(copy.y-r.y,102);assert.equal(copy.h,pub?58:87);
    assert.equal(cancel.w,354);assert.equal(submit.w,322);assert.equal(cancel.h,88);assert.equal(submit.h,88);assert.equal(cancel.x-r.x,92.5);assert.equal(cancel.y-r.y,pub?199:241);assert.equal(submit.x-cancel.x-cancel.w,24);assert.equal(r.y+r.h-submit.y-submit.h,48);
    for(const b of[cancel,submit]){assert.equal(b.fontSize,'32px');assert.equal(b.fontWeight,'700');assert.equal(b.lineHeight,'38px');assert.equal(b.padding,'24px 96px');assert.equal(b.radius,'12px');assert.equal(b.border,'1px solid rgb(103, 103, 103)')}
   }
   assert.equal(cancel.bg,'rgb(255, 255, 255)');assert.equal(cancel.color,'rgb(0, 0, 0)');assert.equal(submit.bg,'rgb(221, 107, 32)');assert.equal(submit.color,'rgb(255, 255, 255)');
   geometry.push({kind:pub?'212':'213',width,height,...r,title,copy,cancel,submit});await d.screenshot({path:path.join(evidence,`${pub?'public':'private'}-${width}.png`)});await page.screenshot({path:path.join(evidence,`${pub?'public':'private'}-context-${width}.png`)});await d.getByRole('button',{name:'キャンセル',exact:true}).click();
  });
 }
 await ctx.close();
 for(const hour of['','0','15','23'])await check(`API-24 time slot ${hour===''?'null':hour}: starting-hour integer with unchanged contract`,async()=>{
  const{ctx,page}=await context();await load(page);await minimum(page);await chooseTime(page,hour);const count=posts.length;
  await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();await complete(page);assert.equal(posts.length,count+1);assert.equal(posts.at(-1).data.foundTimeSlot,hour===''?null:Number(hour));await page.waitForURL(origin+'/admin/search');await ctx.close();
 });
 const touch=await context({touch:true});await touch.page.setViewportSize({width:1024,height:768});await load(touch.page);
 await check('tablet touch direct native picker: no popup/capture and photos stay in carousel',async()=>{
  const p=touch.page;let picker=await openImagePicker(p,{touch:true});assert(picker.isMultiple());await picker.setFiles(photo('first.png'));picker=await openImagePicker(p,{touch:true});await picker.setFiles(photo('second.png'));assert.equal(await p.locator('input[capture]').count(),0);assert.equal(await p.locator('.lf-image-upload__item').count(),1);await p.getByRole('button',{name:'前の画像',exact:true}).tap();assert.match(await p.locator('.lf-image-viewer__navigation').textContent(),/1 \/ 2/);
 });await touch.ctx.close();
 await check('no unexpected API, external requests or runtime errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,geometry,apiCalls,posts,unexpected,errors},null,2));await browser.close()}
