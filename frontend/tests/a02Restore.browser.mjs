import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import path from 'node:path'
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5294'
const evidence=process.env.UI_EVIDENCE_DIR||'test-results/a02-cache'
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[],measurements=[]
try {
 for(const width of [1280,768,390]){
  const context=await browser.newContext({viewport:{width,height:720},serviceWorkers:'block'})
  await context.addInitScript(()=>localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false})))
  const queries=[],errors=[],records=new Map()
  let auth=true,available=85,fail=false,writeFail=false,detailDelay=0
  const detailRequests=[]
  const options={categories:[{id:1,name:'電子機器'}],subcategories:[{id:10,name:'マウス',categoryId:1}],colors:[{id:1,name:'黒'}],buildings:[{id:1,name:'1号館'}],floors:[{id:11,name:'1階',buildingId:1}]}
  const image='https://images.example.invalid/photo'
  function detail(id){return {itemId:id,itemNo:id===31?130:id+100,academicYear:id===31?2025:2026,categoryId:1,subcategoryId:10,colorIds:[1],foundDay:'2026-11-01',foundTimeSlot:null,buildingId:1,floorId:11,foundPlace:'101教室',isPublic:true,itemStatus:'保管中',createdDay:'2026-11-01',images:[{imageId:id,url:image}],disposedAt:null,returnInfo:null,...records.get(id)}}
  await context.route('**/api/**',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname
   if(!p.startsWith('/api/'))return route.continue()
   const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
   if(p==='/api/admin/me')return json(auth?{role:'ADMIN'}:{},auth?200:401)
   if(p==='/api/auth/csrf')return json({headerName:'X-CSRF-TOKEN',token:'fixture'})
   if(p==='/api/auth/logout'){auth=false;return route.fulfill({status:204})}
   if(p==='/api/auth/admin/login'){auth=true;return json({role:'ADMIN'})}
   if(p==='/api/items/options')return json(options)
   if(p==='/api/admin/found-items'){
    queries.push(u.search)
    if(fail)return json({},500)
    const size=Number(u.searchParams.get('size')),page=Number(u.searchParams.get('page')),status=u.searchParams.get('status')
    const all=Array.from({length:available},(_,i)=>detail(i+1)).filter(i=>!status||i.itemStatus===status).map(i=>({...i,category:'電子機器',subcategory:'マウス',colors:['黒'],thumbnailImageId:i.itemId,thumbnailUrl:image}))
    return json({items:all.slice(page*size,(page+1)*size),page,size,totalElements:all.length,totalPages:Math.ceil(all.length/size)})
   }
   const match=p.match(/^\/api\/admin\/found-items\/(\d+)(\/return)?$/)
   if(match){const id=Number(match[1])
    if(writeFail && req.method()!=='GET')return json({},500)
    if(match[2]){assert.equal(req.headers()['x-csrf-token'],'fixture');records.set(id,{...records.get(id),itemStatus:'返却済み',isPublic:true,returnInfo:{...JSON.parse(req.postData()),receivedAt:'2026-11-18T10:00:00Z'}});return json({itemId:id,itemStatus:'返却済み',receivedAt:'2026-11-18T10:00:00Z'})}
    if(req.method()==='PUT'){const data=JSON.parse(req.postData().match(/\r\n\r\n(\{[^]*?\})\r\n--/)[1]);records.set(id,{...records.get(id),...data});return route.fulfill({status:204})}
    detailRequests.push(id)
    if(detailDelay)await new Promise(resolve=>setTimeout(resolve,detailDelay))
    return json(detail(id))
   }
   return json({},404)
  })
  const photo=await fs.readFile('src/pages/dev/assets/figma-mouse.png')
  await context.route('https://images.example.invalid/**',async r=>{await new Promise(resolve=>setTimeout(resolve,100));return r.fulfill({status:200,contentType:'image/png',body:photo})})
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
  const settled=async()=>{await page.waitForFunction(()=>document.querySelector('.lf-admin-table')&&!document.querySelector('.a02-screen [aria-busy=true]'));await page.waitForTimeout(250)}
  const row=id=>page.locator('[data-item-id="'+id+'"]')
  const capture=id=>page.evaluate(id=>({y:scrollY,top:document.querySelector('[data-item-id="'+id+'"]').getBoundingClientRect().top,x:document.querySelector('.lf-admin-table__scroll').scrollLeft}),id)
  async function check(name,fn){await fn();results.push({width,name,pass:true});console.log('PASS',width,name)}
  async function visit(id){
   await row(id).locator('.lf-admin-table__action').scrollIntoViewIfNeeded()
   await row(id).locator('.lf-admin-table__action').click({trial:true})
   const saved={position:await capture(id),queries:queries.length,rows:await page.locator('tbody tr').allTextContents(),detailRequests:detailRequests.length}
   await row(id).locator('.lf-admin-table__action').click()
   await page.waitForURL('**/admin/manage?itemId='+id)
   await page.getByRole('button',{name:'情報更新',exact:true}).waitFor()
   saved.detailRequests=detailRequests.length
   return saved
  }
  async function restore(id,saved,browser=false,changed=false){
   if(browser)await page.goBack();else await page.getByRole('button',{name:'戻る',exact:true}).first().click()
   await page.waitForURL('**/admin/search');await settled()
   assert.equal(queries.length,saved.queries,'API-22 must not run on return')
   if(!changed)assert.deepEqual(await page.locator('tbody tr').allTextContents(),saved.rows,'other cached results must remain unchanged')
   assert.equal(detailRequests.length,saved.detailRequests,'return to list must reuse already loaded detail')
   assert.equal(await page.getByLabel('1ページの表示件数').inputValue(),'20')
   assert.match(queries.at(-1),/page=1/)
   const after=await row(id).count()?await capture(id):await page.evaluate(()=>({y:scrollY,x:document.querySelector('.lf-admin-table__scroll').scrollLeft})),before=saved.position
   for(const k of (after.top===undefined?['y','x']:['y','top','x']))assert(Math.abs(after[k]-before[k])<=2,JSON.stringify({before,after,k}))
   await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>scrollY),after.y)
   assert.equal(queries.length,saved.queries)
   measurements.push({width,id,before,after,searchRequestsOnReturn:queries.length-saved.queries})
  }
  try{
   await page.goto(origin+'/admin/search');await settled()
   await page.getByRole('button',{name:'電子機器',exact:true}).click()
   await page.locator('.lf-multi__trigger').nth(0).click();await page.getByRole('checkbox',{name:'マウス',exact:true}).check();await page.keyboard.press('Escape')
   await page.locator('.lf-multi__trigger').nth(1).click();await page.getByRole('checkbox',{name:'黒',exact:true}).check();await page.keyboard.press('Escape')
   await page.getByLabel('ステータス',{exact:true}).selectOption('保管中')
   await page.getByLabel('号館',{exact:true}).selectOption('1');await page.getByLabel('階',{exact:true}).selectOption('11')
   await page.getByLabel('拾得日',{exact:true}).fill('2026-11-01')
   await page.getByRole('button',{name:'検索',exact:true}).click();await settled()
   await page.getByLabel('1ページの表示件数').selectOption('20');await settled()
   await page.getByRole('button',{name:'次のページ',exact:true}).click();await settled()
   for(const id of [21,30,40])await check('編集からキャッシュ復帰 '+id,async()=>{
    await row(id).scrollIntoViewIfNeeded();await page.locator('.lf-admin-table__scroll').evaluate(e=>e.scrollLeft=e.scrollWidth)
    const saved=await visit(id);await restore(id,saved,id===30)
   })
   await check('保存済み編集から復帰',async()=>{
    const saved=await visit(30)
    await page.getByLabel('具体的な場所',{exact:true}).fill('変更後の場所')
    await page.getByRole('button',{name:'情報更新',exact:true}).click()
    await page.getByRole('button',{name:'更新する',exact:true}).click()
    await page.getByRole('button',{name:'情報更新',exact:true}).waitFor({state:'visible'})
    await page.waitForFunction(()=>document.querySelector('input[placeholder="場所"]')?.value==='変更後の場所'&&!document.querySelector('.a01-form[aria-busy=true]'))
    saved.detailRequests=detailRequests.length
    await restore(30,saved,false,true)
    assert((await row(30).innerText()).includes('変更後の場所'))
    assert.deepEqual((await page.locator('tbody tr').allTextContents()).filter((_,i)=>i!==9),saved.rows.filter((_,i)=>i!==9))
   })
   for(const alias of [false,true])await check('返却を開いて戻る '+(alias?'query':'path'),async()=>{
    const saved=await visit(30);await page.getByRole('button',{name:'返却手続き',exact:true}).click();await page.getByRole('heading',{name:'受け取り確認'}).waitFor()
    if(alias){await page.evaluate(()=>{history.pushState({},'','/admin/return?itemId=30');dispatchEvent(new PopStateEvent('popstate'))});await page.getByRole('heading',{name:'受け取り確認'}).waitFor()}
    await page.getByRole('button',{name:'戻る',exact:true}).click();await page.waitForURL('**/admin/manage?itemId=30');await page.getByRole('button',{name:'情報更新',exact:true}).waitFor();saved.detailRequests=detailRequests.length;await restore(30,saved)
   })
   await check('返却成功→同じ詳細→一覧も再検索なし',async()=>{
    const saved=await visit(30);await page.getByRole('button',{name:'返却手続き',exact:true}).click()
    await page.getByLabel('生徒学籍番号').fill('26fi001');await page.getByLabel('生徒氏名').fill('テスト学生')
    await page.getByRole('button',{name:'次へ',exact:true}).click();await page.getByLabel('担当者名前',{exact:true}).fill('テスト担当者')
    await page.getByRole('button',{name:'返却を完了する'}).click();await page.waitForURL('**/admin/manage?itemId=30')
    await page.getByText('テスト担当者',{exact:true}).waitFor();assert.equal(await page.locator('.a03-status select').inputValue(),'返却済み')
    saved.detailRequests=detailRequests.length
    await restore(30,saved,false,true)
    assert.equal(await row(30).count(),0,'returned row no longer matches applied held filter')
    assert.deepEqual(await page.locator('tbody tr').allTextContents(),saved.rows.filter((_,i)=>i!==9))
    assert.match(await page.locator('.a02-count').innerText(),/全84件中/)
   })
   await check('ブラウザ進む・戻る',async()=>{const saved=await visit(31);await restore(31,saved,true);await page.goForward();await page.waitForURL('**/admin/manage?itemId=31');await page.getByRole('button',{name:'情報更新',exact:true}).waitFor();saved.detailRequests=detailRequests.length;await restore(31,saved,true)})
   await check('未送信入力と開閉状態',async()=>{
    await page.getByPlaceholder('拾得物ナンバーを入力').fill('7777');await page.getByRole('button',{name:'検索条件を折り畳む'}).click()
    const saved=await visit(31);await restore(31,saved)
    await page.getByRole('button',{name:'検索条件を展開'}).click()
    assert.equal(await page.getByPlaceholder('拾得物ナンバーを入力').inputValue(),'7777')
    await page.getByPlaceholder('拾得物ナンバーを入力').fill('')
    for(const [label,v]of [['ステータス','保管中'],['号館','1'],['階','11'],['拾得日','2026-11-01']])assert.equal(await page.getByLabel(label,{exact:true}).inputValue(),v)
   })
   await check('明示的な再検索で最新データに更新・エラー再試行',async()=>{
    const before=queries.length;fail=true;await page.getByRole('button',{name:'検索',exact:true}).click();await page.getByText(/拾得物一覧の取得に失敗/).waitFor();assert(queries.length>before)
    fail=false;await page.getByRole('button',{name:'検索',exact:true}).click();await settled();assert.match(queries.at(-1),/page=0/)
    await page.getByRole('button',{name:'次のページ',exact:true}).click();await settled();assert.equal(await row(30).count(),0,'explicit search applies returned status')
    await page.getByRole('button',{name:'条件をクリア',exact:true}).click();await settled();assert(!queries.at(-1).includes('categoryId'))
   })
   await check('絞り込みなしで返却・状態訂正、同じNo.別年度は更新しない',async()=>{
    await page.getByRole('button',{name:'条件をクリア',exact:true}).click();await settled()
    await page.getByRole('button',{name:'次のページ',exact:true}).click();await settled()
    // item30 is returned by the earlier test; item31 has the same No. in another year.
    let saved=await visit(30)
    await page.locator('.a03-status select').selectOption('保管中')
    await page.getByRole('button',{name:'情報更新',exact:true}).click();await page.getByRole('button',{name:'更新する',exact:true}).click()
    await page.waitForFunction(()=>document.querySelector('.a03-status select')?.value==='保管中'&&!document.querySelector('.a01-form[aria-busy=true]'))
    saved.detailRequests=detailRequests.length;await restore(30,saved,false,true)
    assert.match(await row(30).innerText(),/保管中/)
    const other=await row(31).innerText()
    saved=await visit(30);await page.getByRole('button',{name:'返却手続き',exact:true}).click()
    await page.getByLabel('生徒学籍番号').fill('26fi001');await page.getByLabel('生徒氏名').fill('テスト学生')
    await page.getByRole('button',{name:'次へ',exact:true}).click();await page.getByLabel('担当者名前',{exact:true}).fill('テスト担当者')
    await page.getByRole('button',{name:'返却を完了する'}).click();await page.waitForURL('**/admin/manage?itemId=30');await page.getByText('テスト担当者',{exact:true}).waitFor()
    saved.detailRequests=detailRequests.length;await restore(30,saved,false,true)
    assert.match(await row(30).innerText(),/返却済み/);assert.equal(await row(31).innerText(),other)
    assert.match(await page.locator('.a02-count').innerText(),/全85件中/)
   })
   await check('更新失敗・未送信入力はキャッシュへ反映しない',async()=>{
    await page.getByLabel('ステータス',{exact:true}).selectOption('保管中') // draft only; applied filter remains empty
    const saved=await visit(31);writeFail=true
    await page.getByLabel('具体的な場所',{exact:true}).fill('保存失敗した場所')
    await page.getByRole('button',{name:'情報更新',exact:true}).click();await page.getByRole('button',{name:'更新する',exact:true}).click()
    await page.getByText(/サーバーでエラーが発生/).waitFor();writeFail=false
    await page.getByRole('button',{name:'キャンセル',exact:true}).last().click()
    await page.getByRole('button',{name:'戻る',exact:true}).first().click()
    await page.getByRole('button',{name:'破棄して戻る',exact:true}).click()
    await page.waitForURL('**/admin/search');await settled()
    assert.equal(queries.length,saved.queries);assert.deepEqual(await page.locator('tbody tr').allTextContents(),saved.rows)
    assert.match(await row(30).innerText(),/返却済み/)
   })
   await check('返却API失敗では一覧を変更しない',async()=>{
    const saved=await visit(31);await page.getByRole('button',{name:'返却手続き',exact:true}).click()
    await page.getByLabel('生徒学籍番号').fill('26fi001');await page.getByLabel('生徒氏名').fill('テスト学生')
    await page.getByRole('button',{name:'次へ',exact:true}).click();await page.getByLabel('担当者名前',{exact:true}).fill('テスト担当者');writeFail=true
    await page.getByRole('button',{name:'返却を完了する'}).click();await page.getByText(/サーバーでエラーが発生/).waitFor();writeFail=false
    await page.getByRole('button',{name:'キャンセル',exact:true}).click();await page.getByRole('button',{name:'戻る',exact:true}).click()
    await page.waitForURL('**/admin/manage?itemId=31');await page.getByRole('button',{name:'情報更新',exact:true}).waitFor()
    saved.detailRequests=detailRequests.length;await restore(31,saved)
   })
   await check('成功後の詳細取得中に戻っても同じ取得を共有し位置を復元',async()=>{
    const saved=await visit(31);await page.getByRole('button',{name:'返却手続き',exact:true}).click()
    await page.getByLabel('生徒学籍番号').fill('26fi001');await page.getByLabel('生徒氏名').fill('テスト学生')
    await page.getByRole('button',{name:'次へ',exact:true}).click();await page.getByLabel('担当者名前',{exact:true}).fill('テスト担当者')
    detailDelay=700
    const before=detailRequests.length
    await page.getByRole('button',{name:'返却を完了する'}).click();await page.waitForURL('**/admin/manage?itemId=31')
    await page.waitForFunction(()=>document.querySelector('.a03-back-btn'))
    // The detail request is still in flight when Back is pressed.
    await page.waitForTimeout(50);saved.detailRequests=detailRequests.length
    assert.equal(saved.detailRequests,before+1)
    await restore(31,saved,false,true);detailDelay=0
    assert.match(await row(31).innerText(),/返却済み/)
   })
   await check('ログアウト後はキャッシュ破棄',async()=>{
    const saved=await visit(31);assert(saved)
    if(width<=600)await page.getByRole('button',{name:'メニューを開く',exact:true}).click()
    await page.getByRole('button',{name:'ログアウト',exact:true}).click();await page.getByRole('dialog',{name:'ログアウトしますか？'}).getByRole('button',{name:'ログアウト',exact:true}).click();await page.waitForURL('**/admin/login')
    await page.getByLabel('PIN',{exact:true}).fill('000000');await page.getByRole('button',{name:'管理者としてログイン'}).click();await page.waitForURL('**/admin/register')
    if(width<=600)await page.getByRole('button',{name:'メニューを開く',exact:true}).click()
    const before=queries.length;await page.getByRole('link',{name:'拾得物検索',exact:true}).click();await settled();assert(queries.length>before);assert.equal(await page.getByLabel('1ページの表示件数').inputValue(),'10')
   })
   assert.deepEqual(errors,[]);await page.screenshot({path:path.join(evidence,width+'.png'),fullPage:true})
  }catch(error){results.push({width,pass:false,error:error.message});console.log('FAIL',width,error.message);await page.screenshot({path:path.join(evidence,width+'-failure.png'),fullPage:true})}
  finally{await context.close()}
 }
} finally{await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,measurements},null,2))}
console.log(JSON.stringify({tests:results.length,pass:results.filter(r=>r.pass).length,fail:results.filter(r=>!r.pass).length,measurements}))
if(results.some(r=>!r.pass))process.exitCode=1
