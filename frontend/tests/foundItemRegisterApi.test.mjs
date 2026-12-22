import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'
let serial=0
const moduleUrl=source=>`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext}}).outputText+`\n// ${serial++}`).toString('base64')}`
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
const options={categories:[{id:1,name:'電子機器'}],subcategories:[{id:11,categoryId:1,name:'USBメモリ'}],colors:[{id:1,name:'黒'}],buildings:[{id:1,name:'1号館'}],floors:[{id:11,buildingId:1,name:'1階'}]}
const created={itemId:1501,itemNo:5,academicYear:2026,createdDay:'2026-11-04',itemStatus:'保管中'}
async function client(t,mock){
 const previous={window:globalThis.window,fetch:globalThis.fetch};globalThis.window={location:{origin:'http://127.0.0.1:5196'},setTimeout,clearTimeout}
 const calls=[];globalThis.fetch=async(url,init)=>{calls.push({url,init});return mock(url,init)}
 t.after(()=>{globalThis.fetch=previous.fetch;if(previous.window===undefined)delete globalThis.window;else globalThis.window=previous.window})
 const common=moduleUrl((await readFile(new URL('../src/api/studentAuth.ts',import.meta.url),'utf8')).replace('import.meta.env.VITE_API_BASE_URL',"''"))
 const policy=moduleUrl(await readFile(new URL('../src/pages/admin/foundItemImagePolicy.ts',import.meta.url),'utf8'))
 const model=moduleUrl((await readFile(new URL('../src/pages/admin/foundItemRegisterModel.ts',import.meta.url),'utf8')).replace("'./foundItemImagePolicy.ts'",JSON.stringify(policy)))
 const adapt=async file=>import(moduleUrl((await readFile(new URL(file,import.meta.url),'utf8')).replace("'./studentAuth'",JSON.stringify(common)).replace("'../pages/admin/foundItemRegisterModel'",JSON.stringify(model))))
 return{calls,optionsApi:await adapt('../src/api/itemOptions.ts'),registerApi:await adapt('../src/api/foundItemRegister.ts'),model:await import(model)}
}
test('API-05 uses GET with session Cookie and no business parameters or CSRF',async t=>{
 const c=await client(t,()=>json(options));assert.deepEqual(await c.optionsApi.getItemOptions(),options)
 assert.equal(c.calls[0].url.pathname,'/api/items/options');assert.equal(c.calls[0].url.search,'');assert.equal(c.calls[0].init.body,undefined)
 assert.equal(c.calls[0].init.credentials,'include');assert.equal(c.calls[0].init.cache,'no-store');assert.deepEqual(c.calls[0].init.headers,{Accept:'application/json'})
})
for(const [label,body]of[['missing collection',{...options,floors:undefined}],['duplicate ID',{...options,colors:[{id:1,name:'黒'},{id:1,name:'白'}]}],['foreign category',{...options,subcategories:[{id:11,categoryId:9,name:'USBメモリ'}]}],['foreign building',{...options,floors:[{id:11,buildingId:9,name:'1階'}]}],['invalid ID',{...options,categories:[{id:0,name:'電子機器'}]}]])test(`API-05 rejects ${label}`,async t=>{
 const c=await client(t,()=>json(body));await assert.rejects(c.optionsApi.getItemOptions(),e=>e.kind==='response')
})
test('API-24 uses dynamic CSRF and browser multipart boundary with JSON + repeated files',async t=>{
 const c=await client(t,url=>url.pathname.endsWith('/csrf')?json({token:'fixture-csrf',headerName:'X-Fixture-CSRF'}):json(created,201))
 const data=c.model.registrationData({...c.model.emptyFoundItemDraft(),categoryId:'1',buildingId:'1',foundDay:'2026-11-04',foundTimeSlot:'0'})
 const files=[new File(['a'],'a.png',{type:'image/png'}),new File(['b'],'b.png',{type:'image/png'})]
 assert.deepEqual(await c.registerApi.createFoundItem(data,files),created);assert.deepEqual(c.calls.map(c=>c.url.pathname),['/api/auth/csrf','/api/admin/found-items'])
 const request=c.calls[1].init;assert.equal(request.method,'POST');assert.equal(request.credentials,'include');assert.equal(request.headers['X-Fixture-CSRF'],'fixture-csrf')
 assert(!Object.keys(request.headers).some(key=>key.toLowerCase()==='content-type'));assert(request.body instanceof FormData)
 assert.equal(request.body.get('data').type,'application/json');assert.deepEqual(JSON.parse(await request.body.get('data').text()),data)
 assert.equal(request.body.getAll('images').length,2);assert.equal(data.foundTimeSlot,0);assert.equal(data.floorId,null)
})
test('API-29 failure prevents API-24 POST',async t=>{
 const c=await client(t,()=>json({},500));await assert.rejects(c.registerApi.createFoundItem({},[]),e=>e.status===500);assert.equal(c.calls.length,1)
})
for(const status of[400,401,403,409,500])test(`API-24 ${status} remains a failure, not success`,async t=>{
 const c=await client(t,url=>url.pathname.endsWith('/csrf')?json({token:'fixture',headerName:'X-Fixture'}):json({},status));await assert.rejects(c.registerApi.createFoundItem({},[]),e=>e.kind==='http'&&e.status===status)
})
for(const [label,body]of[['missing field',{...created,itemId:undefined}],['non-held',{...created,itemStatus:'返却済み'}],['overflow ID',{...created,itemId:2147483648}],['invalid date',{...created,createdDay:'2026-02-30'}],['array',[]]])test(`API-24 rejects malformed 201: ${label}`,async t=>{
 const c=await client(t,url=>url.pathname.endsWith('/csrf')?json({token:'fixture',headerName:'X-Fixture'}):json(body,201));await assert.rejects(c.registerApi.createFoundItem({},[]),e=>e.kind==='response')
})

for(const[status,code,message]of[
 [400,'INVALID_REQUEST','対応していない画像形式です'],
 [413,'PAYLOAD_TOO_LARGE','画像1枚の容量は10MB以下にしてください。'],
 [500,'INTERNAL_SERVER_ERROR','画像の変換に失敗しました。時間をおいて再度お試しいただくか、JPEG・PNGを選択してください。'],
])test(`D-07 agreed public message survives ${status}; request is still a failure`,async t=>{
 const c=await client(t,url=>url.pathname.endsWith('/csrf')?json({token:'fixture',headerName:'X-Fixture'}):json({code,message},status))
 await assert.rejects(c.registerApi.createFoundItem({},[]),e=>e.status===status&&c.registerApi.registrationErrorMessage(e)===message)
})
test('D-07 unknown/internal message remains private, no conversion failure inferred from500',async t=>{
 const c=await client(t,url=>url.pathname.endsWith('/csrf')?json({token:'fixture',headerName:'X-Fixture'}):json({code:'INTERNAL_SERVER_ERROR',message:'SECRET SQL'},500))
 await assert.rejects(c.registerApi.createFoundItem({},[]),e=>!/(SECRET|変換)/.test(c.registerApi.registrationErrorMessage(e)))
})
