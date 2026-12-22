import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = process.env.UI_PREVIEW_URL || 'http://localhost:5173'
const evidence = process.env.UI_EVIDENCE_DIR || path.join(process.cwd(), 's01-evidence')
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' })
const page = await context.newPage()
const apiResponses = [], pageErrors = []
page.on('response', response => {
  if (new URL(response.url()).pathname.startsWith('/api/')) apiResponses.push(response)
})
page.on('pageerror', error => pageErrors.push(error.message))
try {
  const mockCheck = await context.request.get(`${origin}/api/students/me`)
  assert.equal(mockCheck.headers()['x-s01-mock'], 'development-only')
  await context.request.delete(`${origin}/api/bookmarks/1501`, { headers: { 'X-CSRF-TOKEN': 's01-local-mock' } })
  for (const query of ['page=0', 'categoryId=1&page=0', ...[9001,9002,9003,9004].map(no => `itemNo=${no}&page=0`)]) {
    const response = await context.request.get(`${origin}/api/found-items?${query}`)
    const body = await response.json()
    assert.equal(response.status(), 200)
    assert(!JSON.stringify(body).includes('非公開分類fixture'))
    assert(!JSON.stringify(body).includes('private-fixture'))
    assert(body.items.every(item => item.itemId < 9000 && !('isPublic' in item) && !('status' in item)))
    if (query.startsWith('itemNo=900')) assert.equal(body.totalElements, 0)
  }
  for (const id of [9001,9002,9003,9004]) assert.equal((await context.request.get(`${origin}/api/found-items/${id}`)).status(), 404)
  await page.goto(`${origin}/student/items`)
  await page.getByText('全47件中 1〜20件を表示').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 20)
  const swatches = await page.locator('.lf-color-swatch').evaluateAll(elements => elements.slice(0,3).map(el => getComputedStyle(el).backgroundColor))
  assert.deepEqual(swatches, ['rgb(0, 0, 0)', 'rgb(255, 255, 255)', 'rgb(21, 101, 192)'])
  await page.getByText(/開発用モックAPI/).waitFor()
  await page.evaluate(() => scrollTo(0, 600))
  assert.equal(await page.locator('.lf-header-shell').evaluate(element => element.getBoundingClientRect().top), 0)
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path: path.join(evidence, 's01-mock-pc.png') })

  await page.getByRole('button', { name: '次のページ' }).click()
  assert.equal(await page.locator('.s01-page__grid').getAttribute('aria-busy'), 'true')
  await page.getByText('全47件中 21〜40件を表示').waitFor()
  await page.getByRole('button', { name: '最後のページ' }).click()
  await page.getByText('全47件中 41〜47件を表示').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 7)
  await page.getByRole('button', { name: '最初のページ' }).click()
  await page.getByText('全47件中 1〜20件を表示').waitFor()

  await page.getByRole('button', { name: '電子機器', exact: true }).click()
  await page.locator('.lf-multi__trigger').first().click()
  await page.getByRole('checkbox', { name: 'マウス' }).check()
  await page.locator('.lf-multi__trigger').first().click()
  await page.locator('.lf-multi__trigger').nth(1).click()
  await page.getByRole('checkbox', { name: '黒' }).check()
  await page.locator('.lf-multi__trigger').nth(1).click()
  const classificationResponse = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname === '/api/found-items' && url.searchParams.get('categoryId') === '1'
  })
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await classificationResponse
  const classification = apiResponses.map(response => new URL(response.url()))
    .filter(url => url.pathname === '/api/found-items').at(-1)
  assert.equal(classification.searchParams.get('categoryId'), '1')
  assert.deepEqual(classification.searchParams.getAll('subcategoryIds'), ['10'])
  assert.deepEqual(classification.searchParams.getAll('colorIds'), ['1'])

  await page.getByPlaceholder('拾得物ナンバーを入力').fill('101')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全2件中 1〜2件を表示').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 2)
  const acrossYears = await (await context.request.get(`${origin}/api/found-items?itemNo=101&page=0`)).json()
  assert.deepEqual(acrossYears.items.map(item => item.academicYear), [2026, 2025])
  await page.getByRole('button', { name: /No.101.*詳細を表示/ }).first().click()
  const detail = page.getByRole('dialog', { name: '落とし物の詳細' })
  await detail.waitFor()
  await detail.getByText('2026年度').waitFor()
  await detail.getByRole('button', { name: '次の画像' }).click()
  await page.getByText('2 / 2').waitFor()
  await detail.getByRole('button', { name: 'ブックマークに登録' }).click()
  await detail.getByRole('button', { name: 'ブックマークから削除' }).waitFor()
  await page.getByText('ブックマークに登録しました', { exact: true }).waitFor()
  await detail.getByRole('button', { name: '前の画像' }).click()
  assert.equal(await page.locator('.s01-bookmark-notice').evaluate(element => element.matches(':popover-open')), true)
  for (const [width, height] of [[1920,1080],[1280,800],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height })
    const layout = await detail.evaluate(element => {
      const image = element.querySelector('.lf-item-image').getBoundingClientRect()
      const counter = element.querySelector('.lf-image-viewer__navigation > span').getBoundingClientRect()
      const guidance = element.querySelector('.lf-item-detail__guidance').getBoundingClientRect()
      const actions = element.querySelector('.lf-item-detail__actions').getBoundingClientRect()
      const title = getComputedStyle(element.querySelector('.lf-toast__title'))
      const message = getComputedStyle(element.querySelector('.lf-toast__message'))
      const category = getComputedStyle(element.querySelector('.lf-item-detail__classification'))
      const body = getComputedStyle(element.querySelector('.lf-item-detail__guidance p'))
      const year = getComputedStyle(element.querySelector('.lf-item-detail__identity > span'))
      return { contained: counter.bottom <= image.bottom && counter.top >= image.top,
        matchingFonts: title.fontSize === category.fontSize && title.fontWeight === category.fontWeight && message.fontSize === body.fontSize && message.lineHeight === body.lineHeight,
        yearBorder: year.borderTopWidth,
        fit: getComputedStyle(element.querySelector('.lf-item-image img')).objectFit,
        guidanceAfter: guidance.top >= actions.bottom }
    })
    assert(layout.contained)
    assert(layout.matchingFonts)
    assert.equal(layout.yearBorder, '1px')
    assert.equal(layout.fit, 'contain')
    if (width === 390) assert(layout.guidanceAfter)
    await page.screenshot({ path: path.join(evidence, `s01-ux-detail-${width}.png`) })
  }
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.locator('.s01-bookmark-notice').waitFor({ state: 'hidden', timeout: 7000 })
  await detail.getByRole('button', { name: 'QRコードを表示' }).click()
  const qr = page.getByRole('dialog', { name: '本人確認用QRコード' })
  await qr.getByRole('img', { name: '本人確認用QRコード' }).waitFor()
  for (const [width,height] of [[1920,1080],[1280,720],[1024,768],[390,844],[375,667],[844,390]]) {
    await page.setViewportSize({width,height})
    const geometry = await qr.evaluate(el => {
      const box = el.getBoundingClientRect(), image = el.querySelector('img[alt="本人確認用QRコード"]').getBoundingClientRect()
      const close = [...el.querySelectorAll('button')].find(button => button.textContent === '閉じる').getBoundingClientRect()
      return { fits: box.top >= 0 && box.bottom <= innerHeight, square: Math.abs(image.width-image.height)<1,
        close: close.top >= 0 && close.bottom <= innerHeight, image: image.width }
    })
    assert(geometry.fits && geometry.square && geometry.close && geometry.image >= 100, JSON.stringify(geometry))
    await page.screenshot({path:path.join(evidence, `s01-qr-fit-${width}x${height}.png`)})
  }
  await page.setViewportSize({width:1920,height:1080})
  await qr.getByRole('button', { name: '閉じる' }).click()
  await detail.getByRole('button', { name: 'ブックマークから削除' }).click()
  await detail.getByRole('button', { name: 'ブックマークに登録' }).waitFor()
  assert.equal(await page.getByText('ブックマークから削除しました。', { exact: true }).count(), 0)
  for (const width of [1920,390]) {
    await page.setViewportSize({width,height:width === 390 ? 844 : 1080})
    const toast = page.locator('.s01-bookmark-notice--removed')
    assert(await toast.evaluate(el => el.getBoundingClientRect().height < 120))
    await page.screenshot({path:path.join(evidence, `s01-undo-compact-${width}.png`)})
  }
  await page.setViewportSize({width:1920,height:1080})
  await page.getByRole('button', {name:'元に戻す',exact:true}).click()
  await detail.getByRole('button', {name:'ブックマークから削除',exact:true}).waitFor()
  await page.screenshot({path:path.join(evidence,'s01-undo-restored.png')})
  await detail.getByRole('button', { name: 'ダイアログを閉じる' }).click()
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全47件中 1〜20件を表示').waitFor()

  await page.getByPlaceholder('拾得物ナンバーを入力').fill('130')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全1件中 1〜1件を表示').waitFor()
  await page.getByText('写真を読み込めませんでした').waitFor()
  await page.getByRole('button', { name: /No.130.*詳細を表示/ }).click()
  await detail.getByText('写真を読み込めませんでした').waitFor()
  assert.equal(apiResponses.filter(response => new URL(response.url()).pathname === '/api/images/130').length, 1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: path.join(evidence, 's01-image-error-390.png') })
  await detail.getByRole('button', { name: 'ダイアログを閉じる' }).click()
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全47件中 1〜20件を表示').waitFor()
  await page.getByRole('button', { name: /No.102.*詳細を表示/ }).click()
  await detail.waitFor()
  assert.equal(await detail.getByRole('button', { name: '次の画像' }).count(), 0)
  await detail.getByRole('button', { name: 'ダイアログを閉じる' }).click()
  await page.getByPlaceholder('拾得物ナンバーを入力').fill('9999')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全0件').waitFor()
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全47件中 1〜20件を表示').waitFor()
  await page.getByPlaceholder('拾得物ナンバーを入力').fill('9998')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByRole('alert').first().waitFor()
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全47件中 1〜20件を表示').waitFor()

  for (const [width, height, label] of [[1024, 768, 'ipad'], [390, 844, 'phone']]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => scrollTo(0, 600))
    assert.equal(await page.locator('.lf-header-shell').evaluate(element => element.getBoundingClientRect().top), 0)
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: path.join(evidence, `s01-mock-${label}.png`) })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} overflow`)
  }
  assert.deepEqual(pageErrors, [])
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [label, screen] of [['遺失物検索','S-02'], ['ブックマーク閲覧','S-06'], ['落とし物の受け取り方','S-07']]) {
      if (width === 390) await page.getByRole('button', { name: 'メニューを開く' }).click()
      await page.getByRole('link', { name: label, exact: true }).click()
      await page.getByText(`${screen}：現在準備中です`).waitFor()
      await page.getByRole('link', { name: '拾得物検索へ戻る' }).click()
      await page.getByText('全47件中 1〜20件を表示').waitFor()
    }
  }
  assert(apiResponses.length > 0)
  for (const response of apiResponses) {
    assert.equal(new URL(response.url()).origin, origin)
    assert.equal(response.headers()['x-s01-mock'], 'development-only')
  }
  console.log(`PASS: S-01 mock preview, ${apiResponses.length} isolated API responses, screenshots: ${evidence}`)
} finally { await browser.close() }
