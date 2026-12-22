import assert from 'node:assert/strict'
import { registrationOptions } from '../src/pages/dev/foundItemFixtures.ts'
export async function chooseBuilding(page, value, touch = false) {
  const trigger = page.getByLabel('拾得場所（号館）', { exact: true })
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger[touch ? 'tap' : 'click']()
  const label = registrationOptions.buildings.find(row => String(row.id) === String(value)).name
  await page.getByRole('group', { name: '号館の候補', exact: true }).getByRole('button', { name: label, exact: true })[touch ? 'tap' : 'click']()
  await page.keyboard.press('Escape')
}
export async function chooseFloor(page, value, touch = false) {
  await page.getByLabel('階', { exact: true })[touch ? 'tap' : 'click']()
  const label = value === '' ? '未選択' : registrationOptions.floors.find(row => String(row.id) === String(value)).name
  await page.getByRole('group', { name: '階の候補', exact: true }).getByRole('button', { name: label, exact: true })[touch ? 'tap' : 'click']()
}
export async function locationValue(page, name) {
  const input = page.locator(`.a01-building input[name="${name}"]`)
  return await input.count() ? input.inputValue() : ''
}
export async function chooseTime(page, value) {
  const trigger = page.getByRole('button', { name: '拾得時間', exact: true })
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click()
  const wheel = page.getByRole('listbox', { name: '時間帯', exact: true })
  await wheel.focus()
  const index = value === '' ? 0 : Number(value) + 1
  if (index <= 12) {
    await wheel.press('Home')
    for (let i = 0; i < index; i++) await wheel.press('ArrowDown')
  } else {
    await wheel.press('End')
    for (let i = 24; i > index; i--) await wheel.press('ArrowUp')
  }
  await wheel.press('Enter')
  assert.equal(await readTimeSelection(page), value)
}
export async function readTimeSelection(page) {
  const label = await page.getByRole('button', { name: '拾得時間', exact: true }).textContent()
  return label.trim() === '未選択' ? '' : label.match(/^(\d+)時〜/)[1]
}

export async function confirmClear(page, touch = false) {
  await page.getByRole('form', { name: '拾得物新規登録', exact: true }).getByRole('button', { name: '条件をクリア', exact: true })[touch ? 'tap' : 'click']()
  const dialog = page.getByRole('dialog', { name: '入力内容をクリアしますか？', exact: true })
  await dialog.getByRole('button', { name: '条件をクリア', exact: true })[touch ? 'tap' : 'click']()
  await dialog.waitFor({ state: 'hidden' })
}

/** A-01 uses the browser's file chooser directly, with no capture-only hint. */
export async function openImagePicker(page, { name = '画像を追加する', touch = false } = {}) {
  const event = page.waitForEvent('filechooser')
  await page.getByRole('button', { name, exact: true })[touch ? 'tap' : 'click']()
  const picker = await event
  assert.equal(await picker.element().getAttribute('capture'), null)
  assert.equal(await picker.element().getAttribute('accept'), 'image/*,.jpg,.jpeg,.png,.heic,.heif')
  assert.equal(await page.locator('.lf-image-source-popover, dialog:has-text("写真の追加方法")').count(), 0)
  return picker
}
