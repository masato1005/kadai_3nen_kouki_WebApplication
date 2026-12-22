import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5186',evidence=process.env.UI_EVIDENCE_DIR
if(!evidence)throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const image=await fs.readFile('src/pages/dev/assets/figma-mouse.png'),results=[]
try{
 for(const audience of ['student','adminPreview'])for(const [width,height]of [[1920,1080],[1280,720],[1024,768],[768,1024],[390,844],[375,667],[320,800]]){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'})
  await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
  let release,releaseList,listReleased=false,detailCalls=0,status=200
  const listGate=new Promise(resolve=>{releaseList=()=>{listReleased=true;resolve()}})
  const colors=width>=1024?['赤','青','白']:width===320?[]:['黒','未定義','透明']
  const item={itemId:1501,itemNo:101,academicYear:2026,category:'傘',subcategory:null,colors,isBookmarked:audience==='student'?false:null}
  await context.route('**/api/**',async route=>{
   const p=new URL(route.request().url()).pathname
   if(!p.startsWith('/api/'))return route.continue()
   const json=(body,code=200)=>route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(body)})
   if(p==='/api/admin/me')return json({role:'ADMIN'})
   if(p==='/api/students/me')return json({studentId:'test001',name:'テスト学生'})
   if(p==='/api/auth/csrf')return json({token:'fixture',headerName:'X-CSRF-TOKEN'})
   if(p==='/api/items/options')return json({categories:[],subcategories:[],colors:[]})
   if(p==='/api/found-items'){
    if(!listReleased)await listGate
    return json({items:Array.from({length:20},(_,i)=>({...item,itemId:1501+i,thumbnailImageId:101,thumbnailUrl:'https://images.example.invalid/photo'})),page:0,size:20,totalElements:20,totalPages:1})
   }
   if(/^\/api\/found-items\/\d+$/.test(p)){
    detailCalls++;await new Promise(resolve=>{release=resolve})
    return json({...item,itemId:Number(p.split('/').at(-1)),imageIds:[101],images:[{imageId:101,url:'https://images.example.invalid/photo'}]},status)
   }
   return json({},404)
  })
  await context.route('https://images.example.invalid/**',r=>r.fulfill({status:200,contentType:'image/png',body:image}))
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
  try{
   await page.goto(origin+(audience==='student'?'/student/items':'/admin/student-view'))
   const loadingStyle=el=>{
    const s=getComputedStyle(el),spinner=getComputedStyle(el.querySelector('.app-button__spinner'))
    return {color:s.color,font:s.font,gap:s.gap,align:s.alignItems,direction:s.flexDirection,
      width:spinner.width,height:spinner.height,border:spinner.border,animation:spinner.animationName,
      duration:spinner.animationDuration,timing:spinner.animationTimingFunction,iterations:spinner.animationIterationCount}
   }
   const listLoading=page.locator('.lf-item-grid-region > .lf-loading');await listLoading.waitFor()
   const reference=await listLoading.evaluate(loadingStyle)
   assert.equal(await listLoading.innerText(),'読み込み中です');releaseList()
   const card=page.locator('.lf-item-card').last();await card.waitFor();await card.scrollIntoViewIfNeeded()
   // Synchronous calls verify the request guard even before the dialog's effect runs.
   await card.locator('.lf-item-card__open').evaluate(el=>{el.click();el.click();el.click()})
   const overlay=page.locator('.s01-detail-loading[open]');await overlay.waitFor()
   assert.deepEqual(await overlay.locator('.lf-loading').evaluate(loadingStyle),reference)
   assert.equal(await overlay.locator('.lf-loading').innerText(),'詳細を読み込み中です')
   const boxStyle=await overlay.evaluate(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow,outline:s.outlineStyle}})
   assert.deepEqual(boxStyle,{background:'rgba(0, 0, 0, 0)',border:'0px',shadow:'none',outline:'none'})
   assert.equal(detailCalls,1)
   const geometry=await overlay.evaluate(el=>{
    const r=el.getBoundingClientRect(),loading=el.querySelector('.lf-loading')
    return {x:Math.abs(r.x+r.width/2-innerWidth/2),y:Math.abs(r.y+r.height/2-innerHeight/2),backdrop:getComputedStyle(el,'::backdrop').backgroundColor,opacity:getComputedStyle(loading).opacity,focused:el.contains(document.activeElement),scroll:document.body.style.overflow}
   })
   assert(geometry.x<1&&geometry.y<1,JSON.stringify(geometry));assert.equal(geometry.backdrop,'rgba(255, 255, 255, 0.4)');assert.equal(geometry.opacity,'1');assert(geometry.focused);assert.equal(geometry.scroll,'hidden')
   await page.keyboard.press('Tab');await page.keyboard.press('Enter');assert.equal(detailCalls,1)
   await page.keyboard.press('Escape');assert(await overlay.isVisible())
   await page.screenshot({path:path.join(evidence,`${audience}-loading-${width}.png`)})
   release();const detail=page.getByRole('dialog',{name:'落とし物の詳細',exact:true});await detail.waitFor();assert.equal(await overlay.count(),0)
   const swatches=detail.locator('.lf-color-swatch');assert.equal(await swatches.count(),colors.length)
   for(const color of colors){
    const cardStyle=await card.locator(`[data-color-name="${color}"]`).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,pattern:getComputedStyle(el).backgroundImage,border:getComputedStyle(el).borderTopWidth}))
    const detailStyle=await detail.locator(`[data-color-name="${color}"]`).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,pattern:getComputedStyle(el).backgroundImage,border:getComputedStyle(el).borderTopWidth}))
    assert.deepEqual(detailStyle,cardStyle);assert.equal(detailStyle.border,'1px')
    if(color==='赤')assert.equal(detailStyle.bg,'rgb(211, 47, 47)')
    if(color==='青')assert.equal(detailStyle.bg,'rgb(21, 101, 192)')
    if(color==='白')assert.equal(detailStyle.bg,'rgb(255, 255, 255)')
    if(color==='黒')assert.equal(detailStyle.bg,'rgb(0, 0, 0)')
    if(color==='未定義')assert.match(detailStyle.pattern,/gradient/)
   }
   await page.screenshot({path:path.join(evidence,`${audience}-detail-${width}.png`)})
   await page.keyboard.press('Escape');assert.equal(await detail.count(),0)
   for(const code of [500,404]){
    status=code;await card.locator('.lf-item-card__open').click();await overlay.waitFor()
    const expected=detailCalls;release();await overlay.waitFor({state:'hidden'})
    await page.getByRole('alert').first().waitFor();assert.equal(detailCalls,expected)
    assert.equal(await page.locator('.lf-item-detail-modal[open]').count(),0)
   }
   assert.deepEqual(errors,[]);results.push({audience,width,colors,detailCalls,pass:true})
  }finally{await context.close()}
 }
 console.log(`PASS ${results.length} detail UI viewport groups (success, 500, 404, colors, keyboard, duplicate requests)`)
}finally{await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify(results,null,2))}
