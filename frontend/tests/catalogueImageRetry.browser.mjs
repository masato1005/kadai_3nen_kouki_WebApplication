import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = process.env.UI_PREVIEW_URL || 'http://localhost:5186'
const evidence = process.env.UI_EVIDENCE_DIR
if (!evidence) throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence, {recursive:true})
const photo = await fs.readFile('src/pages/dev/assets/figma-mouse.png')
const browser = await chromium.launch({channel:'chrome',headless:true})
const results=[]
try {
 for(const audience of ['student','adminPreview']) for(const target of ['card','detail']) {
  for(const scenario of ['initial','different','same','same-fail','different-fail','api-fail']) {
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:768}})
   await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
   const targetId=target==='card'?1:2
   const original=`https://images.example.invalid/photo-${targetId}?signature=fixture`
   const replacement=scenario.startsWith('different')?`${original}-new`:original
   let reissues=0, imageRequests=0
   const urls=[],errors=[],apiCalls=[]
   await context.route('**/api/**',async route=>{
    const p=new URL(route.request().url()).pathname
    if(!p.startsWith('/api/'))return route.continue()
    apiCalls.push(p)
    const send=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
    const item={itemId:1501,itemNo:101,academicYear:2026,category:'電子機器',subcategory:'マウス',colors:['黒'],isBookmarked:audience==='student'?false:null}
    if(p==='/api/admin/me')return send({role:'ADMIN'})
    if(p==='/api/auth/csrf')return send({token:'fixture',headerName:'X-CSRF-TOKEN'})
    if(p==='/api/students/me')return send({studentId:'test0001',name:'テスト学生'})
    if(p==='/api/items/options')return send({categories:[],subcategories:[],colors:[]})
    if(p==='/api/found-items')return send({items:[{...item,thumbnailImageId:1,thumbnailUrl:'https://images.example.invalid/photo-1?signature=fixture'}],page:0,size:20,totalElements:1,totalPages:1})
    if(p==='/api/found-items/1501')return send({...item,imageIds:[2],images:[{imageId:2,url:'https://images.example.invalid/photo-2?signature=fixture'}]})
    if(p===`/api/images/${targetId}`){
     reissues++;await new Promise(r=>setTimeout(r,120))
     return scenario==='api-fail'?send({},500):send({imageId:targetId,url:replacement})
    }
    throw Error(`Unexpected API: ${p}`)
   })
   await context.route('https://images.example.invalid/**',route=>{
    const url=route.request().url()
    if(!url.includes(`photo-${targetId}?`))return route.fulfill({status:200,contentType:'image/png',body:photo})
    imageRequests++;urls.push(url)
    const fail=scenario!=='initial'&&(imageRequests===1||scenario.endsWith('-fail'))
    return fail?route.fulfill({status:403}):route.fulfill({status:200,contentType:'image/png',body:photo})
   })
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
   const reissued=scenario==='initial'?null:page.waitForResponse(r=>new URL(r.url()).pathname===`/api/images/${targetId}`)
   try {
    await page.goto(origin+(audience==='student'?'/student/items':'/admin/student-view'))
    await page.locator('.lf-item-card').waitFor()
    if(target==='detail')await page.locator('.lf-item-card__open').click()
    const image=page.locator(target==='card'?'.lf-item-card .lf-item-image':'.lf-item-detail .lf-item-image')
    // Wait for the explicit API response and resulting React/image events, not just the first error.
    if(reissued)await reissued
    const expectedRequests=scenario==='initial'||scenario==='api-fail'?1:2
    const deadline=Date.now()+5000
    while(imageRequests<expectedRequests&&Date.now()<deadline)await new Promise(r=>setTimeout(r,20))
    if(scenario.endsWith('-fail'))await image.getByText('写真を読み込めませんでした',{exact:true}).waitFor()
    else await page.waitForFunction(selector=>{
      const img=document.querySelector(selector+' img');return img?.complete&&img.naturalWidth>0
    },target==='card'?'.lf-item-card .lf-item-image':'.lf-item-detail .lf-item-image')
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    assert.equal(reissues,scenario==='initial'?0:1)
    assert.equal(imageRequests,scenario==='initial'||scenario==='api-fail'?1:2)
    assert.deepEqual(urls,scenario==='initial'||scenario==='api-fail'?[original]:[original,replacement])
    if(audience==='adminPreview')assert(!apiCalls.some(p=>p==='/api/students/me'||p.startsWith('/api/bookmarks')))
    assert.deepEqual(errors,[])
    results.push({audience,target,scenario,reissues,imageRequests,pass:true})
    if(target==='detail'&&scenario==='same')await page.screenshot({path:path.join(evidence,`${audience}-same-url.png`)})
   } finally { await context.close() }
  }
 }
 console.log(`PASS ${results.length} image retry cases (A-06/S-01, card/detail)`)
} finally {
 await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify(results,null,2))
 await browser.close()
}
