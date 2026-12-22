import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFoundItemDraft, validateRegistration, registrationData, registrationFormData } from '../src/pages/admin/foundItemRegisterModel.ts'
import { registrationOptions as options } from '../src/pages/dev/foundItemFixtures.ts'
const image = new File(['fixed image'], 'photo.png', { type: 'image/png' })
const valid = () => ({ ...emptyFoundItemDraft(), categoryId: '1', buildingId: '1', foundDay: '2026-11-02' })
test('empty form is nonpublic and requires category, day, building and at least one photo', () => {
  const draft = emptyFoundItemDraft(); assert.equal(draft.isPublic, false)
  assert.deepEqual(Object.keys(validateRegistration(draft, [], options)).sort(), ['buildingId','categoryId','foundDay','images'])
})
test('required-only input is valid; empty optional values become null, colors become []', () => {
  const draft = valid(); assert.deepEqual(validateRegistration(draft, [{ file: image }], options), {})
  assert.deepEqual(registrationData(draft), { categoryId: 1, subcategoryId: null, colorIds: [], foundDay: '2026-11-02', foundTimeSlot: null, buildingId: 1, floorId: null, foundPlace: null, isPublic: false })
})
test('time 0 is preserved and distinct from null; invalid slots are rejected', () => {
  assert.equal(registrationData({ ...valid(), foundTimeSlot: '0' }).foundTimeSlot, 0)
  for (const slot of ['-1','24','1.5','NaN']) assert(validateRegistration({ ...valid(), foundTimeSlot: slot }, [{ file: image }], options).foundTimeSlot)
  assert.equal(validateRegistration({ ...valid(), foundTimeSlot: '23' }, [{ file: image }], options).foundTimeSlot, undefined)
})
test('category and building membership are validated instead of trusting selected IDs', () => {
  const errors = validateRegistration({ ...valid(), categoryId: '2', subcategoryIds: ['11'], buildingId: '2', floorId: '11' }, [{ file: image }], options)
  assert(errors.subcategoryIds); assert(errors.floorId)
  assert(validateRegistration({ ...valid(), categoryId: '999' }, [{ file: image }], options).categoryId)
})
test('subcategory <=1, colors <=3 with no duplicates or unknown IDs', () => {
  assert(validateRegistration({ ...valid(), subcategoryIds: ['11','12'] }, [{ file: image }], options).subcategoryIds)
  for (const ids of [['1','2','3','4'], ['1','1'], ['999']]) assert(validateRegistration({ ...valid(), colorIds: ids }, [{ file: image }], options).colorIds)
  assert.equal(validateRegistration({ ...valid(), colorIds: ['1','2','3'] }, [{ file: image }], options).colorIds, undefined)
})
test('calendar date and 50-character place boundary, including Unicode, are validated', () => {
  assert(validateRegistration({ ...valid(), foundDay: '2026-02-30' }, [{ file: image }], options).foundDay)
  assert.equal(validateRegistration({ ...valid(), foundPlace: '教'.repeat(50) }, [{ file: image }], options).foundPlace, undefined)
  assert(validateRegistration({ ...valid(), foundPlace: '教'.repeat(51) }, [{ file: image }], options).foundPlace)
  assert.equal(validateRegistration({ ...valid(), foundPlace: '🧳'.repeat(50) }, [{ file: image }], options).foundPlace, undefined)
})
test('payload whitelists inputs and excludes server-generated identifiers/status even if injected', () => {
  const data = registrationData({ ...valid(), itemNo: 99, academicYear: 2026, createdDay: '2026-01-01', itemStatus: '処分済み' })
  for (const key of ['itemNo','academicYear','createdDay','itemStatus']) assert(!(key in data))
})
test('multipart contains JSON data and repeated binary images', async () => {
  const data = registrationData(valid()), body = registrationFormData(data, [image, image])
  assert.equal(body.get('data').type, 'application/json'); assert.deepEqual(JSON.parse(await body.get('data').text()), data)
  assert.equal(body.getAll('images').length, 2); assert.equal(body.getAll('images')[0].name, 'photo.png')
})
