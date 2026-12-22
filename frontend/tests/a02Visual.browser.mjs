import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5191'
const evidence=process.env.UI_EVIDENCE_DIR
if(!evidence)throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({viewport:{width:1920,height:1080},serviceWorkers:'block'})
await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
let phase='normal';const queries=[]
const mockApi=async route=>{
 const u=new URL(route.request().url()),p=u.pathname
 if(!p.startsWith('/api/'))return route.continue()
 const send=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
 if(p==='/api/admin/me')return send({role:'ADMIN'})
 if(p==='/api/auth/csrf')return send({token:'fixture',headerName:'X-CSRF-TOKEN'})
 if(p==='/api/items/options')return send({categories:[{id:1,name:'電子機器'},{id:2,name:'文房具'}],subcategories:[{id:10,name:'マウス',categoryId:1}],colors:[{id:1,name:'黒'}],buildings:[{id:1,name:'1号館'},{id:2,name:'2号館の長い名称'},{id:3,name:'屋外'},...Array.from({length:24},(_,i)=>({id:i+4,name:`${i+4}号館・長い名称の選択肢`}))],floors:[{id:11,name:'1階',buildingId:1},{id:12,name:'2階',buildingId:1},{id:21,name:'3階',buildingId:2},...Array.from({length:24},(_,i)=>({id:i+100,name:`追加${i+1}階`,buildingId:1}))]})
 if(p==='/api/admin/found-items'){
  queries.push(u.searchParams);await new Promise(r=>setTimeout(r,80))
  if(phase==='error')return send({},500)
  const page=Number(u.searchParams.get('page')||0),size=Number(u.searchParams.get('size')||10)
  const items=phase==='empty'?[]:Array.from({length:Math.min(size,47-page*size)},(_,i)=>({itemId:page*size+i+1,itemNo:1203-i,academicYear:2026,category:'電子機器',subcategory:'マウス',colors:['黒'],foundDay:'2026-11-01',buildingId:1,floorId:11,foundTimeSlot:null,foundPlace:null,isPublic:i%2===0,itemStatus:['保管中','処分予定','返却済み','処分済み'][i%4],thumbnailImageId:101,thumbnailUrl:'https://images.example.invalid/photo'}))
  return send({items,page,size,totalElements:phase==='empty'?0:47,totalPages:phase==='empty'?0:Math.ceil(47/size)})
 }
 return send({},404)
}
await context.route('**/api/**',mockApi)
await context.route('https://images.example.invalid/**',async route=>route.fulfill({status:200,contentType:'image/png',body:await fs.readFile('src/pages/dev/assets/figma-mouse.png')}))
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message))
const rowMeasurements=[]
const menuMeasurements=[]
const ready=async()=>{await page.waitForFunction(()=>!document.querySelector('.lf-search-filter button[type=submit]')?.disabled);await page.locator('.lf-admin-table tbody tr').first().waitFor()}
try{
 await page.goto(origin+'/admin/search');await ready()
 assert.equal(await page.locator('.lf-search-filter').getByText('場所',{exact:true}).count(),0)
 for(const name of ['号館','階']){
  const field=page.getByLabel(name,{exact:true})
  assert.equal(await field.locator('option:checked').textContent(),'未選択')
  assert(await page.locator('label').filter({hasText:name}).last().isVisible())
 }
 for(const [w,h]of [[1920,1080],[1280,720],[1024,768],[768,1024],[390,844],[375,667],[320,800]]){
  await page.setViewportSize({width:w,height:h});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  rowMeasurements.push(await page.evaluate(width=>{
    const row=document.querySelector('tbody tr'),head=document.querySelector('thead tr'),cell=row.querySelector('td'),button=row.querySelector('button')
    return {width,row:row.getBoundingClientRect().height,header:head.getBoundingClientRect().height,button:button.getBoundingClientRect().height,font:getComputedStyle(cell).fontSize}
  },w))
  if(!process.env.BEFORE){
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${w}`)
   const geometry=await page.evaluate(()=>{
    const a=document.querySelector('select[aria-label="号館"]')||document.querySelector('select[id$="buildingId"]'),b=document.querySelector('select[id$="floorId"]')
    const x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),s=document.querySelector('.a02-count select'),t=s.closest('.a02-count')
    const native=getComputedStyle(a),multi=getComputedStyle(document.querySelector('.lf-multi__trigger'))
    return {pair:Math.abs(x.y-y.y)<1&&y.x>x.x,font:getComputedStyle(s).fontSize===getComputedStyle(t).fontSize,logo:document.querySelector('.a02-logo img').naturalWidth,
      unified:native.fontSize===multi.fontSize&&native.borderRadius===multi.borderRadius&&native.borderTopColor===multi.borderTopColor&&Math.abs(x.height-document.querySelector('.lf-multi__trigger').getBoundingClientRect().height)<1}
   });assert(geometry.pair&&geometry.font&&geometry.logo>0&&geometry.unified,JSON.stringify(geometry))
   const tableLayout=await page.evaluate(()=>{
    const scroll=document.querySelector('.lf-admin-table__scroll'),cell=document.querySelector('td:has(.lf-admin-table__action)'),button=cell.querySelector('button')
    const c=cell.getBoundingClientRect(),b=button.getBoundingClientRect()
    const building=document.querySelector('select[id$="buildingId"]').getBoundingClientRect(),date=document.querySelector('input[type="date"]').getBoundingClientRect()
    return {vertical:scroll.scrollHeight-scroll.clientHeight,centerX:Math.abs(c.x+c.width/2-b.x-b.width/2),centerY:Math.abs(c.y+c.height/2-b.y-b.height/2),aligned:innerWidth<768||Math.abs(building.y-date.y)<1}
   });assert(tableLayout.vertical<=0&&tableLayout.centerX<2&&tableLayout.centerY<2&&tableLayout.aligned,JSON.stringify({w,...tableLayout}))
   await page.evaluate(()=>scrollTo(0,500));assert.equal(await page.locator('.lf-header-shell').evaluate(el=>el.getBoundingClientRect().top),0);await page.evaluate(()=>scrollTo(0,0))
  }
  await page.screenshot({path:path.join(evidence,`${process.env.BEFORE?'before':'after'}-${w}.png`),fullPage:true})
  if(!process.env.BEFORE){
   for(const name of ['号館','階']){
    const field=page.getByLabel(name,{exact:true})
    if(name==='階')await page.getByLabel('号館',{exact:true}).selectOption('1')
    await field.evaluate(el=>el.scrollIntoView({block:'end'}))
    await field.click();await page.waitForFunction(()=>document.querySelector('select:open option')?.getBoundingClientRect().height>0)
    const menu=await field.evaluate(el=>{
     const css=getComputedStyle(el,'::picker(select)'),option=el.options[0]
     return {appearance:css.appearance,height:parseFloat(css.height),maxHeight:parseFloat(css.maxHeight),optionHeight:option.getBoundingClientRect().height,font:getComputedStyle(option).fontSize}
    })
    assert.equal(menu.appearance,'base-select');assert(menu.maxHeight<=288&&menu.optionHeight>=36&&menu.optionHeight<=44,JSON.stringify(menu));assert.equal(menu.font,'16px')
    menuMeasurements.push({width:w,name,...menu})
    await field.locator('option').first().evaluate(el=>el.scrollIntoView({block:'nearest'}))
    const first=await field.locator('option').first().boundingBox()
    assert(first.x>=0&&first.x+first.width<=w+1&&first.y>=0&&first.y+first.height<=h+1,JSON.stringify({w,h,name,first}))
    await field.locator('option').last().evaluate(el=>el.scrollIntoView({block:'nearest'}))
    const last=await field.locator('option').last().boundingBox()
    assert(last.x>=0&&last.x+last.width<=w+1&&last.y>=0&&last.y+last.height<=h+1,JSON.stringify({w,h,name,last}))
    await page.screenshot({path:path.join(evidence,`menu-${name==='号館'?'building':'floor'}-${w}.png`)})
    await page.keyboard.press('Escape');assert.equal(await field.evaluate(el=>el.matches(':open')),false)
   }
   await page.getByLabel('号館',{exact:true}).selectOption('');await page.evaluate(()=>scrollTo(0,0))
  }
 }
 if(process.env.BEFORE)process.exitCode=0
 else{
 await page.setViewportSize({width:1280,height:720})
 const building=page.getByLabel('号館',{exact:true}),floor=page.getByLabel('階',{exact:true})
 await building.focus();await page.keyboard.press('Space');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter')
 assert.equal(await building.inputValue(),'1');await building.selectOption('')
 const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
 await touch.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
 await touch.route('**/api/**',mockApi)
 await touch.route('https://images.example.invalid/**',route=>route.abort())
 const touchPage=await touch.newPage();await touchPage.goto(origin+'/admin/search')
 const touchBuilding=touchPage.getByLabel('号館',{exact:true})
 await touchBuilding.tap();await touchPage.waitForFunction(()=>document.querySelector('select:open option')?.getBoundingClientRect().height>0)
 assert(await touchBuilding.locator('option').first().evaluate(el=>el.getBoundingClientRect().height>=44))
 await touchPage.screenshot({path:path.join(evidence,'menu-touch-390.png')})
 await touchBuilding.locator('option[value="1"]').tap();assert.equal(await touchBuilding.inputValue(),'1')
 await touch.close()
 assert(await floor.isDisabled());await building.selectOption('1');await floor.selectOption('12')
 await page.getByRole('button',{name:'検索',exact:true}).click();await ready()
 assert.equal(queries.at(-1).get('floorId'),'12')
 await building.selectOption('2');assert.equal(await floor.inputValue(),'');assert.deepEqual(await floor.locator('option').evaluateAll(n=>n.map(o=>o.value)),['','21'])
 await building.selectOption('3');assert(await floor.isDisabled())
 await page.getByRole('button',{name:'条件をクリア'}).click();await ready();assert.equal(await building.inputValue(),'')
 assert.equal(await building.locator('option:checked').textContent(),'未選択')
 assert.equal(await floor.locator('option:checked').textContent(),'未選択')
 await page.locator('.a02-count select').selectOption('20');await ready();assert.equal(queries.at(-1).get('size'),'20')
 assert(await page.locator('.lf-admin-table__scroll').evaluate(el=>el.scrollHeight<=el.clientHeight))
 await page.locator('.lf-admin-table tbody tr').last().scrollIntoViewIfNeeded()
 assert(await page.locator('.lf-admin-table tbody tr').last().isVisible())
 await page.getByRole('button',{name:'次のページ'}).click();await ready();assert.equal(queries.at(-1).get('page'),'1')
 phase='empty';await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByText('該当する拾得物がありません').waitFor()
 phase='error';await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByText('拾得物一覧の取得に失敗しました。時間をおいて再度お試しください。').waitFor()
 assert.deepEqual(errors,[])
 }
 await fs.writeFile(path.join(evidence,process.env.BEFORE?'row-before.json':'row-after.json'),JSON.stringify(rowMeasurements,null,2))
 await fs.writeFile(path.join(evidence,'menu-measurements.json'),JSON.stringify(menuMeasurements,null,2))
 if(!process.env.BEFORE)for(const measurement of rowMeasurements){
   assert.equal(measurement.button,measurement.width>=701?36:44)
   assert.equal(measurement.row,measurement.width>=701?48:53)
 }
 console.log('PASS A-02 visual/browser checks',JSON.stringify(rowMeasurements))
}finally{await browser.close()}
