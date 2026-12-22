import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
const url = code => 'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText).toString('base64')
const model = await import(url(await fs.readFile(new URL('../src/pages/admin/returnModel.ts',import.meta.url),'utf8')))
const valid={receiverStudentId:'26fi001',receiverStudentName:'学生 太郎',handler:'厚生 花子'}
for(const [field,max] of [['receiverStudentId',10],['receiverStudentName',20],['handler',20]])for(const [value,bad] of [['',true],['   ',true],['あ'.repeat(max),false],['あ'.repeat(max+1),true]])test(field+' '+value.length+'文字',()=>assert.equal(Boolean(model.validateReturn({...valid,[field]:value},true)[field]),bad))
for(const status of ['保管中','処分予定','返却済み','処分済み'])test(status+'の返却可否',()=>assert.equal(model.isReturnable(status),['保管中','処分予定'].includes(status)))
for(const value of ['url','{}','null','[]','{"studentId":"x"}','{"studentId":1,"name":"x"}',JSON.stringify({studentId:'x'.repeat(11),name:'名'}),JSON.stringify({studentId:'x',name:'名'.repeat(21)})])test('不正QR '+value.slice(0,25),()=>assert.throws(()=>model.decodeStudentQr(value)))
test('S-07の生成QRをjsQRで実解析',async()=>{
 const src=(await fs.readFile(new URL('../src/components/qrPayload.ts',import.meta.url),'utf8')).replace(/^import type.*$/m,'')
 const {encodeStudentQr}=await import(url(src))
 const qr=QRCode.create(encodeStudentQr({studentId:valid.receiverStudentId,name:valid.receiverStudentName}))
 const scale=8,margin=4,size=(qr.modules.size+margin*2)*scale,pixels=new Uint8ClampedArray(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.floor(y/scale)-margin,c=Math.floor(x/scale)-margin,d=r>=0&&c>=0&&r<qr.modules.size&&c<qr.modules.size&&qr.modules.get(r,c),i=(y*size+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=d?0:255;pixels[i+3]=255}
 const result=jsQR(pixels,size,size);assert(result);assert.deepEqual(model.decodeStudentQr(result.data),{receiverStudentId:valid.receiverStudentId,receiverStudentName:valid.receiverStudentName})
})
test('文字種を独自制限せず前後空白を勝手に除去しない',()=>assert.deepEqual(model.decodeStudentQr('{"studentId":" 学生１ ","name":" 氏名 "}'),{receiverStudentId:' 学生１ ',receiverStudentName:' 氏名 '}))
let serial=0
async function client(t,response){
 const old={window:globalThis.window,fetch:globalThis.fetch};globalThis.window={location:{origin:'http://localhost:5294'},setTimeout,clearTimeout};const calls=[]
 globalThis.fetch=async(u,init)=>{calls.push({url:String(u),init});return response(String(u),init)}
 t.after(()=>{globalThis.window=old.window;globalThis.fetch=old.fetch})
 const src=await fs.readFile(new URL('../src/api/studentAuth.ts',import.meta.url),'utf8')
 const common=url(src.replace('import.meta.env.VITE_API_BASE_URL',"''")+'\n//'+serial++)
 const api=await fs.readFile(new URL('../src/api/foundItemReturn.ts',import.meta.url),'utf8')
 return {...await import(url(api.replace("'./studentAuth'",JSON.stringify(common)))),calls}
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
test('API-26 内部ID・入力・CSRF・Cookie送信',async t=>{
 const api=await client(t,u=>u.endsWith('/csrf')?json({headerName:'X-CSRF-TOKEN',token:'fixture'}):json({itemId:53,itemStatus:'返却済み',receivedAt:'2026-11-16T10:00:00Z'}))
 await api.returnFoundItem(53,valid);assert(api.calls[1].url.endsWith('/53/return'));const {init}=api.calls[1];assert.equal(init.method,'POST');assert.equal(init.credentials,'include');assert.equal(init.headers['X-CSRF-TOKEN'],'fixture');assert.deepEqual(JSON.parse(init.body),valid)
})
for(const status of [400,401,403,404,409,500])test('API-26 '+status+'を成功扱いしない',async t=>{const api=await client(t,u=>u.endsWith('/csrf')?json({headerName:'X-CSRF-TOKEN',token:'fixture'}):json({},status));await assert.rejects(api.returnFoundItem(53,valid),e=>e.status===status)})
test('API-23 別itemIdを拒否',async t=>{const api=await client(t,()=>json({itemId:54,itemStatus:'保管中'}));await assert.rejects(api.getReturnTarget(53))})
