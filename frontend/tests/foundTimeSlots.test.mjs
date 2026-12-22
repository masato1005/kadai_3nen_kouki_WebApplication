import test from 'node:test'
import assert from 'node:assert/strict'
import { foundTimeSlotOptions, foundTimeSlotLabel, currentTokyoHour, currentTokyoDate } from '../src/pages/admin/foundTimeSlots.ts'

test('unselected is enabled and distinct from the midnight slot', () => {
  assert.equal(foundTimeSlotOptions.length, 25)
  assert.deepEqual(foundTimeSlotOptions[0], { value: '', label: '未選択' })
  assert.deepEqual(foundTimeSlotOptions[1], { value: '0', label: '0時〜1時' })
})
test('all 24 slots preserve the API starting hour without a value24', () => {
  assert.deepEqual(foundTimeSlotOptions.slice(1).map(x => Number(x.value)), Array.from({ length: 24 }, (_, i) => i))
  assert.equal(new Set(foundTimeSlotOptions.map(x => x.value)).size, 25)
  assert.equal(foundTimeSlotLabel(15), '15時〜16時')
})
test('the final slot ends at next-day midnight', () => {
  assert.equal(foundTimeSlotLabel(22), '22時〜23時')
  assert.equal(foundTimeSlotLabel(23), '23時〜翌0時')
  assert.deepEqual(foundTimeSlotOptions.at(-1), { value: '23', label: '23時〜翌0時' })
})

for (const [instant, expected] of [
  ['2026-11-05T00:15:00Z', '9'], ['2026-11-05T06:45:00Z', '15'],
  ['2026-11-05T14:50:00Z', '23'], ['2026-11-04T15:10:00Z', '0'],
]) test(`JST initial hour ${instant} -> ${expected}`, () => {
  assert.equal(currentTokyoHour(new Date(instant)), expected)
})
test('JST does not depend on the device time zone or return24 at midnight', () => {
  const previous = process.env.TZ
  try {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
      process.env.TZ = zone
      assert.equal(currentTokyoHour(new Date('2026-11-04T15:00:00Z')), '0')
      assert.equal(currentTokyoHour(new Date('2026-11-05T14:59:59Z')), '23')
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous }
})

for (const [instant, expected] of [
  ['2026-11-04T14:59:59Z', '2026-11-04'], ['2026-11-04T15:00:00Z', '2026-11-05'],
  ['2026-11-05T00:15:00Z', '2026-11-05'], ['2026-11-05T23:30:00Z', '2026-11-06'],
  ['2026-12-31T15:00:00Z', '2027-01-01'], ['2028-02-28T15:00:00Z', '2028-02-29'],
]) test(`JST calendar date ${instant} -> ${expected}`, () => {
  assert.equal(currentTokyoDate(new Date(instant)), expected)
})
test('JST date stays YYYY-MM-DD independently of device time zone', () => {
  const previous = process.env.TZ
  try {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
      process.env.TZ = zone
      assert.equal(currentTokyoDate(new Date('2026-11-04T15:10:00Z')), '2026-11-05')
      assert.equal(currentTokyoDate(new Date('2026-11-05T14:59:59Z')), '2026-11-05')
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous }
})
