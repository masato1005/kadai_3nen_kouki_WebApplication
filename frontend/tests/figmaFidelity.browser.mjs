import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=new URL(process.env.UI_PREVIEW_URL||'http://127.0.0.1:5187').origin
const evidence=process.env.UI_EVIDENCE_DIR||await fs.mkdtemp(path.join(os.tmpdir(),'figma-fidelity-'))
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({headless:true,channel:'chrome'})
const results=[],measurements=[],calls=[],errors=[]
async function check(name,fn){try{await fn();results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.stack});throw e}}
function near(a,b,label){assert(Math.abs(a-b)<1,`${label}: ${a} != ${b}`)}
try{
 const context=await browser.newContext({viewport:{width:1920,height:1080},colorScheme:'light',serviceWorkers:'block'})
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin||u.pathname.startsWith('/api/')){calls.push(u.origin+u.pathname);return route.abort()}return route.continue()})
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
 const cdp=await context.newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('CSS.enable')
 async function measure(selector,relative){
  const loc=page.locator(selector).first();await loc.waitFor()
  const row=await loc.evaluate((e,parent)=>{const a=e.getBoundingClientRect(),b=parent?e.closest(parent).getBoundingClientRect():{x:0,y:0},s=getComputedStyle(e);return{x:a.x-b.x,y:a.y-b.y,width:a.width,height:a.height,font:s.font,size:s.fontSize,weight:s.fontWeight,line:s.lineHeight,color:s.color,padding:s.padding,gap:s.gap}},relative)
  const {root}=await cdp.send('DOM.getDocument');const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector})
  row.fonts=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;measurements.push({selector,...row});return row
 }
 for(const mode of ['student','admin'])await check(`${mode}: placed 1920x1080 header / search frame geometry and actual fonts`,async()=>{
  await page.goto(origin+'/ui-preview?figma='+mode);await page.locator('.figma-preview').waitFor();await page.evaluate(()=>document.fonts.ready)
  const root=await measure('.lf-header');assert.deepEqual([root.x,root.y,root.width,root.height],[0,0,1920,103])
  const brand=await measure('.lf-header__brand > span','.lf-header');assert.deepEqual([brand.x,brand.y,brand.width,brand.height],[40,30,216,43]);assert.equal(brand.size,'36px');assert.equal(brand.weight,'900');assert.equal((await measure('.lf-header__brand-text','.lf-header')).fonts[0].familyName,'Noto Sans JP')
  const nav=await measure('.lf-navigation__label','.lf-header');assert.deepEqual([nav.x,nav.y,nav.height],[320,37,29]);assert.equal(nav.size,'24px')
  const active=await measure('.lf-navigation__item--selected .lf-navigation__label','.lf-header');near(active.x,mode==='admin'?480:320,'active x');near(active.y,mode==='admin'?35.5:37,'active y')
  const account=await measure('.lf-header__account','.lf-header');near(account.x,mode==='admin'?1664:1659,'account x');near(account.y,29,'account y');near(account.width,mode==='admin'?216:221,'account width');assert.equal(account.color,'rgb(0, 0, 0)')
  const title=await measure('.figma-preview__primary > .lf-page-title');assert.deepEqual([title.x,title.y,title.height],[80,135,38]);assert.equal(title.size,'32px')
  const search=await measure('.lf-search-filter');assert.deepEqual([search.x,search.y,search.width,search.height],[80,210,1760,mode==='admin'?574:449])
  const fields=await page.locator('.lf-search-filter .lf-multi__trigger').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}))
  assert.deepEqual(fields.map(v=>[v.x,v.w,v.h]),[[113,364,66],[498,364,66]])
  if(mode==='admin'){assert.equal(await page.locator('.lf-admin-table thead').textContent().then(t=>t.includes('受付年度')),false);assert.equal(await page.locator('.lf-admin-table tbody time').first().textContent(),'2026年10月13日');assert.equal(await page.locator('.lf-admin-table tbody time').first().getAttribute('datetime'),'2026-10-13');measurements.push({locationBackground:await page.locator('.lf-search-filter__location select').evaluateAll(nodes=>nodes.map(n=>{const s=getComputedStyle(n);return {appearance:s.appearance,position:s.backgroundPosition,size:s.backgroundSize,repeat:s.backgroundRepeat,image:!!s.backgroundImage&&s.backgroundImage!=='none'}}))});const table=await measure('.lf-admin-table table');near(table.x,225,'table x');near(table.y,894,'table y');assert.equal(table.width,1517);const a=await measure('.lf-admin-table__action');near(a.width,140,'table button width');assert.equal(a.height,47);near(a.x,1594.0625,'action x');near(a.y,959,'action y');assert.equal(a.size,'24px')}
  await page.screenshot({path:path.join(evidence,mode+'-1920.png')})
  await page.locator('.lf-header').screenshot({path:path.join(evidence,mode+'-header-1920.png')})
 })
 await check('restricted 909 slots match actual nodes; only permitted fields enter DOM',async()=>{
  await page.goto(origin+'/ui-preview?figma=controls');await page.locator('.lf-item-card--restricted').first().waitFor()
  for(const [index,text]of [[0,'非表示中'],[1,'取扱終了']]){
   const card=page.locator('.lf-item-card--restricted').nth(index);await card.scrollIntoViewIfNeeded()
   const r=await card.evaluate(e=>{const a=e.getBoundingClientRect(),pick=s=>{const n=e.querySelector(s),b=n.getBoundingClientRect(),c=getComputedStyle(n);return{x:b.x-a.x,y:b.y-a.y,width:b.width,height:b.height,font:c.font,size:c.fontSize,weight:c.fontWeight,color:c.color}};return{width:a.width,height:a.height,image:pick('.lf-item-image'),art:pick('.lf-item-unavailable img'),caption:pick('.lf-item-unavailable__caption'),number:pick('.lf-item-card__number')}})
   assert.deepEqual([r.width,r.height,r.image.height,r.art.width,r.art.height],[380,374,221,80,80])
   assert.deepEqual([r.art.x,r.art.y,r.caption.x,r.caption.y,r.caption.width,r.caption.height],[150,52,126,132,128,39])
   assert.deepEqual([r.number.x,r.number.y,r.number.size,r.number.weight],[25,246,'28px','700'])
   assert.equal(r.caption.color,'rgb(0, 0, 0)');assert.equal(r.caption.size,'32px');assert.equal(r.caption.weight,'600')
   assert.equal(await card.locator('.lf-item-unavailable__caption').textContent(),text)
   assert.equal(await card.locator('.lf-item-card__classification,.lf-item-card__colors,.lf-item-image > img').count(),0)
   measurements.push({state:text,...r});await card.screenshot({path:path.join(evidence,index?'ended.png':'private.png'),style:'.figma-preview > .lf-pagination {visibility:hidden}'})
  }
  await measure('.lf-item-card--restricted .lf-item-unavailable__caption-text','.lf-item-card');await measure('.lf-item-card--restricted .lf-item-card__number-text','.lf-item-card')
 })
 await check('real preview CSS cannot override modal/table/page title typography',async()=>{
  await page.goto(origin+'/ui-preview');await page.locator('#student-feedback-confirm').click()
  const title=await measure('.lf-confirm-dialog[open] .lf-modal__title');assert.equal(title.size,'32px');assert.equal(title.line,'38px')
  await page.keyboard.press('Escape');const table=await measure('.lf-admin-table__heading');assert.equal(table.size,'32px');assert.equal(table.line,'38px')
  const th=await measure('.lf-admin-table thead th');assert.equal(th.size,'32px');assert.equal(th.line,'38px')
 })
 await check('controls/confirmation/toast within the real preview have Figma dimensions',async()=>{
  await page.goto(origin+'/ui-preview?figma=controls');await page.locator('.figma-preview__controls').waitFor()
  const input=await measure('.figma-preview__controls .lf-input');assert.deepEqual([input.width,input.height,input.size],[364,66,'20px'])
  const button=await measure('.figma-preview__controls .app-button');assert.deepEqual([button.width,button.height,button.size],[322,88,'32px'])
  await page.getByRole('button',{name:'登録する',exact:true}).click();const dialog=await measure('.lf-confirm-dialog[open]');assert.deepEqual([dialog.width,dialog.height],[885,335]);await page.evaluate(()=>document.activeElement?.blur());await page.locator('.lf-confirm-dialog[open]').screenshot({path:path.join(evidence,'confirm.png')})
  await page.getByRole('button',{name:'キャンセル',exact:true}).click();await page.getByRole('button',{name:'通知を表示',exact:true}).click()
  const toast=await measure('.lf-toast');near(toast.width,791,'toast width');assert.equal(toast.height,163);await page.locator('.lf-toast').screenshot({path:path.join(evidence,'toast.png')})
  await page.locator('.lf-toast button').click()
 })
 for(const [width,height]of [[1920,1080],[1440,900],[1024,768],[768,1024]])await check(`viewport ${width}x${height}: no overlap/overflow, native operation and keyboard`,async()=>{
  await page.setViewportSize({width,height})
  for(const theme of ['student','admin']){
   await page.goto(origin+'/ui-preview?figma='+theme);await page.locator('.lf-header').waitFor()
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   const nav=page.locator('.lf-header .lf-navigation__item');await nav.nth(1).click();assert.equal(await nav.nth(1).getAttribute('aria-current'),'page')
   await nav.nth(2).focus();await page.keyboard.press('Space');assert.equal(await nav.nth(2).getAttribute('aria-current'),'page')
   const rects=await nav.evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom}}))
   for(let i=1;i<rects.length;i++)assert(rects[i].x>=rects[i-1].right-1||rects[i].y>=rects[i-1].bottom-1)
   assert(rects.every(r=>r.x>=0&&r.right<=width))
   await page.screenshot({path:path.join(evidence,theme+'-'+width+'x'+height+'.png')})
  }
 })
 await check('real preview produces no API / private image requests or runtime errors',async()=>{assert.deepEqual(calls,[]);assert.deepEqual(errors,[])})
 await context.close()
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,measurements,calls,errors},null,2));await browser.close();console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,evidence}))}
