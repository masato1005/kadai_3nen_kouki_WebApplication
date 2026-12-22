import test from 'node:test'
import assert from 'node:assert/strict'
import {createItemView,restrictedItemMessage} from '../src/components/items/itemModel.ts'
import {emptySearchValue,visibleSearchValue} from '../src/components/items/searchModel.ts'
import {changeCascadeParent} from '../src/components/ui/cascadeState.ts'

const dirty={itemId:1501,itemNo:7,academicYear:2026,category:'SECRET_CATEGORY',subcategory:'SECRET_SUBCATEGORY',colors:['SECRET_COLOR'],photo:{src:'https://private.invalid/secret',alt:'SECRET_ALT'},extra:'SECRET_EXTRA'}
for(const displayState of ['PRIVATE_HELD','NOT_HELD'])test(`${displayState}: whitelist strips all classification, URL, alt and unexpected fields`,()=>{
  const model=createItemView({...dirty,displayState})
  assert.deepEqual(model,{itemId:1501,itemNo:7,academicYear:2026,displayState})
  assert(!JSON.stringify(model).includes('SECRET'));assert(!JSON.stringify(model).includes('private.invalid'))
})
test('unknown future state fails closed; item status/private metadata never spreads',()=>{
  const model=createItemView({...dirty,displayState:'UNKNOWN'})
  assert.equal(model.displayState,'PRIVATE_HELD');assert.equal(Object.keys(model).length,4)
})
test('explicit unavailable flag cannot be promoted to a public model',()=>{
  const model=createItemView({...dirty,displayState:'PUBLIC_HELD',available:false})
  assert.equal(model.displayState,'PRIVATE_HELD');assert(!JSON.stringify(model).includes('SECRET'))
})
test('public projection clones photo and colors, deduplicates without mutating caller',()=>{
  const source={...dirty,displayState:'PUBLIC_HELD',colors:['黒','黒','白']}
  const model=createItemView(source)
  assert.deepEqual(model.colors,['黒','白']);assert.notEqual(model.photo,source.photo)
  assert(!('extra'in model));assert.deepEqual(source.colors,['黒','黒','白'])
})
test('restricted messages distinguish not-held and private without a raw reason/status',()=>{
  assert.equal(restrictedItemMessage('PRIVATE_HELD'),'この拾得物は現在確認できません')
  assert.match(restrictedItemMessage('NOT_HELD'),/処分予定・返却済み・処分済み/)
})
test('student search projection strips admin-only fields, retains No and classification for caller priority',()=>{
  const value={...emptySearchValue(),itemNo:'7',categoryId:'1',subcategoryIds:['2','2'],colorIds:['1','1'],foundDay:'2026-11-02',buildingId:'1',floorId:'2',status:'保管中'}
  const model=visibleSearchValue('student',value)
  assert.equal(model.itemNo,'7');assert.equal(model.categoryId,'1');assert.deepEqual(model.subcategoryIds,['2'])
  for(const field of ['foundDay','buildingId','floorId','status'])assert.equal(model[field],'')
  assert.deepEqual(value.colorIds,['1','1'])
})
test('bookmark search does not emit No/admin fields and category is optional',()=>{
  const model=visibleSearchValue('bookmarks',{...emptySearchValue(),itemNo:'7',colorIds:['1']})
  assert.equal(model.itemNo,'');assert.equal(model.categoryId,'');assert.deepEqual(model.colorIds,['1'])
})
test('admin search preserves contracted foundDay, location, status; reset is fresh',()=>{
  const value={...emptySearchValue(),foundDay:'2026-11-02',buildingId:'1',floorId:'2',status:'処分予定'}
  assert.deepEqual(visibleSearchValue('admin',value),value)
  const a=emptySearchValue(),b=emptySearchValue();assert.notEqual(a,b);assert.notEqual(a.colorIds,b.colorIds)
})
test('shared cascade clears foreign/unknown children and deduplicates remaining choices',()=>{
  const options=[{parentValue:'1',value:'2'},{parentValue:'1',value:'3'},{parentValue:'2',value:'4'}]
  assert.deepEqual(changeCascadeParent('1',['2','2','4','old'],options),{parentValue:'1',childValues:['2']})
  assert.deepEqual(changeCascadeParent('2',['2','3'],options),{parentValue:'2',childValues:[]})
  assert.deepEqual(changeCascadeParent('', ['2'],options),{parentValue:'',childValues:[]})
})
