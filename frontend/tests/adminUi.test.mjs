import test from 'node:test'
import assert from 'node:assert/strict'
import { imageSelectionError, tableSelection, changeTableSelection } from '../src/components/admin/adminUiState.ts'
import { createObjectUrlSource } from '../src/components/admin/objectUrlSource.ts'
const png = { name: 'photo.png', type: 'image/png', size: 20 }
test('image max count is caller-defined; replacement subtracts the existing slot', () => {
  assert(imageSelectionError([png], 3, { maxImages: 3 }))
  assert.equal(imageSelectionError([png], 2, { maxImages: 3 }), undefined)
  assert.equal(imageSelectionError(Array(30).fill(png), 200, {}), undefined)
  assert(imageSelectionError([png], 0, { maxImages: 0 }))
})
test('non-image files and explicitly configured file types/sizes are rejected', () => {
  assert(imageSelectionError([{ ...png, type: 'text/plain' }], 0, {}))
  assert(imageSelectionError([png], 0, { accept: 'image/jpeg' }))
  assert(imageSelectionError([png], 0, { maxFileBytes: 19 }))
  assert.equal(imageSelectionError([png], 0, { maxFileBytes: 20, accept: '.png,image/jpeg' }), undefined)
})
test('select-all derives empty/partial/all from eligible internal item IDs', () => {
  assert.deepEqual(tableSelection([], []), { count: 0, all: false, mixed: false })
  assert.deepEqual(tableSelection([1], [1, 2]), { count: 1, all: false, mixed: true })
  assert.deepEqual(tableSelection([1, 2, 9], [1, 2, 2]), { count: 2, all: true, mixed: false })
})
test('select-all deduplicates, preserves off-page/disabled selections and does not mutate input', () => {
  const original = [9, 1, 1]
  assert.deepEqual(changeTableSelection(original, [1, 2, 2], true), [9, 1, 2])
  assert.deepEqual(changeTableSelection(original, [1, 2], false), [9])
  assert.deepEqual(original, [9, 1, 1])
})
test('same display number in different years is independent because selection uses itemId', () => {
  assert.deepEqual(changeTableSelection([1501], [1502], true), [1501, 1502])
  assert.deepEqual(changeTableSelection([1501, 1502], [1501], false), [1502])
})
test('object URLs allocate on subscribe, share while mounted, release and recreate on resubscribe', () => {
  const revoked = [], created = []
  const urls = { createObjectURL: () => { const src = `blob:${created.length}`; created.push(src); return src }, revokeObjectURL: src => revoked.push(src) }
  const source = createObjectUrlSource(new Blob(['image']), urls)
  assert.equal(source.getSnapshot(), undefined); assert.equal(created.length, 0)
  const releaseA = source.subscribe(() => {}), releaseB = source.subscribe(() => {})
  assert.equal(source.getSnapshot(), 'blob:0'); assert.equal(created.length, 1)
  releaseA(); assert.equal(revoked.length, 0); releaseB(); assert.deepEqual(revoked, ['blob:0'])
  const releaseC = source.subscribe(() => {}); assert.equal(source.getSnapshot(), 'blob:1'); releaseC()
  assert.deepEqual(revoked, created)
})
