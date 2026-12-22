import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const evidence = process.env.UI_EVIDENCE_DIR
const origin = process.env.UI_PREVIEW_URL ?? 'http://localhost:5182'
const list = '/student/lost-items'
const run = Date.now().toString(36)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByLabel(name, { exact: true })
const confirm = page => page.getByRole('dialog', { name: '遺失物情報を更新しますか？' })
const discard = page => page.getByRole('dialog', { name: '変更を取り消しますか？' })
const memo = page => field(page, '特徴')
const place = page => field(page, '具体的な場所')
const shown = locator => locator.waitFor({ state: 'visible' })
const openConfirmation = async page => {
  await button(page, '情報を更新').click()
  await shown(confirm(page))
}
let failures = 0
let passes = 0

async function choose(page, label, name) {
  await field(page, label).click()
  await button(page.getByRole('group', { name: label + 'の候補', exact: true }), name).click()
  await page.keyboard.press('Escape')
}

async function open(page, path) {
  await page.goto(origin + path)
  await shown(page.locator('.s03-heading, .s02-content, #student-id').first())
  if (new URL(page.url()).pathname !== '/login') return
  await page.locator('#student-id').fill('demo01')
  await page.locator('#student-password').fill('demo')
  await button(page, '学生としてログイン').click()
  await page.waitForURL(url => url.pathname !== '/login')
  await page.goto(origin + path)
}

function url(scenario, path = '/1/edit') { return list + path + '?scenario=' + scenario + ':' + run }

async function check(name, test, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  const puts = []
  page.on('request', request => {
    if (request.method() === 'PUT') {
      puts.push({ path: new URL(request.url()).pathname, body: request.postDataJSON(), csrf: request.headers()['x-csrf-token'] })
    }
  })
  try {
    await test(page, puts)
    console.log('PASS', name)
    passes++
  } catch (error) {
    console.error('FAIL', name, error)
    failures++
  } finally {
    await context.close()
  }
}

const updateTitle = '遺失物を更新しました。'
const savedNoticeMessage = '近いカテゴリの落し物が届いたときにメールで通知します。'

async function expectUpdated(page) {
  await page.waitForURL(url => url.pathname === list)
  const toast = page.locator('.s02-notice .lf-toast')
  await shown(toast.getByText(updateTitle, { exact: true }))
  assert.equal(await toast.count(), 1)
  assert.equal(await page.getByText(updateTitle, { exact: true }).count(), 1)
  await shown(toast.locator('.lf-toast__message').getByText(savedNoticeMessage, { exact: true }))
  return toast
}

function toastAppearance(toast) {
  return toast.evaluate(element => {
    const rect = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    const title = element.querySelector('.lf-toast__title')
    const titleStyle = getComputedStyle(title)
    const message = element.querySelector('.lf-toast__message')
    const messageStyle = getComputedStyle(message)
    const range = document.createRange()
    range.selectNodeContents(message)
    const text = range.getBoundingClientRect()
    const messageBox = message.getBoundingClientRect()
    const close = element.querySelector('.lf-toast__close').getBoundingClientRect()
    return {
      width: rect.width, height: rect.height, right: innerWidth - rect.right, bottom: innerHeight - rect.bottom,
      background: style.backgroundColor, color: style.color, borderRadius: style.borderRadius, padding: style.padding,
      fontSize: titleStyle.fontSize, lineHeight: titleStyle.lineHeight,
      messageFontSize: messageStyle.fontSize, messageLineHeight: messageStyle.lineHeight,
      messageGap: messageBox.top - title.getBoundingClientRect().bottom,
      messageFits: text.width > 0 && text.left >= messageBox.left && text.right <= messageBox.right &&
        text.top >= messageBox.top && text.bottom <= messageBox.bottom && text.right <= innerWidth && text.bottom <= innerHeight,
      closeWidth: close.width, closeHeight: close.height,
      closeTop: close.top - rect.top, closeRight: rect.right - close.right,
    }
  })
}

try {
  await check('S-02 → S-04: initial values, confirm cancellation, full PUT, success toast', async (page, puts) => {
    await open(page, url('edit-flow', ''))
    await page.getByRole('link', { name: '編集する', exact: true }).click()
    await page.waitForURL('**/1/edit?*')
    await shown(memo(page))
    for (const [label, expected] of Object.entries({
      カテゴリ: '電子機器', サブカテゴリ: 'マウス', 色: '黒、白、青、赤', 号館: '2号館', 階: '3階',
    })) {
      assert.equal(await field(page, label).innerText(), expected)
    }
    assert.equal(await field(page, '紛失日').inputValue(), '2026-11-18')
    assert.equal(await place(page).inputValue(), '2801教室')
    assert.equal(await memo(page).inputValue(), '確認用メモ 1')
    await memo(page).fill('更新確認用メモ')
    await openConfirmation(page)
    await shown(confirm(page).getByText('更新確認用メモ', { exact: true }))
    await button(confirm(page), 'キャンセル').click()
    assert.equal(await memo(page).inputValue(), '更新確認用メモ')
    assert.equal(await page.getByText(updateTitle, { exact: true }).count(), 0)
    assert.equal(puts.length, 0)
    await openConfirmation(page)
    await button(confirm(page), '更新する').click()
    await expectUpdated(page)
    await shown(page.getByText('更新確認用メモ', { exact: true }))
    assert.deepEqual(puts, [{ path: '/api/loss-reports/1', csrf: 's01-local-mock',
      body: { categoryId: 1, subcategoryId: 10, colorIds: [1, 2, 3, 4], lostDay: '2026-11-18',
        buildingId: 1, floorId: 1, lostPlace: '2801教室', memo: '更新確認用メモ' } }])
    await page.reload()
    await shown(page.getByText('更新確認用メモ', { exact: true }))
    assert.equal(await page.getByText(updateTitle, { exact: true }).count(), 0)
  })

  await check('Category and location dependencies, required category, 50/51, optional fields cleared', async (page, puts) => {
    await open(page, url('edit-fields'))
    await choose(page, 'カテゴリ', '文房具')
    assert.equal(await field(page, 'サブカテゴリ').innerText(), '未選択')
    await choose(page, '号館', '3号館')
    assert.equal(await field(page, '階').innerText(), '階')
    await choose(page, 'カテゴリ', '未選択')
    await button(page, '情報を更新').click()
    await shown(page.getByText('カテゴリを選択してください。', { exact: true }))
    assert.equal(await confirm(page).count(), 0)
    await choose(page, 'カテゴリ', '文房具')
    await place(page).fill('あ'.repeat(51))
    await button(page, '情報を更新').click()
    await shown(page.getByText('具体的な場所は50文字以内で入力してください。', { exact: true }))
    assert.equal(puts.length, 0)
    assert.equal(await confirm(page).count(), 0)
    await place(page).fill('あ'.repeat(50))
    await openConfirmation(page)
    await button(confirm(page), 'キャンセル').click()
    await choose(page, '号館', '未選択')
    await field(page, '紛失日').fill('')
    await place(page).fill('')
    await memo(page).fill('')
    await field(page, '色').click()
    for (const color of ['黒', '白', '青', '赤']) await page.getByRole('checkbox', { name: color, exact: true }).uncheck()
    await page.keyboard.press('Escape')
    await openConfirmation(page)
    await button(confirm(page), '更新する').click()
    await expectUpdated(page)
    assert.deepEqual(puts[0].body, { categoryId: 2, subcategoryId: null, colorIds: [], lostDay: null, buildingId: null, floorId: null, lostPlace: null, memo: null })
  })

  await check('Dirty back and cancel, keep or discard, and restored values are clean', async (page, puts) => {
    const path = url('edit-discard')
    await open(page, path)
    await shown(memo(page))
    const initial = await memo(page).inputValue()
    await memo(page).fill('未保存')
    await button(page, '戻る').click()
    await shown(discard(page))
    await button(discard(page), '取り消さない').click()
    assert.equal(await memo(page).inputValue(), '未保存')
    await button(page, 'キャンセル').click()
    await button(discard(page), '取り消す').click()
    await page.waitForURL(url => url.pathname === list)
    await shown(page.getByText(initial, { exact: true }))
    await open(page, path)
    await memo(page).fill('一時変更')
    await memo(page).fill(initial)
    await button(page, '戻る').click()
    await page.waitForURL(url => url.pathname === list)
    assert.equal(await discard(page).count(), 0)
    assert.equal(puts.length, 0)
  })

  await check('500 closes confirmation, keeps draft, one PUT for repeated clicks, then retry succeeds', async (page, puts) => {
    await open(page, url('edit-error'))
    await memo(page).fill('再試行確認メモ')
    await openConfirmation(page)
    await button(confirm(page), '更新する').evaluate(element => { element.click(); element.click() })
    await shown(confirm(page).getByText('遺失物を更新しています。しばらくお待ちください。', { exact: true }))
    await shown(page.getByRole('alert').filter({ hasText: '遺失物を更新できませんでした。' }))
    assert.equal(await confirm(page).count(), 0)
    assert.equal(await memo(page).inputValue(), '再試行確認メモ')
    assert.equal(await page.getByText(updateTitle, { exact: true }).count(), 0)
    assert.equal(puts.length, 1)
    await openConfirmation(page)
    await button(confirm(page), '更新する').click()
    await expectUpdated(page)
    await shown(page.getByText('再試行確認メモ', { exact: true }))
    assert.equal(puts.length, 2)
  })

  await check('Loading, API-15 / API-05 errors, retry, closed and missing records', async page => {
    await open(page, url('slow'))
    await shown(page.getByText('遺失物の情報と選択肢を読み込んでいます', { exact: true }))
    await shown(memo(page))
    await open(page, url('detail-error'))
    await shown(page.getByRole('alert').filter({ hasText: '遺失物の情報または選択肢を取得できませんでした。' }))
    await open(page, url('edit-options-error'))
    await shown(page.getByRole('alert').filter({ hasText: '遺失物の情報または選択肢を取得できませんでした。' }))
    await button(page, '再取得').click()
    await shown(memo(page))
    await open(page, url('reopen-not-found'))
    await shown(page.getByText('捜索を終了した遺失物は編集できません。', { exact: true }))
    assert.equal(await button(page, '情報を更新').count(), 0)
    await open(page, url('edit-missing', '/9999/edit'))
    await shown(page.getByText('対象の遺失物が見つかりません。', { exact: true }))
  })

  await check('Student navigation and logout', async page => {
    const path = url('edit-navigation')
    for (const [label, destination] of [
      ['落とし物検索', '/student/items'], ['ブックマーク閲覧', '/student/bookmarks'], ['落とし物の受け取り方', '/student/guide'],
    ]) {
      await open(page, path)
      await page.getByRole('link', { name: label, exact: true }).first().click()
      await page.waitForURL(url => url.pathname === destination)
    }
    await open(page, path)
    await button(page, 'ログアウト').click()
    await button(page.getByRole('dialog', { name: 'ログアウトしますか？' }), 'ログアウト').click()
    await page.waitForURL(url => url.pathname === '/login')
    await shown(page.locator('#student-id'))
  })

  for (const width of [1440, 390]) {
    await check(width + 'px: registration and update share the same toast appearance', async page => {
      await open(page, url('edit-toast-' + width, ''))
      await page.getByRole('link', { name: /遺失物を登録する/ }).click()
      await choose(page, 'カテゴリ', '傘')
      await button(page, '登録する').click()
      await button(page.getByRole('dialog', { name: '遺失物を登録しますか？' }), '登録確定').click()
      await page.waitForURL(url => url.pathname === list)
      const registered = page.locator('.s02-notice .lf-toast')
      await shown(registered.getByText('遺失物を登録しました', { exact: true }))
      await shown(registered.locator('.lf-toast__message').getByText(savedNoticeMessage, { exact: true }))
      const baseline = await toastAppearance(registered)
      assert(baseline.messageFits && baseline.messageGap > 0)
      await registered.getByRole('button', { name: '遺失物を登録しましたの通知を閉じる' }).click()
      assert.equal(await registered.count(), 0)

      const card = page.locator('.s02-report').filter({ hasText: '電子機器 / マウス' }).first()
      await card.click()
      await page.getByRole('link', { name: '編集する', exact: true }).click()
      await page.waitForURL(url => url.pathname === list + '/1/edit')
      await memo(page).fill('通知確認用メモ')
      await openConfirmation(page)
      await button(confirm(page), '更新する').click()
      const updated = await expectUpdated(page)
      assert.deepEqual(await toastAppearance(updated), baseline)
      console.log('Toast metrics', width, baseline)
      if (width <= 600) await button(page, '自分用メモを開く').click()
      await shown(page.getByText('通知確認用メモ', { exact: true }))
      if (width > 600) assert.equal(await card.getAttribute('aria-pressed'), 'true')
      await updated.getByRole('button', { name: updateTitle + 'の通知を閉じる' }).click()
      assert.equal(await updated.count(), 0)
    }, width)
  }

  for (const width of [1440, 1024, 768, 390, 360]) {
    await check(width + 'px: update action layout, focus order, cancel and submit', async (page, puts) => {
      await open(page, url('edit-size-' + width))
      await memo(page).fill('レイアウト確認')
      await openConfirmation(page)
      for (const [dialog, cancel, next] of [[confirm(page), 'キャンセル', '更新する'], [discard(page), '取り消さない', '取り消す']]) {
        const left = await button(dialog, cancel).boundingBox()
        const right = await button(dialog, next).boundingBox()
        assert(left && right && left.x >= 0 && right.x + right.width <= width)
        if (width <= 600 && cancel === 'キャンセル') {
          assert.equal(left.x, right.x)
          assert.equal(left.width, width - 64)
          assert.equal(left.width, right.width)
          assert.equal(left.height, 60)
          assert.equal(right.height, 60)
          assert.equal(left.y - right.y - right.height, 12)
          await button(dialog, next).focus()
          await page.keyboard.press('Tab')
          assert(await button(dialog, cancel).evaluate(el => document.activeElement === el))
          await page.keyboard.press('Shift+Tab')
          assert(await button(dialog, next).evaluate(el => document.activeElement === el))
        } else {
          assert(left.y === right.y && left.x + left.width < right.x)
        }
        if (evidence && cancel === 'キャンセル') await page.screenshot({ path: evidence + '/s04-update-confirm-' + width + '.png' })
        assert(left.height >= 44 && right.height >= 44)
        for (const action of [cancel, next]) {
          assert.equal(await button(dialog, action).locator('.app-button__label').evaluate(label => {
            const range = document.createRange()
            range.selectNodeContents(label)
            return range.getClientRects().length
          }), 1)
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
        await button(dialog, cancel).click()
        if (cancel === 'キャンセル') {
          await dialog.waitFor({ state: 'hidden' })
          assert.equal(puts.length, 0)
          assert.equal(await memo(page).inputValue(), 'レイアウト確認')
          await button(page, '戻る').click()
        }
      }
      await openConfirmation(page)
      await button(confirm(page), '更新する').click()
      await expectUpdated(page)
      assert.equal(puts.length, 1)
      assert.equal(puts[0].path, '/api/loss-reports/1')
    }, width)
  }
} finally {
  await browser.close()
}
console.log('S-04', { passes, failures })
if (failures) process.exitCode = 1
