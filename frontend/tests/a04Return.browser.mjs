import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import path from 'node:path'
import QRCode from 'qrcode'
const origin=process.env.UI_PREVIEW_URL||'http://localhost:5294'
const evidence=process.env.UI_EVIDENCE_DIR||'test-results/a04'
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[],metrics=[]
async function check(name,fn){await fn();results.push(name);console.log('PASS',name)}
async function fixture(width=1280) {
 const context=await browser.newContext({viewport:{width,height:1080},serviceWorkers:'block'})
 const state={status:'保管中',getStatus:200,postStatus:200,posts:[],requests:[],auth:true,delay:0}
 await context.addInitScript(()=>{
  localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false}))
  window.cameraStats={started:0,stopped:0};window.cameraMode='normal';window.qrImage=''
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
   window.cameraStats.started++
   if(window.cameraMode==='denied')throw new DOMException('fixture','NotAllowedError')
   if(window.cameraMode==='missing')throw new DOMException('fixture','NotFoundError')
   if(window.cameraMode==='busy')throw new DOMException('fixture','NotReadableError')
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640
   const ctx=canvas.getContext('2d');ctx.fillStyle='#161616';ctx.fillRect(0,0,640,640)
   if(window.qrImage){const img=new Image();img.src=window.qrImage;await img.decode();ctx.drawImage(img,0,0,640,640)}
   const stream=canvas.captureStream(5)
   const track=stream.getVideoTracks()[0],stop=track.stop.bind(track)
   track.stop=()=>{window.cameraStats.stopped++;stop()}
   window.latestCamera=stream
   if(window.cameraMode==='delay')await new Promise(r=>setTimeout(r,400))
   return stream
  }},configurable:true})
 })
 await context.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname
  if (!p.startsWith('/api/')) return route.continue()
  state.requests.push(p)
  const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)})
  if(p==='/api/admin/me')return json(state.auth?{role:'ADMIN'}:{},state.auth?200:401)
  if(p==='/api/auth/csrf')return json({headerName:'X-CSRF-TOKEN',token:'fixture'})
  if(p==='/api/auth/logout'){state.auth=false;return route.fulfill({status:204})}
  if(p==='/api/admin/found-items/53')return json({itemId:53,itemNo:9999,academicYear:2026,categoryId:1,subcategoryId:null,colorIds:[],foundDay:'2026-11-16',foundTimeSlot:null,buildingId:1,floorId:null,foundPlace:null,isPublic:true,createdDay:'2026-11-16',disposedAt:null,images:[{imageId:101,url:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='}],returnInfo:state.returnInfo??null,itemStatus:state.status},state.getStatus)
  if(p==='/api/admin/found-items/53/return'){
   assert.equal(req.headers()['x-csrf-token'],'fixture');state.posts.push(JSON.parse(req.postData()))
   await new Promise(r=>setTimeout(r,state.delay));if(state.postStatus===200){state.status='返却済み';state.returnInfo={...state.posts.at(-1),receivedAt:'2026-11-16T10:00:00Z'}}
   return json(state.postStatus===200?{itemId:53,itemStatus:'返却済み',receivedAt:'2026-11-16T10:00:00Z'}:{message:'INTERNAL_SQL_SECRET'},state.postStatus)
  }
  if(p==='/api/items/options')return json({categories:[{id:1,name:'テストカテゴリ'}],subcategories:[],colors:[],buildings:[{id:1,name:'1号館'}],floors:[]})
  if(p==='/api/admin/found-items')return json({items:[],page:0,size:10,totalElements:0,totalPages:0})
  return json({},404)
 })
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(origin+'/admin/manage?itemId=53');await page.getByRole('button',{name:'返却手続き',exact:true}).click();await page.waitForURL('**/admin/found-items/53/return');await page.getByRole('button',{name:'次へ',exact:true}).waitFor({timeout:10000}).catch(async e=>{console.log('UI',await page.locator('body').innerText(),'PATHS',state.requests,'ERRORS',errors);throw e})
 return {context,page,state,errors}
}
const updated=process.env.A04_UI_UPDATED==='1'
async function geometry(page,width,state,selector){const values=await page.locator(selector).evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {height:r.height,width:r.width,padding:s.paddingLeft,font:s.fontSize,x:r.x,y:r.y}}));metrics.push({width,state,values});if(updated){for(const v of values){assert(v.x>=0);assert(v.x+v.width<=width+1);if(state==='input')assert.equal(v.padding,'16px');else assert(v.height>=(width>600&&width<=1600?64:44))}}}
const next=p=>p.getByRole('button',{name:'次へ',exact:true})
const camera=p=>p.getByRole('button',{name:'カメラを起動してQRコードを読み取る'})
const student=async p=>{await p.getByLabel('生徒学籍番号').fill('26fi001');await p.getByLabel('生徒氏名').fill('学生 太郎')}
try {
 for(const width of [1920,1280,1024,834,768,390]){
  const {context,page,state,errors}=await fixture(width)
  await check(width+' メイン・必須・横幅',async()=>{metrics.push({width,state:'main',values:await page.locator('.a04-input-area input, .a04-camera, .a04-actions button').evaluateAll(es=>es.map(e=>({text:e.textContent||e.placeholder,padding:getComputedStyle(e).paddingLeft,height:e.getBoundingClientRect().height,font:getComputedStyle(e).fontSize})))});if(updated){assert.equal(await page.locator('.a04-verification').count(),0);assert(await page.getByText('生徒のQRコードを読み取ると、学籍番号と氏名が自動で入力されます。',{exact:true}).count())}await geometry(page,width,'input','.a04-student-fields input');await geometry(page,width,'button','.a04-actions button');await page.screenshot({path:path.join(evidence,width+'-main.png'),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await next(page).click();await page.getByText('学籍番号を入力してください。',{exact:true}).waitFor()})
  await check(width+' 文字数・担当者・キャンセル保持',async()=>{await student(page);await page.getByLabel('生徒学籍番号').fill('x'.repeat(11));await next(page).click();await page.getByText('学籍番号は10文字以内で入力してください。',{exact:true}).waitFor();await student(page);await next(page).click();await page.getByRole('button',{name:'返却を完了する'}).click();await page.getByText('担当者名前を入力してください。',{exact:true}).waitFor();await page.getByRole('button',{name:'キャンセル',exact:true}).click();assert.equal(await page.getByLabel('生徒氏名').inputValue(),'学生 太郎');await next(page).click();await page.getByLabel('担当者名前',{exact:true}).fill('厚生 花子');await geometry(page,width,'input','.a04-handler input');await geometry(page,width,'button','.a04-handler .lf-modal__actions button');await page.screenshot({path:path.join(evidence,width+'-handler.png'),fullPage:true});await page.getByRole('button',{name:'キャンセル',exact:true}).click()})
  await check(width+' カメラ映像・停止',async()=>{await camera(page).click();await page.waitForFunction(()=>document.querySelector('video')?.srcObject?.active);await geometry(page,width,'button','.a04-scan .app-button');await page.screenshot({path:path.join(evidence,width+'-scan.png'),fullPage:true});await page.getByRole('button',{name:'キャンセル',exact:true}).click();assert(await page.evaluate(()=>window.cameraStats.stopped>0))})
  await check(width+' QR動画を実解析・自動入力・停止',async()=>{const data=await QRCode.toDataURL(JSON.stringify({studentId:'26qr001',name:'QR 学生'}),{width:640,margin:4});await page.evaluate(data=>window.qrImage=data,data);await camera(page).click();await page.waitForFunction(()=>document.querySelector('input[placeholder="例：24fi999"]')?.value==='26qr001');assert.equal(await page.getByLabel('生徒氏名').inputValue(),'QR 学生');assert.equal(await page.locator('video').count(),0);assert(await page.evaluate(()=>window.cameraStats.started===window.cameraStats.stopped))})
  await check(width+' 失敗保持・再操作・二重送信・成功通知',async()=>{await next(page).click();state.postStatus=500;await page.getByRole('button',{name:'返却を完了する'}).click();await page.getByText('サーバーでエラーが発生しました。時間をおいて再度お試しください。',{exact:true}).waitFor();assert.equal(await page.getByLabel('担当者名前',{exact:true}).inputValue(),'厚生 花子');assert(!await page.getByText('INTERNAL_SQL_SECRET').count());assert(new URL(page.url()).pathname.includes('return'));assert.equal(await page.getByLabel('生徒学籍番号').inputValue(),'26qr001');assert.equal(await page.getByLabel('生徒氏名').inputValue(),'QR 学生');state.postStatus=200;state.delay=350;await page.getByRole('button',{name:'返却を完了する'}).dblclick();await page.waitForURL('**/admin/manage?itemId=53');await page.getByText('26qr001 QR 学生',{exact:true}).waitFor();assert.equal(await page.locator('.a03-status select').inputValue(),'返却済み');await page.getByText('厚生 花子',{exact:true}).waitFor();await page.getByText('返却手続きが完了しました。',{exact:true}).waitFor();assert.equal(await page.locator('.a04-return-notice').innerText().then(t=>t.includes('非公開')),false);assert.equal(state.posts.length,2);assert.equal(state.posts[1].receiverStudentId,'26qr001');if(updated){const toast=page.locator('.a04-return-notice');const r=await toast.boundingBox();assert(Math.abs(width-r.x-r.width-(width<=600?16:24))<2);assert(Math.abs(1080-r.y-r.height-(width<=600?16:24))<2);await page.evaluate(()=>window.scrollTo(0,400));const after=await toast.boundingBox();assert.equal(after.y,r.y)}await page.screenshot({path:path.join(evidence,width+'-toast.png'),fullPage:true});await page.getByRole('button',{name:'返却手続きが完了しました。の通知を閉じる'}).click();const countBeforeReload=state.requests.filter(p=>p==='/api/admin/found-items/53').length;await page.reload();await page.getByText('26qr001 QR 学生',{exact:true}).waitFor();await page.getByText('厚生 花子',{exact:true}).waitFor();assert.equal(await page.locator('.a03-status select').inputValue(),'返却済み');assert(state.requests.filter(p=>p==='/api/admin/found-items/53').length>countBeforeReload);assert.deepEqual(errors,[])})
  await context.close()
 }
 const {context,page,state}=await fixture()
 for(const status of ['処分予定','返却済み','処分済み'])await check(status+'の返却可否',async()=>{state.status=status;await page.reload();await page.getByRole('heading',{name:'受け取り確認'}).waitFor();await page.waitForTimeout(150);assert.equal(await next(page).isEnabled(),status==='処分予定')})
 state.status='保管中'
 await check('API-23失敗・再取得',async()=>{state.getStatus=500;await page.reload();await page.getByRole('button',{name:'再取得',exact:true}).waitFor();assert(await next(page).isDisabled());state.getStatus=200;await page.getByRole('button',{name:'再取得',exact:true}).click();await next(page).waitFor()})
 await check('競合時の最新状態による再送信阻止',async()=>{await student(page);await next(page).click();await page.getByLabel('担当者名前',{exact:true}).fill('担当者');state.postStatus=409;state.status='返却済み';await page.getByRole('button',{name:'返却を完了する'}).click();await page.getByText('現在は返却できません。対象の最新状態を確認してください。',{exact:true}).waitFor();assert(await page.getByRole('button',{name:'返却を完了する'}).isDisabled());await page.getByRole('button',{name:'キャンセル',exact:true}).click()})
 await check('カメラ拒否・再試行・手入力',async()=>{state.status='保管中';await page.reload();await page.evaluate(()=>window.cameraMode='denied');await camera(page).click();await page.getByText('カメラの利用を許可してください。手入力でも手続きを続けられます。',{exact:true}).waitFor();await page.evaluate(()=>window.cameraMode='normal');await page.getByRole('button',{name:'カメラを再試行'}).click();await page.waitForFunction(()=>document.querySelector('video')?.srcObject?.active);await page.getByRole('button',{name:'ダイアログを閉じる',exact:true}).click();await student(page)})
 for(const [mode,message] of [['missing','利用できるカメラがありません。手入力をご利用ください。'],['busy','カメラを起動できません。他のアプリで使用していないか確認してください。']]) await check('カメラエラー '+mode,async()=>{await page.evaluate(mode=>window.cameraMode=mode,mode);await camera(page).click();await page.getByText(message,{exact:true}).waitFor();await page.getByRole('button',{name:'キャンセル',exact:true}).click()})
 await check('カメラ映像停止時の案内とトラック終了',async()=>{await page.evaluate(()=>window.cameraMode='normal');await camera(page).click();await page.waitForFunction(()=>document.querySelector('video')?.srcObject?.active);await page.evaluate(()=>window.latestCamera.getVideoTracks()[0].dispatchEvent(new Event('ended')));await page.getByText('カメラ映像が停止しました。再試行してください。',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.latestCamera.getVideoTracks()[0].readyState),'ended');await page.getByRole('button',{name:'キャンセル',exact:true}).click()})
 await page.evaluate(()=>window.cameraMode='normal')
 await check('不正QR・スキャン継続',async()=>{const data=await QRCode.toDataURL('unrelated QR',{width:640});await page.evaluate(data=>window.qrImage=data,data);await camera(page).click();await page.getByText('学生用のQRコードを読み取ってください。',{exact:true}).waitFor();await page.getByRole('button',{name:'キャンセル',exact:true}).click()})
 await check('権限待機中のキャンセルでも停止',async()=>{await page.evaluate(()=>{window.qrImage='';window.cameraMode='delay';window.latestCamera=null});await camera(page).click();await page.waitForFunction(()=>window.latestCamera);await page.getByRole('button',{name:'キャンセル',exact:true}).click();await page.waitForTimeout(500);assert(await page.evaluate(()=>window.cameraStats.started===window.cameraStats.stopped+3))})
 await check('画面遷移でカメラ停止',async()=>{await page.evaluate(()=>window.cameraMode='normal');await camera(page).click();await page.waitForFunction(()=>document.querySelector('video')?.srcObject?.active);const tracks=await page.evaluate(()=>{window.beforeTrack=window.latestCamera.getVideoTracks()[0];return window.beforeTrack.readyState});assert.equal(tracks,'live');await page.evaluate(()=>{history.pushState({},'','/admin/dispose');dispatchEvent(new PopStateEvent('popstate'))});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.beforeTrack.readyState),'ended')})
 await check('A-03詳細からitemId引継ぎ・戻る',async()=>{state.status='保管中';state.returnInfo=null;await page.goto(origin+'/admin/manage?itemId=53');await page.getByRole('button',{name:'返却手続き',exact:true}).click();await next(page).waitFor();await page.getByRole('button',{name:'戻る',exact:true}).click();await page.waitForURL('**/admin/manage?itemId=53')})
 await check('不正IDの拒否',async()=>{await page.goto(origin+'/admin/return?itemId=invalid');await page.getByText('拾得物IDが正しくありません。検索画面から選び直してください。',{exact:true}).waitFor();assert(await next(page).isDisabled())})
 await check('ログアウト→AUTH-02',async()=>{await page.goto(origin+'/admin/return?itemId=53');await page.getByRole('button',{name:'ログアウト',exact:true}).click();await page.getByRole('dialog',{name:'ログアウトしますか？'}).getByRole('button',{name:'ログアウト',exact:true}).click();await page.waitForURL('**/admin/login')})
 await context.close()
} finally {await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({passed:results.length,results,metrics},null,2))}
