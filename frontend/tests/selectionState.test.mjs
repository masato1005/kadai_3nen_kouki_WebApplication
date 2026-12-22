import test from 'node:test'
import assert from 'node:assert/strict'
import { changeSelection, sameSelection, selectionLimit, uniqueValues } from '../src/components/ui/selectionState.ts'

test('normalization preserves order without modifying input',()=>{
  const input=['a','a','b','a'];assert.deepEqual(uniqueValues(input),['a','b']);assert.deepEqual(input,['a','a','b','a'])
  assert.equal(sameSelection(['a','b'],['b','a']),false)
})
test('repeated check events are idempotent; unlimited selection can exceed three',()=>{
  let value=[]
  for(const id of ['a','b','c','d','e'])value=changeSelection(value,id,true)
  assert.equal(value.length,5);assert.deepEqual(changeSelection(value,'a',true),value)
  assert.deepEqual(changeSelection(['a'],'absent',false),['a'])
})
test('every valid subset of four choices stays unique and <=3 through checked/unchecked operations',()=>{
  const ids=['a','b','c','d']
  for(let mask=0;mask<16;mask++) {
    const initial=ids.filter((_,index)=>mask&(1<<index));if(initial.length>3)continue
    for(const id of ids)for(const checked of [true,false]) {
      const next=changeSelection(initial,id,checked,3)
      assert(next.length<=3);assert.equal(new Set(next).size,next.length)
      if(!checked)assert(!next.includes(id))
      if(checked && initial.length<3)assert(next.includes(id))
      if(checked && initial.length===3 && !initial.includes(id))assert.deepEqual(next,initial)
    }
  }
})
test('maximum one replaces the previous choice and still permits clearing',()=>{
  assert.deepEqual(changeSelection(['a'],'b',true,1),['b'])
  assert.deepEqual(changeSelection(['b'],'b',false,1),[])
})
test('invalid externally supplied selection is not silently truncated; removing repairs it',()=>{
  const supplied=['a','b','c','d']
  assert.deepEqual(changeSelection(supplied,'e',true,3),supplied)
  assert.deepEqual(changeSelection(supplied,'d',false,3),['a','b','c'])
})
test('maximum must be a positive integer; undefined means no configured cap',()=>{
  for(const value of [0,-1,1.5,Infinity,NaN])assert.throws(()=>selectionLimit(value),RangeError)
  assert.equal(selectionLimit(undefined),undefined)
})
