import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5191',evidence=process.env.UI_EVIDENCE_DIR
if(!evidence)throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence,{recursive:true})
const image=await fs.readFile('src/pages/dev/assets/figma-mouse.png')
const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'})
await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
const statuses=['保管中','処分予定','返却済み','処分済み'],queries=[],calls=[],checks=[],errors=[]
const fixtures=Array.from({length:47},(_,i)=>({itemId:1501+i,itemNo:i<2?101:102+i,academicYear:i===1?2025:2026,
 category:i%2?'文房具':'電子機器',subcategory:i%4===0?'マウス':'USBメモリ',colors:[i%2?'白':'黒'],isPublic:i%2===0,itemStatus:statuses[i%4],
 foundDay:i===1?'2025-11-01':'2026-11-01',buildingId:i%2?2:1,floorId:i%2?21:11,foundTimeSlot:null,foundPlace:null,
 thumbnailImageId:101+i,thumbnailUrl:`https://images.example.invalid/original-${101+i}`}))
let phase='normal',optionsFail=false,authenticated=true,reissues=0,imageRequests=0,imageMode='same'
await context.route('**/api/**',async route=>{
 const u=new URL(route.request().url()),p=u.pathname,method=route.request().method(),q=u.searchParams
 if(!p.startsWith('/api/'))return route.continue()
 calls.push({p,method})
 const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
 if(p==='/api/auth/csrf')return json({token:'fixture',headerName:'X-CSRF-TOKEN'})
 if(p==='/api/admin/me')return json(authenticated?{role:'ADMIN'}:{},authenticated?200:401)
 if(p==='/api/auth/logout'){assert.equal(method,'POST');assert.equal(route.request().headers()['x-csrf-token'],'fixture');authenticated=false;return route.fulfill({status:204})}
 if(p==='/api/items/options')return optionsFail?json({},500):json({categories:[{id:1,name:'電子機器'},{id:2,name:'文房具'}],subcategories:[{id:10,name:'マウス',categoryId:1},{id:11,name:'USBメモリ',categoryId:1},{id:20,name:'ペン',categoryId:2}],colors:[{id:1,name:'黒'},{id:2,name:'白'}],buildings:[{id:1,name:'1号館'},{id:2,name:'2号館'},{id:3,name:'屋外'}],floors:[{id:11,name:'1階',buildingId:1},{id:21,name:'2階',buildingId:2}]})
 if(p==='/api/admin/found-items'){
  queries.push(new URLSearchParams(q));const size=Number(q.get('size')),page=Number(q.get('page'))
  await new Promise(r=>setTimeout(r,phase==='race'&&size===10?400:30))
  if(phase==='error')return json({},500)
  assert(!q.has('status')||statuses.includes(q.get('status')))
  if(q.has('itemNo'))assert.deepEqual([...q.keys()].sort(),['itemNo','page','size'])
  let filtered=fixtures.filter(item=>q.has('itemNo')?item.itemNo===Number(q.get('itemNo')):
   (!q.has('categoryId')||item.category===(q.get('categoryId')==='1'?'電子機器':'文房具'))&&
   (!q.has('subcategoryIds')||q.getAll('subcategoryIds').includes(item.subcategory==='マウス'?'10':'11'))&&
   (!q.has('colorIds')||q.getAll('colorIds').includes(item.colors[0]==='黒'?'1':'2'))&&
   (!q.has('buildingId')||item.buildingId===Number(q.get('buildingId')))&&(!q.has('floorId')||item.floorId===Number(q.get('floorId')))&&
   (!q.has('foundDay')||item.foundDay===q.get('foundDay'))&&(!q.has('status')||item.itemStatus===q.get('status')))
  if(phase==='empty')filtered=[]
  return json({items:filtered.slice(page*size,page*size+size),page,size,totalElements:filtered.length,totalPages:Math.ceil(filtered.length/size)})
 }
 if(p==='/api/images/101'){reissues++;return imageMode==='api-fail'?json({},500):json({imageId:101,url:`https://images.example.invalid/${imageMode==='different'?'new':'original'}-101`})}
 if(p==='/api/found-items')return json({items:[],page:0,size:20,totalElements:0,totalPages:0})
 return json({},404)
})
await context.route('https://images.example.invalid/**',route=>{
 const target=route.request().url().endsWith('-101')
 if(target)imageRequests++
 return target&&(imageRequests===1||imageMode==='fail')?route.fulfill({status:403}):route.fulfill({status:200,contentType:'image/png',body:image})
})
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
const ready=async()=>{await page.waitForFunction(()=>Boolean(document.querySelector('.a02-screen button[type=submit]'))&&!document.querySelector('.a02-screen button[type=submit]').disabled);await page.locator('tbody tr').first().waitFor()}
const apply=async name=>{
 const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/found-items')
 await page.getByRole('button',{name,exact:true}).click();await (await response).finished()
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 await ready()
}
const search=()=>apply('検索')
const clear=()=>apply('条件をクリア')
const check=async(name,fn)=>{await fn();checks.push(name)}
try{
 await page.goto(origin+'/admin/search');await ready()
 await check('initial unfiltered, all four states, private/public, same No with different dates, photos',async()=>{
  assert.deepEqual([...queries[0]], [['page','0'],['size','10']]);assert.equal(await page.locator('tbody tr').count(),10)
  for(const status of statuses)assert(await page.locator('tbody').getByText(status,{exact:true}).count()>0)
  assert(await page.locator('tbody').getByText('非公開',{exact:true}).count()>0)
  assert(await page.locator('tbody').getByText('公開',{exact:true}).count()>0)
  assert.equal(await page.locator('tbody tr[data-item-id="1502"] time').innerText(),'2025-11-01')
  await page.waitForFunction(()=>document.querySelector('tbody tr .lf-item-image img')?.naturalWidth>0)
  assert.equal(reissues,1);assert.equal(imageRequests,2)
 })
 await check('classification OR arrays and AND fields retained through page and size changes',async()=>{
  await page.getByRole('button',{name:'電子機器',exact:true}).click()
  await page.locator('.lf-multi__trigger').first().click()
  await page.getByRole('checkbox',{name:'マウス',exact:true}).check();await page.getByRole('checkbox',{name:'USBメモリ',exact:true}).check();await page.keyboard.press('Escape')
  await page.locator('.lf-multi__trigger').nth(1).click();await page.getByRole('checkbox',{name:'黒',exact:true}).check();await page.getByRole('checkbox',{name:'白',exact:true}).check();await page.keyboard.press('Escape')
  await search();let q=queries.at(-1);assert.equal(q.get('categoryId'),'1');assert.deepEqual(q.getAll('subcategoryIds'),['10','11']);assert.deepEqual(q.getAll('colorIds'),['1','2'])
  await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready();q=queries.at(-1);assert.equal(q.get('page'),'1');assert.equal(q.get('categoryId'),'1')
  await page.getByLabel('1ページの表示件数').selectOption('20');await ready();assert.equal(queries.at(-1).get('page'),'0');assert.equal(queries.at(-1).get('categoryId'),'1')
  await page.getByRole('button',{name:'文房具',exact:true}).click();await page.locator('.lf-multi__trigger').first().click();assert.equal(await page.getByRole('checkbox',{name:'マウス',exact:true}).count(),0);assert.equal(await page.locator('.lf-multi__panel input:checked').count(),0);await page.keyboard.press('Escape')
  await clear()
 })
 await check('location cascade/date/status scalar; No priority across years; reset unfiltered',async()=>{
  const building=page.getByLabel('号館',{exact:true}),floor=page.getByLabel('階',{exact:true})
  assert(await floor.isDisabled());await building.selectOption('1');await floor.selectOption('11');await building.selectOption('2');assert.equal(await floor.inputValue(),'');assert.deepEqual(await floor.locator('option').evaluateAll(ns=>ns.map(n=>n.value)),['','21'])
  await building.selectOption('3');assert(await floor.isDisabled());await building.selectOption('1');await floor.selectOption('11')
  await page.getByLabel('拾得日',{exact:true}).fill('2026-11-01');await page.getByLabel('ステータス',{exact:true}).selectOption('保管中')
  await search();const locationQuery=queries.at(-1)
  for(const [key,value]of [['buildingId','1'],['floorId','11'],['foundDay','2026-11-01'],['status','保管中']])assert.equal(locationQuery.get(key),value)
  await page.getByLabel('ステータス',{exact:true}).selectOption('処分予定')
  await page.getByPlaceholder('拾得物ナンバーを入力').fill('101');await search();assert.equal(await page.locator('tbody tr').count(),2);assert.equal(queries.at(-1).get('status'),null)
  await clear();assert.equal(await building.inputValue(),'');assert.equal(await floor.inputValue(),'');assert.equal(await page.getByLabel('ステータス',{exact:true}).inputValue(),'');assert.deepEqual([...queries.at(-1).keys()],['page','size'])
  for(const status of statuses){await page.getByLabel('ステータス',{exact:true}).selectOption(status);await search();assert.equal(queries.at(-1).get('status'),status)}
  await clear()
 })
 await check('10/20/50/100 and stale requests never replace newest results',async()=>{
  for(const size of ['10','20','50','100']){await page.getByLabel('1ページの表示件数').selectOption(size);await ready();assert.equal(queries.at(-1).get('size'),size);assert.equal(queries.at(-1).get('page'),'0')}
  phase='race';const old=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/found-items'&&new URL(r.url()).searchParams.get('size')==='10')
  await page.getByLabel('1ページの表示件数').selectOption('10');await page.getByLabel('1ページの表示件数').selectOption('20');await ready();await old
  assert.equal(await page.locator('tbody tr').count(),20);phase='normal'
 })
 await check('loading, empty, server error and options error',async()=>{
  phase='empty';await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByText('該当する拾得物がありません',{exact:true}).waitFor()
  phase='error';await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByRole('alert').first().waitFor()
  phase='normal';await clear();optionsFail=true;await page.reload();await page.getByText('選択肢の取得に失敗しました。画面を再読み込みしてください。').first().waitFor();assert(await page.getByLabel('号館',{exact:true}).isDisabled());optionsFail=false;await page.reload();await ready()
 })
 await check('API-10 different/same URL, second failure, API failure, one reissue',async()=>{
  for(const mode of ['different','fail','api-fail']){imageMode=mode;imageRequests=0;reissues=0;await page.reload();await ready()
   if(mode==='different')await page.waitForFunction(()=>document.querySelector('tbody tr .lf-item-image img')?.naturalWidth>0)
   else {
    if(mode==='fail')for(let attempt=0;imageRequests<2&&attempt<100;attempt++)await page.waitForTimeout(20)
    await page.locator('tbody tr').first().getByText('写真を読み込めませんでした',{exact:true}).waitFor()
   }
   assert.equal(reissues,1);assert.equal(imageRequests,mode==='api-fail'?1:2)
  }imageMode='same';imageRequests=0;reissues=0;await page.reload();await ready()
 })
 await check('A-03 uses internal itemId; admin navigation and logout',async()=>{
  await page.locator('tbody tr[data-item-id="1501"]').getByRole('button',{name:/編集・返却/}).click();await page.waitForURL('**/admin/manage?itemId=1501')
  for(const [label,url]of [['拾得物登録','register'],['拾得物処分','dispose'],['学生画面閲覧','student-view']]){await page.goto(origin+'/admin/search');await ready();await page.getByRole('link',{name:label,exact:true}).click();await page.waitForURL('**/admin/'+url)}
  await page.goto(origin+'/admin/search');await ready();await page.getByRole('button',{name:'ログアウト',exact:true}).click();await page.getByRole('dialog',{name:'ログアウトしますか？'}).getByRole('button',{name:'ログアウト',exact:true}).click();await page.waitForURL('**/admin/login')
  assert(calls.some(c=>c.p==='/api/auth/logout'));assert.deepEqual(errors,[])
 })
 console.log(`PASS ${checks.length} A-02 compliance groups`)
}finally{await fs.writeFile(path.join(evidence,'compliance-results.json'),JSON.stringify({checks,queries:queries.map(q=>q.toString()),calls,errors},null,2));await browser.close()}
