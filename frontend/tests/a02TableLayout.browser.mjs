import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5191',evidence=process.env.UI_EVIDENCE_DIR
if(!evidence)throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence,{recursive:true})
const before=Boolean(process.env.BEFORE),measurements=[],errors=[]
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({serviceWorkers:'block'})
await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
let releaseImages
const imageGate=new Promise(resolve=>{releaseImages=resolve})
const image=await fs.readFile('src/pages/dev/assets/figma-mouse.png')
await context.route('**/api/**',route=>{
 const u=new URL(route.request().url()),p=u.pathname
 if(!p.startsWith('/api/'))return route.continue()
 const json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)})
 if(p==='/api/admin/me')return json({role:'ADMIN'})
 if(p==='/api/auth/csrf')return json({token:'fixture',headerName:'X-CSRF-TOKEN'})
 if(p==='/api/items/options')return json({categories:[{id:1,name:'電子機器'}],subcategories:[{id:10,name:'PC周辺機器',categoryId:1}],colors:[{id:1,name:'オレンジ'}],buildings:[{id:1,name:'1号館'}],floors:[{id:11,name:'1階',buildingId:1}]})
 if(p==='/api/admin/found-items')return json({items:Array.from({length:4},(_,i)=>({itemId:1501+i,itemNo:9999-i,academicYear:2026,category:'PC周辺機器',subcategory:i===1?'パソコン・タブレット周辺アクセサリー':'PC周辺機器',colors:i===1?['オレンジ','白','その他','青']:['オレンジ','白','その他'],foundDay:'2026-11-01',buildingId:1,floorId:11,foundTimeSlot:null,foundPlace:i===1?'10104教室の入口付近にある机の下（窓側の通路沿い）':'10104教室',isPublic:i%2!==0,itemStatus:['処分予定','保管中','返却済み','処分済み'][i],thumbnailImageId:101+i,thumbnailUrl:`https://a02-images.invalid/${101+i}`})),page:0,size:10,totalElements:4,totalPages:1})
 return route.fulfill({status:404})
})
await context.route('https://a02-images.invalid/**',async route=>{await imageGate;await route.fulfill({contentType:'image/png',body:image})})
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
const sizes=[[1920,1080],[1280,720],[1024,768],[768,1024],[390,844],[375,667],[320,800]]
const inspect=()=>{
 const rect=el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}}
 const row=document.querySelector('tbody tr'),cells=[...row.children],scroller=document.querySelector('.lf-admin-table__scroll')
 const photo=cells[0].querySelector('.lf-item-image'),spinner=photo.querySelector('.app-button__spinner'),message=photo.querySelector('.lf-loading>span:last-child')
 const lineCount=el=>{const range=document.createRange();range.selectNodeContents(el);return new Set([...range.getClientRects()].filter(r=>r.width>0).map(r=>Math.round(r.y))).size}
 return{width:innerWidth,columns:cells.map(c=>Number(c.getBoundingClientRect().width.toFixed(2))),row:rect(row),photo:rect(photo),photoCell:rect(cells[0]),spinner:spinner?rect(spinner):null,
  spinnerSize:spinner?[getComputedStyle(spinner).width,getComputedStyle(spinner).height]:null,spinnerColor:spinner?getComputedStyle(spinner).color:null,animation:spinner?getComputedStyle(spinner).animationName:null,messageClip:message?getComputedStyle(message).clipPath:null,
  lineCounts:cells.map(lineCount),statusLines:[...document.querySelectorAll('tbody tr')].map(r=>lineCount(r.children[8])),colorCounts:[...document.querySelectorAll('tbody tr')].map(r=>r.children[5].querySelectorAll('.lf-admin-table__color').length),colorTokens:[...cells[5].querySelectorAll('.lf-admin-table__color')].map(s=>({text:s.textContent,lines:lineCount(s)})),
  vertical:scroller.scrollHeight-scroller.clientHeight,horizontal:scroller.scrollWidth>scroller.clientWidth,pageOverflow:document.documentElement.scrollWidth>innerWidth,
  location:cells[6].textContent,longLocation:document.querySelectorAll('tbody tr')[1].children[6].textContent,cellFont:getComputedStyle(cells[3]).fontSize,button:rect(cells[10].querySelector('button')),buttonCell:rect(cells[10])}
}
try{
 await page.setViewportSize({width:1920,height:1080});await page.goto(origin+'/admin/search',{waitUntil:'domcontentloaded'});await page.locator('tbody tr').first().waitFor();await page.locator('tbody .lf-loading').first().waitFor()
 for(const [width,height]of sizes){
  await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const m=await page.evaluate(inspect);measurements.push(m)
  if(!before){
   assert(!m.pageOverflow&&m.vertical<=0,JSON.stringify(m))
   assert(m.spinner);assert.deepEqual(m.spinnerSize,['20px','20px'])
   assert.equal(m.messageClip,'inset(50%)');assert.notEqual(m.animation,'none')
   assert.equal(m.spinnerColor,'rgb(221, 107, 32)')
   assert(Math.abs(m.spinner.x+m.spinner.width/2-m.photo.x-m.photo.width/2)<1)
   assert(Math.abs(m.spinner.y+m.spinner.height/2-m.photo.y-m.photo.height/2)<1)
   for(const index of [1,2,3,4,6,7,8,9])assert.equal(m.lineCounts[index],1,`unwanted wrap ${width} column ${index}`)
   assert(m.columns[6]>m.columns[3]);assert.equal(m.location.replace(/\s/g,''),'1号館1階10104教室')
   assert(m.longLocation.includes('10104教室の入口付近にある机の下（窓側の通路沿い）'))
   assert.equal(m.colorTokens.length,3);assert(m.colorTokens.every(t=>t.lines===1))
   assert.deepEqual(m.colorCounts,[3,4,3,3]);assert(m.statusLines.every(lines=>lines===1))
   assert(m.photo.x-m.photoCell.x>=1&&m.photoCell.right-m.photo.right>=1)
   assert(m.photo.y-m.photoCell.y>=1&&m.photoCell.bottom-m.photo.bottom>=1)
   assert(m.photo.width>38);assert.equal(m.photo.height,width<=700?48:44)
   assert(Math.abs(m.button.x+m.button.width/2-m.buttonCell.x-m.buttonCell.width/2)<2)
   assert(Math.abs(m.button.y+m.button.height/2-m.buttonCell.y-m.buttonCell.height/2)<2)
   if(width<1120)assert(m.horizontal)
  }
  await page.screenshot({path:path.join(evidence,`${before?'before':'table-after'}-loading-${width}.png`),fullPage:true})
 }
 releaseImages();await page.waitForFunction(()=>[...document.querySelectorAll('tbody img')].every(img=>img.naturalWidth>0)&&!document.querySelector('tbody .lf-loading'))
 for(const [width,height]of sizes){
  await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const loaded=await page.evaluate(inspect),pending=measurements.find(m=>m.width===width)
  if(!before){assert.equal(loaded.row.height,pending.row.height);assert.equal(await page.locator('tbody .app-button__spinner').count(),0)
   assert.equal(await page.locator('tbody img').first().evaluate(img=>getComputedStyle(img).objectFit),'contain')}
  await page.screenshot({path:path.join(evidence,`${before?'before':'table-after'}-${width}.png`),fullPage:true})
  if(!before&&width<1120){
   await page.locator('tbody tr').first().locator(':scope > *').nth(6).scrollIntoViewIfNeeded()
   await page.screenshot({path:path.join(evidence,`place-after-${width}.png`)})
   assert(await page.locator('.lf-admin-table__scroll').evaluate(el=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft>0}))
   await page.locator('.lf-admin-table__scroll').evaluate(el=>{el.scrollLeft=0});await page.evaluate(()=>scrollTo(0,0))
  }
 }
 assert.deepEqual(errors,[]);console.log(`PASS A-02 table layout ${before?'baseline':'updated'}: 7 sizes, loading/loaded, no runtime errors`)
}catch(error){await fs.writeFile(path.join(evidence,'layout-error.txt'),`${error.stack}\n${errors.join('\n')}\n${await page.locator('body').innerText()}`);throw error}
finally{releaseImages();await fs.writeFile(path.join(evidence,before?'width-before.json':'width-after.json'),JSON.stringify(measurements,null,2));await browser.close()}
