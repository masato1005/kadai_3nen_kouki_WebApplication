import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import QRCode from 'qrcode'
import fs from 'node:fs/promises'
const evidence=process.env.UI_EVIDENCE_DIR||'test-results/a04-camera-fix'
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[]
const context=await browser.newContext({serviceWorkers:'block'})
try{
 await context.addInitScript(()=>{
  localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now(),locked:false,pendingLogout:false}))
  window.cameraStreams=[];window.cameraCanvases=[];window.cameraPlayResolvers=[];window.cameraListeners=new Set()
  const add=HTMLVideoElement.prototype.addEventListener,remove=HTMLVideoElement.prototype.removeEventListener
  HTMLVideoElement.prototype.addEventListener=function(type,fn,...rest){if(type==='error'&&fn.name==='mediaError')window.cameraListeners.add(fn);return add.call(this,type,fn,...rest)}
  HTMLVideoElement.prototype.removeEventListener=function(type,fn,...rest){if(type==='error')window.cameraListeners.delete(fn);return remove.call(this,type,fn,...rest)}
  const play=HTMLMediaElement.prototype.play;let plays=0
  HTMLMediaElement.prototype.play=async function(){const ordinal=plays++;await play.call(this);if(ordinal<2)await new Promise(resolve=>window.cameraPlayResolvers[ordinal]=resolve)}
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;canvas.getContext('2d').fillRect(0,0,640,640)
   const stream=canvas.captureStream(5);window.cameraCanvases.push(canvas);window.cameraStreams.push(stream);return stream
  }}})
 })
 await context.route('**/api/**',r=>{
  const p=new URL(r.request().url()).pathname;if(!p.startsWith('/api/'))return r.continue()
  const data=p==='/api/admin/me'?{role:'ADMIN'}:p==='/api/admin/found-items/53'?{itemId:53,itemStatus:'保管中'}:{}
  return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)})
 })
 const page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto((process.env.UI_PREVIEW_URL||'http://localhost:5294')+'/admin/return?itemId=53')
 const open=()=>page.getByRole('button',{name:'カメラを起動してQRコードを読み取る'}).click()
 const message=page.getByText('カメラ映像が停止しました。再試行してください。',{exact:true})
 async function check(name,fn){await fn();results.push({name,pass:true});console.log('PASS',name)}
 await check('起動中終了後、遅いplay完了でもエラーと再試行を維持',async()=>{
  await open();await page.waitForFunction(()=>window.cameraPlayResolvers[0])
  await page.evaluate(()=>window.cameraStreams[0].getVideoTracks()[0].dispatchEvent(new Event('ended')))
  await message.waitFor();await page.evaluate(()=>window.cameraPlayResolvers[0]());await page.waitForTimeout(300)
  assert(await message.isVisible());assert(await page.getByRole('button',{name:'カメラを再試行'}).isVisible())
  assert.equal(await page.evaluate(()=>window.cameraStreams[0].getVideoTracks()[0].readyState),'ended')
  assert.equal(await page.evaluate(()=>window.cameraListeners.size),0)
 })
 await check('再試行中に旧playが完了しても新映像を維持',async()=>{
  await page.getByRole('button',{name:'カメラを再試行'}).click();await page.waitForFunction(()=>window.cameraPlayResolvers[1])
  await page.evaluate(()=>window.cameraStreams[1].getVideoTracks()[0].dispatchEvent(new Event('ended')));await message.waitFor()
  await page.getByRole('button',{name:'カメラを再試行'}).click()
  await page.waitForFunction(()=>window.cameraStreams.length===3&&document.querySelector('.a04-scan__frame')?.textContent.includes('QRコードを枠内に'))
  await page.evaluate(()=>window.cameraPlayResolvers[1]());await page.waitForTimeout(300)
  assert(await page.evaluate(()=>document.querySelector('video').srcObject===window.cameraStreams[2]&&window.cameraStreams[2].active))
  assert.equal(await page.evaluate(()=>window.cameraListeners.size),1)
 })
 await check('再試行後に実jsQR解析・先頭ゼロ付き学生情報を自動入力',async()=>{
  const data=await QRCode.toDataURL(JSON.stringify({studentId:'0001234567',name:'QR Student'}),{width:640,margin:4})
  await page.evaluate(async data=>{const img=new Image();img.src=data;await img.decode();window.cameraCanvases.at(-1).getContext('2d').drawImage(img,0,0,640,640)},data)
  await page.waitForFunction(()=>document.querySelector('input[placeholder="例：24fi999"]')?.value==='0001234567')
  assert.equal(await page.getByLabel('生徒氏名').inputValue(),'QR Student');assert.equal(await page.locator('video').count(),0)
  assert(await page.evaluate(()=>window.cameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'&&t.onended===null))))
  assert.equal(await page.evaluate(()=>window.cameraListeners.size),0)
 })
 await check('閉じる操作でストリーム・リスナーを解放',async()=>{
  await open();await page.waitForFunction(()=>window.cameraStreams.length===4&&document.querySelector('video')?.srcObject?.active)
  await page.getByRole('button',{name:'ダイアログを閉じる',exact:true}).click()
  assert(await page.evaluate(()=>window.cameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'&&t.onended===null))))
  assert.equal(await page.evaluate(()=>window.cameraListeners.size),0)
 })
 await check('画面遷移でもカメラを終了',async()=>{
  await open();await page.waitForFunction(()=>window.cameraStreams.length===5&&document.querySelector('video')?.srcObject?.active)
  await page.evaluate(()=>{history.pushState({},'','/admin/search');dispatchEvent(new PopStateEvent('popstate'))})
  await page.waitForTimeout(200);assert(await page.evaluate(()=>window.cameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))))
  assert.equal(await page.evaluate(()=>window.cameraListeners.size),0)
 })
 assert.deepEqual(errors,[])
}finally{await browser.close();await fs.writeFile(evidence+'/camera-results.json',JSON.stringify({results},null,2))}
