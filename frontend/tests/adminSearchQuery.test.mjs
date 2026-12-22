import test from 'node:test'
import assert from 'node:assert/strict'
import {adminSearchQuery, ADMIN_ITEM_STATUSES} from '../src/api/adminSearchQuery.ts'
test('initial and clear use no business filters; zero-based page and size=10',()=>{
 assert.equal(adminSearchQuery(),'page=0&size=10')
 assert.equal(adminSearchQuery({categoryId:'',buildingId:'',floorId:'',status:''}),'page=0&size=10')
})
test('No wins across years and discards every other filter',()=>{
 assert.equal(adminSearchQuery({itemNo:101,categoryId:2,subcategoryIds:[3,4],colorIds:[5],foundDay:'2026-11-01',buildingId:1,floorId:11,status:'保管中',page:1,size:20}),'itemNo=101&page=1&size=20')
})
test('optional category, repeated OR arrays, AND fields and pagination stay intact',()=>{
 const q=new URLSearchParams(adminSearchQuery({subcategoryIds:[10,11],colorIds:[1,2],foundDay:'2026-11-01',buildingId:1,floorId:11,status:'処分予定',page:2,size:50}))
 assert.deepEqual(q.getAll('subcategoryIds'),['10','11']);assert.deepEqual(q.getAll('colorIds'),['1','2'])
 assert(!q.has('categoryId'));assert.equal(q.get('status'),'処分予定');assert.equal(q.get('page'),'2')
 assert(!q.has('subcategoryIds[]'))
})
for(const status of ADMIN_ITEM_STATUSES)test(`scalar Japanese status: ${status}`,()=>{
 assert.equal(new URLSearchParams(adminSearchQuery({status})).get('status'),status)
})
test('all allowed page sizes; invalid values never reach fetch',()=>{
 for(const size of [10,20,50,100])assert.equal(new URLSearchParams(adminSearchQuery({size})).get('size'),String(size))
 for(const params of [{itemNo:0},{itemNo:'1.1'},{itemNo:'x'},{page:-1},{size:30},{floorId:1},{status:['保管中','処分予定']},{status:'HELD'}])assert.throws(()=>adminSearchQuery(params))
})
