import { chooseTime, readTimeSelection, confirmClear, openImagePicker, chooseBuilding } from './a01WheelHelpers.mjs'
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

const dimensions=[]
const trigger=page=>page.getByRole('button',{name:'拾得時間',exact:true})
const listbox=page=>page.getByRole('listbox',{name:'時間帯',exact:true})
async function openWheel(page,touch=false){await trigger(page).scrollIntoViewIfNeeded();await trigger(page)[touch?'tap':'click']();await listbox(page).waitFor();await page.waitForTimeout(100)}
async function centered(page){
 const w=listbox(page);await page.waitForFunction(()=>{
  const e=document.querySelector('.a01-time-wheel__list');return e&&Math.abs(e.scrollTop/48-Math.round(e.scrollTop/48))<.03
 });await page.waitForTimeout(250);
 const r=await w.evaluate(e=>{const s=e.querySelector('[aria-selected="true"]'),a=s.getBoundingClientRect(),b=e.getBoundingClientRect();return{label:s.textContent,delta:Math.abs(a.y+a.height/2-b.y-b.height/2),scroll:e.scrollTop,active:s.id,desc:e.getAttribute('aria-activedescendant')}});
 assert(r.delta<1,JSON.stringify(r));assert.equal(r.active,r.desc);const expected=r.label==='未選択'?'':r.label.match(/^(\d+)時/)[1];assert.equal(await readTimeSelection(page),expected);return r
}
async function swipe(ctx,page,direction){
 const b=await listbox(page).boundingBox(),cdp=await ctx.newCDPSession(page),x=b.x+b.width/2;
 const start=b.y+b.height*(direction==='up'?.73:.27),end=b.y+b.height*(direction==='up'?.27:.73);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start}]});
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start+(end-start)*i/12}]});await page.waitForTimeout(22)}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await page.waitForTimeout(700);
}
try{
 for(const[instant,hour]of[['2026-11-05T00:15:00Z','9'],['2026-11-05T06:45:00Z','15'],['2026-11-05T14:50:00Z','23'],['2026-11-04T15:10:00Z','0']])await check(`initial JST hour ${hour}: device Los Angeles, trigger + centered wheel`,async()=>{
  const{ctx,page}=await context({instant});await load(page);assert.equal(await readTimeSelection(page),hour);await openWheel(page);await centered(page);assert.equal(await listbox(page).getByRole('option').count(),25);await page.keyboard.press('Escape');assert(await trigger(page).evaluate(e=>e===document.activeElement));await ctx.close();
 });
 await check('initial hour is captured when the guarded form opens, not while authentication is waiting',async()=>{
  const{ctx,page,control}=await context({instant:'2026-11-05T00:59:00Z'});control.verifyDelay=700;await page.goto(origin+'/admin/register');await page.clock.setFixedTime(new Date('2026-11-05T01:00:00Z'));await form(page).waitFor();assert.equal(await readTimeSelection(page),'10');await ctx.close();
 });
 for(const width of[1280,1024]){
  const{ctx,page}=await context({touch:true});await page.setViewportSize({width,height:width===1280?800:768});await load(page);await openWheel(page,true);
  await check(`touch ${width}: actual up/down gestures, center snap/form agreement, no page scroll`,async()=>{
   const y=await page.evaluate(()=>scrollY),before=await readTimeSelection(page);await swipe(ctx,page,'up');await centered(page);assert.notEqual(await readTimeSelection(page),before);assert.equal(await page.evaluate(()=>scrollY),y);
   const next=await readTimeSelection(page);await swipe(ctx,page,'down');await centered(page);assert.notEqual(await readTimeSelection(page),next);assert.equal(await page.evaluate(()=>scrollY),y);
   for(const direction of['up','up','down','up']){await swipe(ctx,page,direction);await centered(page)}
   const stable=await readTimeSelection(page);await page.waitForTimeout(600);assert.equal(await readTimeSelection(page),stable);
   await page.screenshot({path:path.join(evidence,`touch-${width}.png`)});
  });
  await check(`touch ${width}: tap neighboring row, Done, reopen and unset`,async()=>{
   const selected=await listbox(page).getByRole('option',{selected:true}).textContent();const next=listbox(page).getByRole('option').filter({hasText:selected}).first();const index=await next.evaluate(e=>Array.from(e.parentElement.children).indexOf(e));const target=Math.min(24,index+1);
   const label=await listbox(page).getByRole('option').nth(target).textContent();await listbox(page).getByRole('option').nth(target).tap();await centered(page);assert.equal(await listbox(page).getByRole('option',{selected:true}).textContent(),label);
   await page.getByRole('button',{name:'決定',exact:true}).tap();assert.equal(await listbox(page).count(),0);assert(await trigger(page).evaluate(e=>e===document.activeElement));await openWheel(page,true);await centered(page);await page.getByRole('button',{name:'未選択にする',exact:true}).tap();assert.equal(await readTimeSelection(page),'');await openWheel(page,true);await centered(page);await page.keyboard.press('Escape');
  });await ctx.close();
 }
 const{ctx,page,control}=await context();await load(page);await openWheel(page);
 await check('mouse wheel scrolls, settles exactly, outside closes and restores selection on reopen',async()=>{
  const b=await listbox(page).boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.wheel(0,157);await page.waitForTimeout(800);await centered(page);assert.notEqual(await readTimeSelection(page),'9');const selected=await readTimeSelection(page);
  await page.getByRole('heading',{name:'拾得物登録',exact:true}).click();assert.equal(await listbox(page).count(),0);await openWheel(page);await centered(page);assert.equal(await readTimeSelection(page),selected);await page.keyboard.press('Escape');
 });
 await check('scroll-idle fallback aligns/commits without scrollend; closing cancels stale settling work',async()=>{
  await openWheel(page);await listbox(page).evaluate(e=>e.addEventListener('scrollend',event=>event.stopImmediatePropagation(),true));const b=await listbox(page).boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.wheel(0,117);await page.waitForTimeout(800);await centered(page);
  await page.mouse.wheel(0,-92);await page.waitForTimeout(80);await page.keyboard.press('Escape');assert.equal(await listbox(page).count(),0);const saved=await readTimeSelection(page);await page.waitForTimeout(400);assert.equal(await readTimeSelection(page),saved);await openWheel(page);await centered(page);await page.keyboard.press('Escape');
 });
 await check('keyboard Home/End/Arrow/Page keys; midnight and empty are distinct; trigger toggles',async()=>{
  await openWheel(page);const w=listbox(page);await w.press('Home');await centered(page);assert.equal(await readTimeSelection(page),'');await w.press('ArrowDown');await centered(page);assert.equal(await readTimeSelection(page),'0');
  await w.press('End');await centered(page);assert.equal(await readTimeSelection(page),'23');await w.press('ArrowDown');assert.equal(await readTimeSelection(page),'23');await w.press('PageUp');await centered(page);assert.equal(await readTimeSelection(page),'18');await w.press('PageDown');await centered(page);assert.equal(await readTimeSelection(page),'23');await w.press('Enter');
  await openWheel(page);await trigger(page).click();assert.equal(await listbox(page).count(),0);
 });
 await check('chosen and explicit empty survive rerender/focus/auth checking without changing to current hour',async()=>{
  await chooseTime(page,'19');await page.getByLabel('具体的な場所',{exact:true}).fill('ホイールの再描画確認');await page.clock.setFixedTime(new Date('2026-11-05T00:59:00Z'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await form(page).waitFor();assert.equal(await readTimeSelection(page),'19');
  await chooseTime(page,'');await page.clock.setFixedTime(new Date('2026-11-05T01:00:00Z'));control.verifyDelay=150;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await form(page).waitFor();assert.equal(await readTimeSelection(page),'');await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await form(page).waitFor();assert.equal(await readTimeSelection(page),'');control.verifyDelay=0;
 });
 await check('clear leaves JST date/hour unselected, resets publication/images and centers the wheel',async()=>{
  await page.getByRole('switch',{name:'公開設定',exact:true}).check();await confirmClear(page);assert.equal(await page.getByLabel('拾得日',{exact:true}).inputValue(),'');assert.equal(await readTimeSelection(page),'');assert(!await page.getByRole('switch',{name:'公開設定',exact:true}).isChecked());await openWheel(page);await centered(page);await page.keyboard.press('Escape');
 });await ctx.close();
 for(const hour of['','0','1','15','22','23'])await check(`multipart API24 ${hour===''?'null':hour}: integer/null, no time label`,async()=>{
  const{ctx,page}=await context();await load(page);await minimum(page);await chooseTime(page,hour);const count=posts.length;await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();await complete(page);assert.equal(posts.length,count+1);assert.equal(posts.at(-1).data.foundTimeSlot,hour===''?null:Number(hour));await ctx.close();
 });
 const main=await(await fetch(origin+'/src/main.tsx')).text();const dep=name=>main.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/'+name+'\\.js\\?v=[^"\']+)'))[1];
 for(const saved of['21',''])await check(`restored draft ${saved===''?'explicit empty':saved} wins at JST9 and after form remount`,async()=>{
  const{ctx,page}=await context();const fixture=`<!doctype html><html><head><script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;</script></head><body><div id="root"></div><script type="module">
import React from '${dep('react')}';import ReactDOM from '${dep('react-dom_client')}';import {useRegistrationState} from '/src/pages/admin/useRegistrationState.ts';import {emptyFoundItemDraft} from '/src/pages/admin/foundItemRegisterModel.ts';import {AdminRegisterForm} from '/src/pages/admin/AdminRegisterForm.tsx';import {registrationOptions} from '/src/pages/dev/foundItemFixtures.ts';import '/src/styles/tokens.css';import '/src/styles/themes.css';
const h=React.createElement;function F(){const state=useRegistrationState({...emptyFoundItemDraft(),foundTimeSlot:${JSON.stringify(saved)}}),[show,setShow]=React.useState(true);return h('div',{'data-ui-theme':'admin'},h('button',{onClick:()=>setShow(s=>!s)},'toggle-form'),show&&h(AdminRegisterForm,{state,options:registrationOptions,onRetry:()=>{},onSubmit:async()=>{},onSuccess:()=>{}}))}ReactDOM.createRoot(document.getElementById('root')).render(h(F));</script></body></html>`;
  await ctx.route('**/__wheel_draft__',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fixture}));await page.goto(origin+'/__wheel_draft__');await form(page).waitFor();assert.equal(await readTimeSelection(page),saved);await page.getByRole('button',{name:'toggle-form'}).click();await page.getByRole('button',{name:'toggle-form'}).click();await form(page).waitFor();assert.equal(await readTimeSelection(page),saved);await openWheel(page);await centered(page);await ctx.close();
 });
 for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]])await check(`viewport ${width}x${height}: unchanged form, touch-sized wheel, bounds/no overflow`,async()=>{
  const{ctx,page}=await context({touch:width<=1280});await page.setViewportSize({width,height});await load(page);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(evidence,`form-${width}.png`),fullPage:true});await openWheel(page,width<=1280);await centered(page);
  const popup=page.getByRole('dialog',{name:'拾得時間の選択',exact:true}),r=await popup.boundingBox();assert(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height,JSON.stringify(r));assert.equal(r.width,300);assert.equal(await listbox(page).getByRole('option',{selected:true}).evaluate(e=>e.getBoundingClientRect().height),48);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(evidence,`initial-wheel-${width}.png`)});await popup.screenshot({path:path.join(evidence,`initial-wheel-closeup-${width}.png`)});
  const scroll=await listbox(page).evaluate(e=>({snap:getComputedStyle(e).scrollSnapType,chain:getComputedStyle(e).overscrollBehaviorY}));assert.equal(scroll.snap,'y mandatory');assert.equal(scroll.chain,'contain');const calls=apiCalls.length;
  await listbox(page).press('End');await centered(page);await page.waitForTimeout(200);assert.equal(apiCalls.length,calls);await page.screenshot({path:path.join(evidence,`wheel-${width}.png`)});await popup.screenshot({path:path.join(evidence,`wheel-closeup-${width}.png`)});dimensions.push({width,height,popup:r,scroll});await ctx.close();
 });
 await check('all API calls intercepted, no unexpected endpoints/external requests/runtime errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,dimensions,apiCalls,posts,unexpected,errors},null,2));await browser.close()}
