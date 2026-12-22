import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'
const require = createRequire(import.meta.url)
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText).toString('base64')
const query = moduleUrl(await fs.readFile(new URL('../src/api/adminSearchQuery.ts',import.meta.url),'utf8'))
let source = await fs.readFile(new URL('../src/pages/admin/adminSearchMemory.ts',import.meta.url),'utf8')
source = source.replace("'react'",JSON.stringify(pathToFileURL(require.resolve('react')).href))
  .replace("'../../api/adminSearchQuery'",JSON.stringify(query))
  .replace("import { getAdminItem } from '../../api/foundItemEdit'",'const getAdminItem = id => globalThis.memoryTestRead(id)')
const {AdminSearchMemory,matchesAppliedFilter} = await import(moduleUrl(source))
const options={categories:[{id:1,name:'電子機器'},{id:2,name:'傘'}],subcategories:[{id:10,name:'マウス',categoryId:1},{id:20,name:'長傘',categoryId:2}],colors:[{id:1,name:'黒'},{id:2,name:'白'}],buildings:[{id:1,name:'1号館'},{id:2,name:'2号館'}],floors:[]}
const filters = patch => ({itemNo:'',categoryId:'',subcategoryIds:[],colorIds:[],foundDay:'',buildingId:'',floorId:'',status:[],...patch})
const detail = patch => ({itemId:30,itemNo:130,academicYear:2026,categoryId:1,subcategoryId:10,colorIds:[1],foundDay:'2026-11-01',foundTimeSlot:1,buildingId:1,floorId:null,foundPlace:'101',isPublic:true,itemStatus:'保管中',createdDay:'2026-11-01',images:[{imageId:30,url:'image30'}],returnInfo:null,disposedAt:null,...patch})
const row = patch => ({...detail(),category:'電子機器',subcategory:'マウス',colors:['黒'],thumbnailImageId:30,thumbnailUrl:'image30',...patch})
function setup(filter=filters()) {
 const memory = new AdminSearchMemory()
 const snapshot={filter,draft:filters({status:['処分済み']}),page:1,size:20,options,items:[row(),row({itemId:31,academicYear:2025})],total:42,pages:3,collapsed:true,x:0,y:700,horizontal:420,itemId:30,top:480}
 memory.save(snapshot);memory.enterDetail();return {memory,snapshot}
}
for(const [from,to] of [['保管中','返却済み'],['返却済み','保管中']])test(from+'→'+to+' updates itemId only and preserves position',()=>{
 const {memory,snapshot}=setup();memory.markUpdated(30);memory.acceptDetail(detail({itemStatus:to}),options)
 const restored=memory.restore();assert.equal(restored.items[0].itemStatus,to);assert.equal(restored.items[1],snapshot.items[1]);assert.equal(restored.page,1);assert.equal(restored.size,20);assert.equal(restored.y,700);assert.equal(restored.horizontal,420);assert.equal(restored.total,42)
})
test('held filter removes only returned row, adjusts counts/pages and ignores unsent draft',()=>{
 const {memory}=setup(filters({status:['保管中']}));memory.markUpdated(30);memory.acceptDetail(detail({itemStatus:'返却済み'}),options)
 assert.deepEqual(memory.restore().items.map(i=>i.itemId),[31]);assert.equal(memory.restore().total,41);assert.equal(memory.restore().pages,3);assert.equal(memory.restore().page,1)
})
test('multiple corrections in detail can restore an excluded row at its original position',()=>{
 const {memory}=setup(filters({status:['保管中']}));for(const status of ['返却済み','保管中']){memory.markUpdated(30);memory.acceptDetail(detail({itemStatus:status}),options)}
 assert.deepEqual(memory.restore().items.map(i=>i.itemId),[30,31]);assert.equal(memory.restore().total,42)
})
test('cancelled/failed writes never mark success or change cached rows',()=>{
 const {memory,snapshot}=setup();memory.acceptDetail(detail({itemStatus:'返却済み'}),options);assert.equal(memory.restore(),snapshot)
})
test('all table fields are projected from latest detail and options',()=>{
 const {memory}=setup();memory.markUpdated(30);memory.acceptDetail(detail({categoryId:2,subcategoryId:20,colorIds:[2],foundPlace:'new',buildingId:2,images:[{imageId:9,url:'new-image'}],isPublic:false}),options)
 const row=memory.restore().items[0];assert.equal(row.category,'傘');assert.equal(row.subcategory,'長傘');assert.deepEqual(row.colors,['白']);assert.equal(row.buildingId,2);assert.equal(row.foundPlace,'new');assert.equal(row.thumbnailImageId,9);assert.equal(row.thumbnailUrl,'new-image');assert.equal(row.isPublic,false)
})
for(const filter of [{categoryId:'2'},{subcategoryIds:['20']},{colorIds:['2']},{foundDay:'2026-11-02'},{buildingId:'2'},{buildingId:'1',floorId:'9'}])test('applied filter excludes nonmatching '+JSON.stringify(filter),()=>assert.equal(matchesAppliedFilter(detail(),filters(filter)),false))
test('within field OR and across fields AND follow actual API-22 query',()=>{
 assert(matchesAppliedFilter(detail(),filters({subcategoryIds:['20','10'],colorIds:['2','1'],categoryId:'1'})))
 assert(!matchesAppliedFilter(detail(),filters({subcategoryIds:['10'],colorIds:['2'],categoryId:'1'})))
 // Current frontend API-22 No query omits all classification/status filters.
 assert(matchesAppliedFilter(detail(),filters({itemNo:'130',categoryId:'2',status:['返却済み']})))
})
test('already loaded detail requires no further GET; pending requests are shared',async()=>{
 const {memory}=setup();let calls=0;let release;globalThis.memoryTestRead=()=>{calls++;return new Promise(resolve=>release=resolve)}
 memory.markUpdated(30);const detailLoad=memory.loadDetail(30);const refresh=memory.refreshUpdatedItems();assert.equal(calls,1);release(detail({itemStatus:'返却済み'}));await detailLoad;await refresh;await memory.refreshUpdatedItems();assert.equal(calls,1)
})
test('failed detail refresh remains retryable and does not issue search',async()=>{
 const {memory,snapshot}=setup();memory.markUpdated(30);globalThis.memoryTestRead=async()=>{throw Error('offline')};await assert.rejects(memory.refreshUpdatedItems());assert(memory.hasPending());assert.equal(memory.restore(),snapshot)
 globalThis.memoryTestRead=async()=>detail({itemStatus:'返却済み'});await memory.refreshUpdatedItems();assert.equal(memory.restore().items[0].itemStatus,'返却済み');assert(!memory.hasPending())
})
test('logout clears cached updates including late detail responses',()=>{
 const {memory}=setup();memory.markUpdated(30);memory.clear();memory.acceptDetail(detail(),options);assert.equal(memory.restore(),undefined);assert(!memory.hasPending())
})

test('removal adjusts total/page count once and zero-result snapshots are valid',()=>{
 const {memory,snapshot}=setup(filters({status:['保管中']}));memory.save({...snapshot,items:[snapshot.items[0]],total:1,pages:1,page:0})
 for(let attempt=0;attempt<2;attempt++){memory.markUpdated(30);memory.acceptDetail(detail({itemStatus:'返却済み'}),options)}
 assert.equal(memory.restore().total,0);assert.equal(memory.restore().pages,0);assert.deepEqual(memory.restore().items,[])
})

test('resolved updated detail is reused while options or navigation are still pending',async()=>{
 const {memory}=setup();let calls=0;globalThis.memoryTestRead=async()=>{calls++;return detail({itemStatus:'返却済み'})}
 memory.markUpdated(30);await memory.loadDetail(30);await memory.refreshUpdatedItems();assert.equal(calls,1);assert.equal(memory.restore().items[0].itemStatus,'返却済み')
})
