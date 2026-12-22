import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
const backend=process.env.A04_TEST_BACKEND,origin=process.env.UI_PREVIEW_URL||'http://localhost:5294',evidence=process.env.UI_EVIDENCE_DIR
if(!backend?.startsWith('http://127.0.0.1:'))throw Error('isolated backend required')
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[],measurements=[]
const photo=await fs.readFile('src/pages/dev/assets/figma-mouse.png')
try {
 for(const width of [1920,768]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),calls=[]
  let latest
  try{
   await context.route('**/api/**',async r=>{
    const req=r.request(),u=new URL(req.url());if(!u.pathname.startsWith('/api/'))return r.continue()
    const headers={...req.headers()};delete headers.origin;delete headers.host
    const response=await r.fetch({url:backend+u.pathname+u.search,headers,maxRetries:0})
    calls.push({path:u.pathname,method:req.method(),status:response.status()})
    if(req.method()==='GET'&&/^\/api\/admin\/found-items\/\d+$/.test(u.pathname))latest=await response.json()
    await r.fulfill({response})
   })
   await context.route('https://images.example.invalid/**',r=>r.fulfill({status:200,contentType:'image/png',body:photo}))
   const page=await context.newPage();await page.goto(origin+'/admin/login');await page.getByLabel('PIN',{exact:true}).fill(process.env.A04_FIXTURE_PIN)
   await page.getByRole('button',{name:'管理者としてログイン',exact:true}).click();await page.waitForURL('**/admin/register')
   await page.goto(origin+'/admin/search');await page.locator('.lf-admin-table').waitFor()
   await page.getByLabel('1ページの表示件数').selectOption('20');await page.waitForTimeout(300)
   await page.getByRole('button',{name:'次のページ',exact:true}).click();await page.waitForTimeout(300)
   const action=page.locator('tbody .lf-admin-table__action').nth(width===1920?5:6);await action.click({trial:true})
   const id=Number(await action.locator('xpath=ancestor::tr').getAttribute('data-item-id'))
   const capture=()=>page.evaluate(id=>({y:scrollY,top:document.querySelector('[data-item-id="'+id+'"]').getBoundingClientRect().top,x:document.querySelector('.lf-admin-table__scroll').scrollLeft}),id)
   const before=await capture(),listCalls=()=>calls.filter(c=>c.path==='/api/admin/found-items').length,count=listCalls()
   await action.click();await page.getByRole('button',{name:'返却手続き',exact:true}).waitFor()
   assert.equal(latest.isPublic,true);assert.equal(latest.itemStatus,'保管中')
   await page.getByRole('button',{name:'返却手続き',exact:true}).click()
   await page.getByLabel('生徒学籍番号').fill(process.env.A04_FIXTURE_STUDENT);await page.getByLabel('生徒氏名').fill('Return Student')
   await page.getByRole('button',{name:'次へ',exact:true}).click();await page.getByLabel('担当者名前',{exact:true}).fill('Return Handler')
   await page.getByRole('button',{name:'返却を完了する',exact:true}).click();await page.waitForURL('**/admin/manage?itemId='+id)
   await page.getByText('返却手続きが完了しました。',{exact:true}).waitFor()
   assert(!await page.locator('.a04-return-notice').innerText().then(t=>t.includes('非公開')))
   await page.getByText('Return Handler',{exact:true}).waitFor();await page.getByText(process.env.A04_FIXTURE_STUDENT+' Return Student',{exact:true}).waitFor()
   assert.equal(await page.locator('.a03-status select').inputValue(),'返却済み');assert.equal(latest.isPublic,true);assert.equal(latest.itemId,id)
   assert.equal(calls.filter(c=>c.path.endsWith('/return')&&c.method==='POST').at(-1).status,200)
   await page.screenshot({path:evidence+'/'+width+'-returned-detail.png',fullPage:true})
   await page.getByRole('button',{name:'戻る',exact:true}).first().click();await page.waitForURL('**/admin/search');await page.waitForTimeout(500)
   assert.equal(listCalls(),count)
   assert.equal(await page.getByLabel('1ページの表示件数').inputValue(),'20')
   const after=await capture();for(const k of ['y','top','x'])assert(Math.abs(before[k]-after[k])<=2,JSON.stringify({before,after}))
   await page.locator('[data-item-id="'+id+'"] .lf-admin-table__action').click()
   await page.getByText('Return Handler',{exact:true}).waitFor();await page.reload()
   await page.getByText(process.env.A04_FIXTURE_STUDENT+' Return Student',{exact:true}).waitFor();await page.getByText('Return Handler',{exact:true}).waitFor()
   assert.equal(await page.locator('.a03-status select').inputValue(),'返却済み');assert.equal(latest.isPublic,true)
   // Use the same authenticated browser transport for API-08.
   const publicResult=await page.evaluate(async no=>{const r=await fetch('/api/found-items?itemNo='+no);return {status:r.status,data:await r.json()}},latest.itemNo)
   assert.equal(publicResult.status,200);assert(!publicResult.data.items.some(item=>item.itemId===id))
   measurements.push({width,itemId:id,before,after,returnAPI22:0,isPublicBefore:true,isPublicAfter:latest.isPublic,status:latest.itemStatus,recipient:latest.returnInfo.receiverStudentName,handler:latest.returnInfo.handler})
   results.push({width,pass:true});console.log('PASS real return notice, retained flag, detail and cached list',width)
  }finally{await context.close()}
 }
}finally{await browser.close();await fs.writeFile(evidence+'/real-notice-results.json',JSON.stringify({results,measurements},null,2))}
