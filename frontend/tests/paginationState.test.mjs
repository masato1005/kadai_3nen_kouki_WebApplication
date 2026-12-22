import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paginationState } from '../src/components/ui/paginationState.ts'

test('0/1 pages and invalid totals are safe', () => {
  for (const total of [0, -1, Infinity, NaN]) assert.deepEqual(paginationState(4, total), { total: 0, current: 0, pages: [] })
  assert.deepEqual(paginationState(5, 1), { total: 1, current: 0, pages: [0] })
})
test('first page matches the Figma 1,2,3,…,15 sequence', () => assert.deepEqual(paginationState(0,15).pages, [0,1,2,'gap',14]))
test('middle and final pages remain visible with bounded page counts', () => {
  for (let page = 0; page < 100; page++) {
    const { pages } = paginationState(page,100)
    assert(pages.includes(page)); assert(pages.includes(0)); assert(pages.includes(99)); assert(pages.length <= 9)
    const numbers = pages.filter(value => typeof value === 'number')
    assert.equal(numbers.length, new Set(numbers).size)
  }
  assert.deepEqual(paginationState(14,15).pages, [0,'gap',12,13,14])
})
test('normalizes invalid/outdated page indices without issuing a callback', () => {
  assert.equal(paginationState(-5,15).current, 0)
  assert.equal(paginationState(100,15).current, 14)
  assert.equal(paginationState(NaN,15).current, 0)
  assert.equal(paginationState(2.8,15).current, 2)
})
