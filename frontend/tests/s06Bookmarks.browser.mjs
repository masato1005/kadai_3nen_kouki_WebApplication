import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.UI_PREVIEW_URL||'http://127.0.0.1:5201',evidence=process.env.UI_EVIDENCE_DIR
await fs.mkdir(evidence,{recursive:true})
const photo=await fs.readFile('src/pages/dev/assets/figma-mouse.png')
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[]
for(const width of (process.env.S06_WIDTH ? [Number(process.env.S06_WIDTH)] : [1920,1280,768,390])){
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'})
 const calls=[],queries=[],errors=[]
 const initial=()=>Array.from({length:23},(_,i)=>({itemId:i+1,itemNo:101+i,academicYear:2026,category:'電子機器',subcategory:'マウス',colors:['黒'],displayState:'PUBLIC_HELD',available:true,thumbnailImageId:101+i,thumbnailUrl:'https://images.example.invalid/'+(101+i)})).map(i=>[2,3].includes(i.itemId)?{...i,displayState:i.itemId===2?'PRIVATE_HELD':'NOT_HELD',available:false,category:null,subcategory:null,colors:null,thumbnailImageId:null,thumbnailUrl:null}:i)
 let undoFailure=false, items=initial(),listFailure=false,detailFailure=0,deleteFailure=false,imageFailure=false,alwaysFail=false,reissues=0,auth=true,nextDelay=0,initialLoading=true
 const detailData=id=>({...items.find(i=>i.itemId===id),isBookmarked:true,imageIds:[101,102],images:[{imageId:101,url:'https://images.example.invalid/101'},{imageId:102,url:'https://images.example.invalid/102'}]})
 await context.route('**/api/**',async r=>{
  const u=new URL(r.request().url()),p=u.pathname,m=r.request().method(),q=u.searchParams
  if(!p.startsWith('/api/'))return r.continue()
  calls.push({p,m})
  const json=(body,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{})
  if(p==='/api/students/me')return json(auth?{studentId:'test0001',name:'テスト学生'}:{},auth?200:401)
  if(p==='/api/auth/csrf')return json({token:'fixture-only',headerName:'X-CSRF-TOKEN'})
  if(p==='/api/auth/logout'){assert.equal(r.request().headers()['x-csrf-token'],'fixture-only');auth=false;return r.fulfill({status:204})}
  if(p==='/api/items/options')return json({categories:[{id:1,name:'電子機器'},{id:2,name:'文房具'}],subcategories:[{id:10,categoryId:1,name:'マウス'},{id:11,categoryId:1,name:'USB'}],colors:[{id:1,name:'黒'},{id:2,name:'白'}]})
  if(p==='/api/bookmarks'&&m==='GET'){
   queries.push(u.search)
   if(listFailure===401){auth=false;return json({},401)}
   if(listFailure==='network')return r.abort()
   if(listFailure)return json({message:'SECRET_SQL token=secret'},500)
   const filtered=q.has('categoryId')||q.has('subcategoryIds')||q.has('colorIds')
   const selected=items.filter(i=>!filtered||i.displayState==='PUBLIC_HELD')
   const page=Number(q.get('page')),snapshot={items:selected.slice(page*20,page*20+20),page,size:20,totalElements:selected.length,totalPages:Math.ceil(selected.length/20)}
   const wait=initialLoading?650:nextDelay;nextDelay=0;await new Promise(resolve=>setTimeout(resolve,wait))
   return json(snapshot)
  }
  if(p==='/api/bookmarks'&&m==='POST'){
   assert.equal(r.request().headers()['x-csrf-token'],'fixture-only')
   await new Promise(resolve=>setTimeout(resolve,80))
   if(undoFailure){undoFailure=false;return json({},500)}
   const id=JSON.parse(r.request().postData()).itemId, original=initial().find(i=>i.itemId===id)
   if(original.displayState!=='PUBLIC_HELD')return json({},404)
   if(!items.some(i=>i.itemId===id))items.unshift(original)
   return json({itemId:id},201)
  }
  if(p.startsWith('/api/bookmarks/')&&m==='DELETE'){
   assert.equal(r.request().headers()['x-csrf-token'],'fixture-only')
   await new Promise(resolve=>setTimeout(resolve,80))
   if(deleteFailure){deleteFailure=false;return json({message:'SECRET_SQL'},500)}
   items=items.filter(i=>i.itemId!==Number(p.split('/').at(-1)))
   return r.fulfill({status:204})
  }
  if(p.startsWith('/api/found-items/')){
   if(detailFailure==='network')return r.abort()
   if(detailFailure)return json({message:'SECRET_SQL'},detailFailure)
   const id=Number(p.split('/').at(-1)),item=items.find(i=>i.itemId===id)
   return item?.displayState==='PUBLIC_HELD'?json(detailData(id)):json({},404)
  }
  if(p==='/api/found-items')return json({items:[],page:0,size:20,totalElements:0,totalPages:0})
  if(p.startsWith('/api/images/')){reissues++;const id=Number(p.split('/').at(-1));return json({imageId:id,url:'https://images.example.invalid/retry-'+id})}
  return json({},404)
 })
 await context.route('https://images.example.invalid/**',r=>{
  if((imageFailure&&r.request().url()==='https://images.example.invalid/102')||(alwaysFail&&r.request().url().includes('102')))return r.fulfill({status:403})
  return r.fulfill({status:200,contentType:'image/png',body:photo})
 })
 const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
 const cards=()=>page.locator('.s06-page .lf-item-card'),card=no=>cards().filter({has:page.locator('.lf-item-card__number-text',{hasText:'No.'+no})})
 const detail=()=>page.getByRole('dialog',{name:'落とし物の詳細',exact:true})
 const ready=async()=>{await page.waitForFunction(()=>document.querySelector('.s06-page')&&!document.querySelector('.s06-page [aria-busy=true]:not(dialog)'));await page.waitForTimeout(80)}
 const reload=async()=>{await page.goto(origin+'/student/bookmarks');await ready()}
 const close=()=>page.keyboard.press('Escape')
 async function check(category,name,fn){if(process.env.S06_CASE&&name!==process.env.S06_CASE)return;await fn();results.push({width,category,name,pass:true});console.log('PASS',width,name)}
 try{
 await page.goto(origin+'/student/bookmarks')
 await page.getByText('読み込み中です',{exact:true}).waitFor()
 initialLoading=false;await ready();results.push({width,category:'一覧・ページング',name:'loading',pass:true})
 await check('一覧・ページング','initial',async()=>{
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(queries[0],'?page=0');assert.equal(await cards().count(),20)
  assert.deepEqual(await cards().locator('.lf-item-card__number-text').allInnerTexts(),Array.from({length:20},(_,i)=>'No.'+(101+i)))
  assert(!await card(101).innerText().then(t=>t.includes('2026')))
  await page.screenshot({path:path.join(evidence,width+'-normal.png')})
 })
 await check('レスポンシブ','filter-toggle',async()=>{
  const toggle=page.locator('.lf-search-filter__toggle');await toggle.click()
  if(width<=600){assert.equal(await toggle.innerText(),'絞り込み設定');assert.equal(await toggle.evaluate(el=>el.getBoundingClientRect().height),48)}
  await page.screenshot({path:path.join(evidence,width+'-collapsed.png')})
  await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true')
 })
 await check('公開・制限カード','privacy',async()=>{
  for(const no of [102,103]){
   assert.equal(await card(no).locator('img[src^="https:"]').count(),0)
   assert.deepEqual((await card(no).innerText()).trim().split(/\s+/), no === 102 ? ['非表示中', 'No.102'] : ['No.103'])
  }
 })
 await check('制限付きポップアップ','restricted',async()=>{
  const before=calls.filter(c=>c.p.startsWith('/api/found-items/')).length
  for(const no of [102,103]){
   await card(no).locator('.lf-item-card__open').click();await detail().waitFor()
   assert((await detail().innerText()).includes('2026年度'))
   assert(!/電子機器|マウス|SECRET|写真/.test(await detail().innerText()))
   assert.equal(await detail().locator('.lf-item-detail__classification,.lf-item-detail__colors,img[src^="https:"]').count(),0)
   await close()
  }
  assert.equal(calls.filter(c=>c.p.startsWith('/api/found-items/')).length,before)
 })
 await check('分類検索・クリア','draft-applied-search-clear',async()=>{
  const before=queries.length;
  await page.getByRole('button',{name:'電子機器',exact:true}).click();await page.waitForTimeout(150);
  assert.equal(queries.length,before);assert.equal(await card(102).count(),1)
  await page.locator('.lf-multi__trigger').first().click();for(const name of ['マウス','USB'])await page.getByRole('checkbox',{name,exact:true}).check();await close()
  assert.equal(queries.length,before)
  await page.locator('.lf-multi__trigger').nth(1).click();for(const name of ['黒','白'])await page.getByRole('checkbox',{name,exact:true}).check();await close()
  assert.equal(queries.length,before);assert.equal(await cards().count(),20)
  await page.getByRole('button',{name:'検索',exact:true}).click();await ready()
  let q=new URLSearchParams(queries.at(-1));assert.equal(q.get('categoryId'),'1');assert.deepEqual(q.getAll('subcategoryIds'),['10','11']);assert.deepEqual(q.getAll('colorIds'),['1','2']);assert.equal(q.get('page'),'0')
  assert.equal(await card(102).count(),0)
  const applied=queries.length
  await page.getByRole('button',{name:'文房具',exact:true}).click()
  await page.locator('.lf-multi__trigger').first().click();assert.equal(await page.getByRole('checkbox',{name:'マウス',exact:true}).count(),0);await close()
  assert.equal(queries.length,applied)
  await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready()
  q=new URLSearchParams(queries.at(-1));assert.equal(q.get('categoryId'),'1');assert.deepEqual(q.getAll('subcategoryIds'),['10','11']);assert.equal(q.get('page'),'1')
  await page.getByRole('button',{name:'検索',exact:true}).click();await ready();q=new URLSearchParams(queries.at(-1));assert.equal(q.get('page'),'0');assert.equal(q.get('categoryId'),'2');assert(!q.has('subcategoryIds'))
  let count=queries.length
  await page.getByRole('button',{name:'条件をクリア',exact:true}).click();await page.waitForTimeout(100);assert.equal(queries.length,count);assert.equal(await card(102).count(),0)
  await page.getByRole('button',{name:'検索',exact:true}).click();await ready();assert.equal(queries.at(-1),'?page=0');assert.equal(await card(102).count(),1)
  await page.getByRole('button',{name:'電子機器',exact:true}).click();await page.locator('.lf-multi__trigger').nth(1).click();await page.getByRole('checkbox',{name:'黒',exact:true}).check();await close()
  count=queries.length;await page.getByRole('button',{name:'全てのカテゴリ',exact:true}).click();assert.equal(queries.length,count)
  await page.getByRole('button',{name:'検索',exact:true}).click();await ready();assert.equal(queries.at(-1),'?page=0')
 })
 await check('分類検索・クリア','delayed-double-search',async()=>{
  nextDelay=600;const before=queries.length
  await page.getByRole('button',{name:'検索',exact:true}).evaluate(el=>{el.click();el.click();el.click()})
  await page.waitForTimeout(150);assert.equal(queries.length,before+1)
  await page.getByRole('button',{name:'文房具',exact:true}).click();assert.equal(queries.length,before+1)
  await ready();assert.equal(await cards().count(),20);assert.equal(queries.at(-1),'?page=0')
 })
 await check('一覧・ページング','page20',async()=>{
  await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready();assert.equal(await cards().count(),3);assert.match(queries.at(-1),/page=1/)
  await page.getByRole('button',{name:'最初のページ',exact:true}).click();await ready()
 })
 await check('公開詳細ポップアップ','public-images',async()=>{
  await card(101).locator('.lf-item-card__open').click();await detail().waitFor()
  const bounds=await detail().boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+1);assert((await detail().innerText()).includes('電子機器 / マウス'));assert((await detail().innerText()).includes('2026年度'))
  await page.getByRole('button',{name:'次の画像',exact:true}).click();assert.match(await detail().locator('.lf-image-viewer__navigation').innerText(),/2 \/ 2/)
  await page.waitForTimeout(5200);assert.match(await detail().locator('.lf-image-viewer__navigation').innerText(),/2 \/ 2/)
  await close();assert.equal(await cards().count(),20)
 })
 await check('公開状態変更・異常系','detail404-watch',async()=>{
  await card(101).locator('.lf-item-card__open').click();await detail().waitFor()
  items=items.map(i=>i.itemId===1?{...i,displayState:'PRIVATE_HELD',available:false,category:null,subcategory:null,colors:null,thumbnailImageId:null,thumbnailUrl:null}:i)
  await detail().waitFor({state:'hidden',timeout:9000});await ready()
  assert.equal(await card(101).locator('img[src^="https:"]').count(),0)
  assert.equal(items.length,23)
  await page.getByRole('button',{name:'一覧を再取得',exact:true}).count()
 })
 await check('公開状態変更・異常系','initial-detail404-and500',async()=>{
  items=initial();await reload();detailFailure=404
  await card(101).locator('.lf-item-card__open').click();await page.getByRole('alert').filter({hasText:'現在閲覧できません'}).waitFor();await ready();assert.equal(await detail().count(),0)
  detailFailure=500;await card(101).locator('.lf-item-card__open').click();await page.getByRole('alert').filter({hasText:'サーバーでエラー'}).waitFor();assert.equal(await detail().count(),0);detailFailure='network';await card(101).locator('.lf-item-card__open').click();await page.getByRole('alert').filter({hasText:'サーバーに接続できません'}).waitFor();assert.equal(await detail().count(),0);detailFailure=0
 })
 await check('公開状態変更・異常系','list-errors-retry',async()=>{
  for(const failure of [true,'network']){
   listFailure=failure;await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByRole('button',{name:'一覧を再取得',exact:true}).waitFor()
   assert(!/SECRET_SQL|token=secret/.test(await page.locator('body').innerText()))
   listFailure=false;await page.getByRole('button',{name:'一覧を再取得',exact:true}).click();await ready();assert.equal(await cards().count(),20)
  }
 })
 await check('公開詳細ポップアップ','image-retry',async()=>{
  imageFailure=true;await reload();const before=reissues
  await card(101).locator('.lf-item-card__open').click();await detail().waitFor();await page.getByRole('button',{name:'次の画像',exact:true}).click()
  await detail().locator('img[src*="retry-102"]').waitFor();assert.equal(reissues,before+1);await close()
  alwaysFail=true;await reload();const again=reissues
  await card(101).locator('.lf-item-card__open').click();await detail().waitFor();await page.getByRole('button',{name:'次の画像',exact:true}).click()
  await detail().getByText('写真を読み込めませんでした',{exact:true}).waitFor();assert.equal(reissues,again+1)
  await page.waitForTimeout(5100);assert.equal(reissues,again+1);await close();alwaysFail=false;imageFailure=false
 })
 await check('案内','restricted-guidance-and-actions',async()=>{
  const mobile=width<=600
  const guidanceLayout=()=>detail().evaluate(dialog=>{
   const content=dialog.querySelector('.lf-item-detail__content')
   const actions=content.querySelector('.lf-item-detail__actions').getBoundingClientRect()
   const guidance=content.querySelector('.lf-item-detail__guidance')
   const box=guidance.getBoundingClientRect()
   const style=getComputedStyle(guidance)
   return {gap:box.top-actions.bottom,padding:style.padding,alignment:style.textAlign,
    left:box.left-content.getBoundingClientRect().left,right:content.getBoundingClientRect().right-box.right}
  })
  let publicLayout
  if(mobile){
   await card(101).locator('.lf-item-card__open').click()
   await detail().locator('.lf-item-detail__actions').waitFor()
   publicLayout=await guidanceLayout()
   assert(publicLayout.gap>0)
   await close()
  }
  const images=[]
  const logImage=request=>{if(request.url().startsWith('https://images.example.invalid/'))images.push(request.url())}
  page.on('request',logImage)
  for(const no of [102,103]){
   const before=calls.filter(c=>/^\/api\/(found-items|images)\//.test(c.p)).length
   const beforeImages=images.length
   await card(no).locator('.lf-item-card__open').click();await detail().waitFor()
   assert((await detail().innerText()).includes('No.'+no));assert((await detail().innerText()).includes('2026年度'))
   const actions=detail().locator('.lf-item-detail__actions')
   const remove=actions.getByRole('button',{name:'ブックマークから削除',exact:true})
   await remove.waitFor()
   assert.equal(await detail().locator('.lf-item-unavailable__caption').innerText(),no===102?'非表示中':'取扱終了')
   const frame=await detail().boundingBox(),removeBox=await remove.boundingBox()
   const guidance=await detail().locator('.lf-item-detail__guidance').boundingBox()
   if(mobile){
    assert.deepEqual(await guidanceLayout(),publicLayout)
    const centers=await detail().locator('.lf-item-unavailable--detail').evaluate(async panel=>{
     const image=panel.querySelector('img')
     await image.decode()
     const canvas=document.createElement('canvas')
     canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
     const context=canvas.getContext('2d')
     context.drawImage(image,0,0)
     const pixels=context.getImageData(0,0,canvas.width,canvas.height).data
     let left=canvas.width,right=0
     for(let y=0;y<canvas.height;y++){
      for(let x=0;x<canvas.width;x++){
       if(pixels[(y*canvas.width+x)*4+3]>127){left=Math.min(left,x);right=Math.max(right,x)}
      }
     }
     const imageBox=image.getBoundingClientRect()
     const center=node=>{const box=node.getBoundingClientRect();return box.x+box.width/2}
     return {art:imageBox.x+(left+right+1)/2/canvas.width*imageBox.width,
      caption:center(panel.querySelector('.lf-item-unavailable__caption-text')),panel:center(panel)}
    })
    assert(Math.abs(centers.art-centers.panel)<1,JSON.stringify(centers))
    assert(Math.abs(centers.caption-centers.panel)<1,JSON.stringify(centers))
   }else assert(removeBox.y>=guidance.y+guidance.height)
   assert(frame.x>=0&&frame.x+frame.width<=width)
   assert(removeBox.height>=48&&removeBox.x>=frame.x&&removeBox.x+removeBox.width<=frame.x+frame.width+1)
   if(no===102){
    await detail().getByText(/学生厚生窓口にて直接ご確認ください/).waitFor()
    assert.equal(await actions.getByRole('button').count(),2)
    await actions.getByRole('button',{name:'QRコードを表示',exact:true}).click()
    const qr=page.getByRole('dialog',{name:'本人確認用QRコード',exact:true})
    await qr.locator('img[src^="data:image/"]').waitFor()
    await qr.getByRole('button',{name:'閉じる',exact:true}).click()
    await detail().getByText('No.102',{exact:true}).waitFor()
   }else{
    await detail().getByText('取り扱いは終了しました',{exact:true}).waitFor()
    assert.equal(await actions.getByRole('button').count(),1)
    const box=await actions.boundingBox()
    assert(Math.abs(removeBox.x+removeBox.width/2-(box.x+box.width/2))<1)
   }
   await detail().screenshot({path:path.join(evidence,width+'-restricted-'+no+'.png')})
   assert.equal(await detail().locator('.lf-item-detail__classification,.lf-item-detail__colors,img[src^="https:"]').count(),0)
   assert(!/電子機器|マウス/.test(await detail().innerText()))
   await close();assert.equal(calls.filter(c=>/^\/api\/(found-items|images)\//.test(c.p)).length,before)
   assert.equal(images.length,beforeImages)
  }
  page.off('request',logImage)
 })
 await check('トースト','undo-failure-retry-and-double-submit',async()=>{
  await card(101).locator('.lf-item-card__bookmark').click();await card(101).waitFor({state:'detached'});await ready()
  const toast=page.locator('.s01-bookmark-notice');await toast.getByText('ブックマークを解除しました',{exact:true}).waitFor()
  assert.equal(await toast.locator('.lf-toast').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(43, 108, 176)')
  undoFailure=true;await toast.getByRole('button',{name:'元に戻す',exact:true}).click()
  await toast.getByRole('alert').waitFor();assert.equal(await card(101).count(),0)
  const before=calls.filter(c=>c.p==='/api/bookmarks'&&c.m==='POST').length
  await toast.getByRole('button',{name:'元に戻す',exact:true}).evaluate(el=>{el.click();el.click();el.click()})
  await page.getByText('ブックマークに登録しました',{exact:true}).waitFor();await card(101).waitFor()
  assert.equal(calls.filter(c=>c.p==='/api/bookmarks'&&c.m==='POST').length,before+1)
  await page.screenshot({path:path.join(evidence,width+'-undo-success.png')})
  await page.getByRole('button',{name:'ブックマークに登録しましたの通知を閉じる',exact:true}).click();assert.equal(await toast.count(),0)
 })
 await check('トースト','restricted-no-undo',async()=>{
  for(const no of [102,103]){
   const before=calls.filter(c=>c.p==='/api/bookmarks'&&c.m==='POST').length
   await card(no).locator('.lf-item-card__open').click()
   const remove=detail().getByRole('button',{name:'ブックマークから削除',exact:true})
   if(no===103){
    deleteFailure=true;await remove.click()
    await detail().getByRole('alert').waitFor();assert.equal(await card(no).count(),1)
   }
   await remove.click();await detail().waitFor({state:'hidden'});await card(no).waitFor({state:'detached'});await ready()
   assert(calls.some(c=>c.p==='/api/bookmarks/'+(no-100)&&c.m==='DELETE'))
   assert.equal(await page.getByRole('button',{name:'元に戻す',exact:true}).count(),0)
   assert.equal(calls.filter(c=>c.p==='/api/bookmarks'&&c.m==='POST').length,before)
   await page.getByRole('button',{name:'ブックマークを解除しましたの通知を閉じる',exact:true}).click()
   await reload()
   assert.equal(await card(no).count(),0)
   assert.equal(await card(no===102?103:102).count(),1)
   items=initial();await reload()
  }
 })
 await check('トースト','removed-six-seconds',async()=>{
  await card(101).locator('.lf-item-card__bookmark').click();await page.getByText('ブックマークを解除しました',{exact:true}).waitFor()
  await page.mouse.move(0,0);const started=Date.now();await page.locator('.s01-bookmark-notice').waitFor({state:'detached',timeout:9000});assert(Date.now()-started>=5700)
  items=initial();await reload()
 })
 await check('トースト','registered-four-and-half-seconds',async()=>{
  await card(101).locator('.lf-item-card__bookmark').click();await page.getByRole('button',{name:'元に戻す',exact:true}).click()
  await page.getByText('ブックマークに登録しました',{exact:true}).waitFor();await page.mouse.move(0,0)
  const started=Date.now();await page.locator('.s01-bookmark-notice').waitFor({state:'detached',timeout:7500});assert(Date.now()-started>=4200)
  items=initial();await reload()
 })
 await check('トースト','filtered-second-page-undo-keeps-applied',async()=>{
  items=[...initial(),...Array.from({length:20},(_,i)=>({...initial()[0],itemId:24+i,itemNo:124+i,thumbnailImageId:124+i,thumbnailUrl:'https://images.example.invalid/'+(124+i)}))]
  await reload();await page.getByRole('button',{name:'電子機器',exact:true}).click();await page.getByRole('button',{name:'検索',exact:true}).click();await ready()
  await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready()
  await page.getByRole('button',{name:'文房具',exact:true}).click()
  await card(123).locator('.lf-item-card__bookmark').click();await page.getByText(/全40件中/).first().waitFor()
  await page.getByRole('button',{name:'元に戻す',exact:true}).click();await page.getByText(/全41件中/).first().waitFor()
  const q=new URLSearchParams(queries.at(-1));assert.equal(q.get('categoryId'),'1');assert.equal(q.get('page'),'1');assert.equal(await cards().count(),20)
  items=initial();await reload()
 })
 await check('ブックマーク解除・CSRF','failure-retry-double',async()=>{
  await page.getByRole('button',{name:'電子機器',exact:true}).click()
  deleteFailure=true;const button=card(101).locator('.lf-item-card__bookmark')
  await button.click();await page.getByRole('alert').filter({hasText:'サーバーでエラー'}).waitFor();assert.equal(await card(101).count(),1)
  const before=calls.filter(c=>c.p==='/api/bookmarks/1'&&c.m==='DELETE').length
  await button.evaluate(el=>{el.click();el.click();el.click()});await card(101).waitFor({state:'detached'});await ready()
  assert.equal(calls.filter(c=>c.p==='/api/bookmarks/1'&&c.m==='DELETE').length,before+1)
  assert.equal(queries.at(-1),'?page=0')
  await page.getByText('ブックマークを解除しました',{exact:true}).waitFor()
  await page.screenshot({path:path.join(evidence,width+'-toast.png')})
 })
 await check('ブックマーク解除・CSRF','restricted-and-concurrent',async()=>{
  nextDelay=700
  await card(102).locator('.lf-item-card__bookmark').click()
  await card(103).locator('.lf-item-card__bookmark').click()
  await page.waitForTimeout(1000);await ready()
  assert.equal(await card(102).count(),0);assert.equal(await card(103).count(),0)
  assert(calls.some(c=>c.p==='/api/bookmarks/2'&&c.m==='DELETE'));assert(calls.some(c=>c.p==='/api/bookmarks/3'&&c.m==='DELETE'))
 })
 await check('ブックマーク解除・CSRF','last-page-and-empty',async()=>{
  items=initial().filter(i=>i.itemId!==2&&i.itemId!==3);await reload()
  await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready()
  const last=items.at(-1);await card(last.itemNo).locator('.lf-item-card__bookmark').click();await ready();await page.waitForTimeout(200)
  assert.match(queries.at(-1),/page=0/);assert.equal(await cards().count(),20)
  items=[initial()[0]];await reload();await card(101).locator('.lf-item-card__bookmark').click();await ready()
  await page.getByText('ブックマークされた落とし物がありません',{exact:true}).waitFor()
  await reload();await page.getByText('ブックマークされた落とし物がありません',{exact:true}).waitFor();await page.screenshot({path:path.join(evidence,width+'-empty.png')})
 })
 await check('公開状態変更・異常系','not-held-watch',async()=>{
  items=initial();await reload();await card(101).locator('.lf-item-card__open').click();await detail().waitFor()
  items=items.map(i=>i.itemId===1?{...i,displayState:'NOT_HELD',available:false,category:null,subcategory:null,colors:null,thumbnailImageId:null,thumbnailUrl:null}:i)
  await detail().waitFor({state:'hidden',timeout:9000});await ready();assert.equal(await card(101).locator('img[src^="https:"]').count(),0)
 })
 await check('QR・画面遷移','qr-navigation-logout',async()=>{
  assert.equal(await page.locator('.s01-page__content').getByRole('button',{name:'QRコードを表示',exact:true}).count(),0)
  items=initial();await reload();await card(101).locator('.lf-item-card__open').click();await detail().waitFor()
  await detail().getByRole('button',{name:'QRコードを表示',exact:true}).click()
  const qr=page.getByRole('dialog',{name:'本人確認用QRコード'});await qr.getByRole('img',{name:'本人確認用QRコード'}).waitFor();await qr.getByRole('button',{name:'閉じる',exact:true}).click();await close()
  for(const href of ['/student/items','/student/lost-items','/student/guide']){
   if(width<=600)await page.getByRole('button',{name:'メニューを開く',exact:true}).click()
   await page.locator('.lf-navigation__item[href="'+href+'"]').click();await page.waitForURL('**'+href)
   await page.goto(origin+'/student/bookmarks');await ready()
  }
  if(width<=600)await page.getByRole('button',{name:'メニューを開く',exact:true}).click()
  await page.getByRole('button',{name:'ログアウト',exact:true}).click();await page.getByRole('dialog',{name:'ログアウトしますか？'}).getByRole('button',{name:'ログアウト',exact:true}).click();await page.waitForURL('**/login')
 })
 await check('レスポンシブ','viewport',async()=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[])})
 await check('公開状態変更・異常系','expired-session',async()=>{
  auth=true;listFailure=401
  await page.goto(origin+'/student/bookmarks');await page.waitForURL('**/login')
  assert.equal(await cards().count(),0)
 })
 }catch(error){results.push({width,category:'failure',pass:false,error:error.message});console.log('FAIL',width,error.message);await page.screenshot({path:path.join(evidence,width+'-failure.png')})}
 finally{await context.close()}
}
await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify(results,null,2))
console.log(JSON.stringify({tests:results.length,pass:results.filter(x=>x.pass).length,fail:results.filter(x=>!x.pass).length}))
if(results.some(x=>!x.pass))process.exitCode=1
