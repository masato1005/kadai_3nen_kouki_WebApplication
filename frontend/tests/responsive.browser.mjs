import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=new URL(process.env.UI_PREVIEW_URL||'http://127.0.0.1:5187').origin
const evidence=process.env.UI_EVIDENCE_DIR||await fs.mkdtemp(path.join(os.tmpdir(),'responsive-ui-'))
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({headless:true,channel:'chrome'}),results=[],calls=[],errors=[],metrics=[]
async function check(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS',name)}catch(e){results.push({name,pass:false,error:e.stack});throw e}}
async function fixture(width,height,mode,touch=false){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch&&width<600,serviceWorkers:'block',colorScheme:'light'})
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin||u.pathname.startsWith('/api/')||/private-photo-should-not-load/.test(u.pathname)){calls.push(u.origin+u.pathname);return r.abort()}return r.continue()})
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message))
 await page.goto(origin+'/ui-preview'+(mode?'?figma='+mode:''));await page.locator('.ui-preview').waitFor();await page.evaluate(()=>document.fonts.ready)
 return {ctx,page}
}
const fits=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'document must not scroll horizontally')
const box=loc=>loc.evaluate(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}})
try{
 for(const [w,h]of [[1920,1080],[1366,768],[1280,800],[1024,768],[390,844]])for(const mode of ['student','admin']){
  const {ctx,page}=await fixture(w,h,mode)
  try{
   await check(`${mode} ${w}x${h}: header/menu/controls fit, desktop composition at landscape widths`,async()=>{
    await fits(page);if(w<600){await page.getByRole('button',{name:'メニューを開く'}).click();await page.locator('.lf-header__menu-toggle').click();await page.getByRole('button',{name:'検索条件を展開',exact:true}).click();await page.getByRole('button',{name:'メニューを開く'}).click()}const header=await box(page.locator('.lf-header')),nav=page.locator('.lf-header .lf-navigation__item')
    assert.equal(header.w,w);assert.equal(header.h,w===1920?103:w>=1200?80:w>=960?72:64)
    const boxes=await nav.evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,h:r.height}}))
    assert(boxes.every(r=>r.x>=0&&r.right<=w&&r.h>=44));for(let i=1;i<boxes.length;i++)assert(boxes[i].x>=boxes[i-1].right-1||boxes[i].y>=boxes[i-1].bottom-1)
    if(w>=960)assert(boxes.every(r=>r.y===boxes[0].y),'navigation must stay on one row')
    const account=await box(page.locator('.lf-header__account'));assert(account.x>=16&&account.right<=w-16);assert(w<600||account.x>=boxes.at(-1).right+8)
    if(w<600)await page.locator('.lf-header__menu-toggle').click();const controls=page.locator('.lf-search-filter .lf-input,.lf-search-filter .lf-select,.lf-search-filter .lf-multi__trigger,.lf-search-filter__actions button')
    assert(await controls.evaluateAll(ns=>ns.every(n=>{const r=n.getBoundingClientRect();return r.height>=44&&r.right<=innerWidth&&r.x>=0})))
    const input=page.locator('.lf-search-filter .lf-input').first();assert.equal((await box(input)).h,w===1920?74:48)
    metrics.push({mode,width:w,height:h,header,input:await box(input)});await page.screenshot({path:path.join(evidence,`${mode}-${w}.png`),animations:'disabled',caret:'hide'})
   })
   await check(`${mode} ${w}: cards/table, restricted information, no overlap`,async()=>{
    if(mode==='student'){
     const cards=page.locator('.lf-item-card');assert.equal(await cards.count(),20)
     for(const c of await cards.all()){const r=await box(c);assert(r.x>=0&&r.right<=w);if(w===1920)assert.equal(r.h,375);else assert(r.h>150)}
     assert.equal(await page.locator('.lf-item-card--restricted .lf-item-card__classification,.lf-item-card--restricted .lf-item-card__colors,.lf-item-card--restricted .lf-item-image > img').count(),0)
     assert(!/漏洩検出|private-secret|private-photo-should-not-load/.test(await page.locator('html').evaluate(e=>e.outerHTML)))
    }else{
     const region=page.locator('.lf-admin-table__scroll');const widths=await region.evaluate(e=>[e.clientWidth,e.scrollWidth]);if(w>=960)assert(widths[1]<=widths[0]+1,'tablet table must fit without horizontal scrolling')
     assert.equal(await page.locator('.lf-admin-table thead th').count(),8)
     assert.equal(await page.locator('.lf-admin-table tbody tr').count(),10)
    }
   })
  }finally{await ctx.close()}
 }
 for(const [w,h,mode]of [[1280,800,'admin'],[1024,768,'admin'],[390,844,'student']]){
  const {ctx,page}=await fixture(w,h,mode,true)
  const act=loc=>loc.tap(),filter=page.locator('.lf-search-filter')
  try{
   await check(`${mode} ${w}: touch navigation, open/select/clear cascade and colors`,async()=>{
    if(w<600){await page.getByRole('button',{name:'検索条件を展開',exact:true}).tap();await page.getByRole('button',{name:'メニューを開く'}).tap()}const nav=page.locator('.lf-header .lf-navigation__item');await act(nav.nth(2));if(w<600)await page.getByRole('button',{name:'メニューを開く'}).tap();assert.equal(await nav.nth(2).getAttribute('aria-current'),'page');if(w<600)await page.locator('.lf-header__menu-toggle').tap()
    await act(filter.locator('.lf-category-chips button').nth(1));const sub=filter.locator('.lf-multi__trigger').nth(0),color=filter.locator('.lf-multi__trigger').nth(1)
    await act(sub);let panel=page.locator('#'+await sub.getAttribute('aria-controls'));await act(panel.getByLabel('サブカテゴリ',{exact:true}));assert(await panel.getByLabel('サブカテゴリ',{exact:true}).isChecked())
    await act(sub);assert.equal(await sub.getAttribute('aria-expanded'),'false');assert.match(await sub.textContent(),/サブカテゴリ/)
    await act(filter.locator('.lf-category-chips button').nth(2));assert.match(await sub.textContent(),/未選択/)
    await act(sub);panel=page.locator('#'+await sub.getAttribute('aria-controls'));assert.equal(await panel.getByRole('checkbox').count(),1);assert.match(await panel.textContent(),/Type-C/);await page.keyboard.press('Escape');assert(await sub.evaluate(e=>e===document.activeElement))
    await act(color);panel=page.locator('#'+await color.getAttribute('aria-controls'));const row=panel.locator('.lf-choice').first();await row.scrollIntoViewIfNeeded();const r=await box(row);assert(r.h>=44)
    await page.touchscreen.tap(r.right-3,r.y+r.h/2);assert(await panel.getByRole('checkbox').first().isChecked());await act(color);assert.match(await color.textContent(),/色/)
    await act(filter.getByRole('button',{name:'条件をクリア',exact:true}));assert.match(await color.textContent(),/未選択/);assert(await sub.isDisabled());await fits(page)
   })
   await check(`${mode} ${w}: collapse/reopen, native keyboard navigation and paging`,async()=>{
    await act(filter.getByRole('button',{name:'検索条件を折り畳む',exact:true}));assert.equal(await filter.locator('.lf-search-filter__body').isVisible(),false)
    await act(filter.getByRole('button',{name:'検索条件を展開',exact:true}));await navKeyboard()
    async function navKeyboard(){if(w<600)await page.getByRole('button',{name:'メニューを開く'}).tap();const second=page.locator('.lf-header .lf-navigation__item').nth(1);await second.focus();await page.keyboard.press('Space');if(w<600)await page.getByRole('button',{name:'メニューを開く'}).tap();assert.equal(await second.getAttribute('aria-current'),'page');if(w<600)await page.locator('.lf-header__menu-toggle').tap()}
    const pager=page.locator('.figma-preview > .lf-pagination');await act(pager.getByRole('button',{name:'次のページ',exact:true}));assert.equal(await pager.locator('[aria-current="page"]').textContent(),'2')
    await pager.getByRole('button',{name:'最後のページ',exact:true}).focus();await page.keyboard.press('Enter');assert.equal(await pager.locator('[aria-current="page"]').textContent(),mode==='student'?'3':'5');assert(await pager.getByRole('button',{name:'次のページ',exact:true}).isDisabled())
   })
   if(mode==='student')await check('student phone: detail opens/closes, restricted fields stay absent and focus returns',async()=>{
    await page.goto(origin+'/ui-preview?figma=controls');await page.locator('.lf-item-card--restricted').first().waitFor();const open=page.locator('.lf-item-card--restricted .lf-item-card__open').first();await act(open);const modal=page.locator('.lf-item-detail-modal[open]');await modal.waitFor();const r=await box(modal);assert(r.x>=0&&r.right<=w&&r.y>=0&&r.bottom<=h)
    assert.equal(await modal.locator('.lf-item-detail__classification,.lf-item-detail__colors,.lf-item-image > img').count(),0)
    await page.keyboard.press('Escape');assert(await open.evaluate(e=>e===document.activeElement))
   })
  }finally{await ctx.close()}
 }
 for(const [w,h]of [[1280,800],[1024,768],[390,844]]){
  const {ctx,page}=await fixture(w,h,'controls',true)
  try{await check(`${w}: compact controls/confirmation/toast retain touch targets and focus`,async()=>{
   const trigger=page.getByRole('button',{name:'登録する',exact:true});await trigger.tap();const modal=page.locator('.lf-confirm-dialog[open]');await modal.waitFor();const r=await box(modal);assert(r.x>=0&&r.right<=w&&r.y>=0&&r.bottom<=h)
   assert(await modal.locator('button').evaluateAll(ns=>ns.every(n=>n.getBoundingClientRect().height>=44)))
   await modal.getByRole('button',{name:'キャンセル',exact:true}).tap();assert(await trigger.evaluate(e=>e===document.activeElement))
   await page.getByRole('button',{name:'通知を表示',exact:true}).tap();const toast=page.locator('.lf-toast');const t=await box(toast);assert(t.x>=0&&t.right<=w&&t.bottom<=h);await toast.getByRole('button').tap();await fits(page)
   await page.screenshot({path:path.join(evidence,`controls-${w}.png`),animations:'disabled',caret:'hide'})
  })}finally{await ctx.close()}
 }
 for(const [w,h]of [[1280,800],[1024,768],[390,844]]){
  const {ctx,page}=await fixture(w,h,null,true)
  try{await check(`catalog ${w}: all shared UI fits; table row selection touch/keyboard stays usable`,async()=>{
   await fits(page);const s=page.locator('[data-admin-theme="admin"] [data-admin-selection-table]'),cell=s.locator('tbody tr').first().locator('td').first(),cb=cell.getByRole('checkbox')
   await cell.scrollIntoViewIfNeeded();const r=await box(cell);assert(r.h>=44&&r.w>=44);const was=await cb.isChecked()
   await page.touchscreen.tap(r.right-2,r.y+r.h/2);assert.equal(await cb.isChecked(),!was)
   await cb.focus();await page.keyboard.press('Space');assert.equal(await cb.isChecked(),was)
   await page.locator('[data-layout-theme="student"]').screenshot({path:path.join(evidence,`catalog-student-layout-${w}.png`),animations:'disabled'})
   await page.locator('[data-admin-theme="admin"]').screenshot({path:path.join(evidence,`catalog-admin-${w}.png`),animations:'disabled'})
  })}finally{await ctx.close()}
 }
 await check('no authentication/API/private image requests or runtime errors in any responsive fixture',async()=>{assert.deepEqual(calls,[]);assert.deepEqual(errors,[])})
}finally{await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,metrics,calls,errors},null,2));await browser.close();console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,evidence}))}
