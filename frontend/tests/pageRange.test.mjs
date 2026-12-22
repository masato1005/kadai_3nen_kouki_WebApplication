import test from 'node:test'
import assert from 'node:assert/strict'
import { pageRange } from '../src/components/ui/pageRange.ts'

const result = (page, size, totalElements, count) => ({ page, size, totalElements, totalPages: Math.ceil(totalElements / size), items: Array.from({ length: count }) })
test('student API page is zero-based: first, middle and partial last page of 47', () => {
  assert.deepEqual(pageRange(result(0, 20, 47, 20)), { total: 47, from: 1, to: 20 })
  assert.deepEqual(pageRange(result(1, 20, 47, 20)), { total: 47, from: 21, to: 40 })
  assert.deepEqual(pageRange(result(2, 20, 47, 7)), { total: 47, from: 41, to: 47 })
})
test('admin page sizes 10/20/50/100 use actual metadata and returned rows', () => {
  for (const size of [10, 20, 50, 100]) assert.deepEqual(pageRange(result(0, size, 47, Math.min(47, size))), { total: 47, from: 1, to: Math.min(47, size) })
  assert.deepEqual(pageRange(result(4, 10, 47, 7)), { total: 47, from: 41, to: 47 })
})
test('zero results have no invented range; a single result has a range', () => {
  assert.deepEqual(pageRange(result(0, 20, 0, 0)), { total: 0, from: null, to: null })
  assert.deepEqual(pageRange(result(0, 20, 1, 1)), { total: 1, from: 1, to: 1 })
})
test('short and oversized item arrays never overstate returned range', () => {
  assert.deepEqual(pageRange(result(1, 20, 47, 3)), { total: 47, from: 21, to: 23 })
  assert.deepEqual(pageRange(result(2, 20, 47, 20)), { total: 47, from: 41, to: 47 })
  assert.deepEqual(pageRange(result(0, 20, 47, 30)), { total: 47, from: 1, to: 20 })
})
test('stale out-of-range/empty pages do not show a misleading from-to', () => {
  for (const item of [result(3, 20, 47, 7), result(0, 20, 47, 0), { ...result(0, 20, 47, 20), totalPages: 0 }]) assert.deepEqual(pageRange(item), { total: 47, from: null, to: null })
})
test('invalid metadata is handled without NaN or negative displayed ranges', () => {
  for (const total of [-1, NaN, Infinity, 1.5]) assert.equal(pageRange(result(0, 20, total, 1)), null)
  for (const [page, size] of [[-1, 20], [0.5, 20], [NaN, 20], [0, 0], [0, -1], [0, Infinity]]) assert.deepEqual(pageRange(result(page, size, 47, 1)), { total: 47, from: null, to: null })
})
