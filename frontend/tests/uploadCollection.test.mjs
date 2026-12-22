import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')
const objectSource = moduleUrl(await readFile(new URL('../src/components/admin/objectUrlSource.ts', import.meta.url), 'utf8'))
const { createUploadCollectionSource } = await import(moduleUrl((await readFile(new URL('../src/components/admin/uploadCollectionSource.ts', import.meta.url), 'utf8')).replace("'./objectUrlSource'", JSON.stringify(objectSource))))
function fixture() {
  const created = [], revoked = []
  const urls = { createObjectURL: () => { const src = `blob:${created.length}`; created.push(src); return src }, revokeObjectURL: src => revoked.push(src) }
  const file = new File(['image'], 'photo.png', { type: 'image/png' })
  return { created, revoked, urls, file }
}
test('carousel URLs are allocated only on subscribe; stable snapshots retain order and remote images', () => {
  const f = fixture(), source = createUploadCollectionSource([{ id: 'a', file: f.file }, { id: 'b', src: '/existing.png' }], f.urls)
  assert.deepEqual(f.created, []); const stop = source.subscribe(() => {})
  const snapshot = source.getSnapshot(); assert.strictEqual(source.getSnapshot(), snapshot)
  assert.deepEqual(snapshot.map(x => [x.id, x.src]), [['a', 'blob:0'], ['b', '/existing.png']]); stop()
  assert.deepEqual(f.revoked, f.created)
})
test('carousel shares resources until its last subscriber leaves and recreates on remount', () => {
  const f = fixture(), source = createUploadCollectionSource([{ id: 'a', file: f.file }], f.urls)
  const a = source.subscribe(() => {}), b = source.subscribe(() => {})
  assert.equal(f.created.length, 1); a(); assert.equal(f.revoked.length, 0); assert.equal(source.getSnapshot()[0].src, 'blob:0')
  b(); assert.deepEqual(f.revoked, ['blob:0']); const c = source.subscribe(() => {}); assert.equal(source.getSnapshot()[0].src, 'blob:1'); c(); assert.deepEqual(f.revoked, f.created)
})
test('replacement/deletion collections preserve IDs and release obsolete local previews', () => {
  const f = fixture(), first = createUploadCollectionSource([{ id: 'a', file: f.file }, { id: 'b', file: f.file }], f.urls)
  const stop = first.subscribe(() => {}); assert.equal(f.created.length, 2); stop()
  const next = createUploadCollectionSource([{ id: 'b', file: f.file }], f.urls), release = next.subscribe(() => {})
  assert.deepEqual(next.getSnapshot().map(x => x.id), ['b']); assert.equal(f.revoked.length, 2); release(); assert.deepEqual(f.revoked, f.created)
})
test('empty collection allocates no URL', () => {
  const f = fixture(), empty = createUploadCollectionSource([], f.urls), stop = empty.subscribe(() => {})
  assert.deepEqual(empty.getSnapshot(), []); stop(); assert.deepEqual(f.created, [])
})
