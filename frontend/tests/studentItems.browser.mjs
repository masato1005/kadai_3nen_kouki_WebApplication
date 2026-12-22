import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187'
const evidence = process.env.UI_EVIDENCE_DIR || path.join(process.cwd(), 's01-evidence')
await fs.mkdir(evidence, { recursive: true })
const mousePhoto = await fs.readFile('src/pages/dev/assets/figma-mouse.png')
const placeholderPhoto = await fs.readFile('src/components/items/assets/reference-placeholder.png')
const allItems = Array.from({ length: 22 }, (_, index) => ({ itemId: 1501 + index, itemNo: 101 + index,
  academicYear: 2026, category: index % 2 ? '文房具' : '電子機器', subcategory: 'USBメモリ', colors: index === 0 ? ['黒', '白', '未定義'] : ['黒'],
  thumbnailImageId: 101 + index, thumbnailUrl: `https://images.example.invalid/photo-${101 + index}`, isBookmarked: false }))
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' })
const calls = [], errors = []
let failDelete = false, failOriginalImage = false, detail404 = false, failNextList = false, failPost = false
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
await context.route('**/api/**', route => {
  const url = new URL(route.request().url()), pathname = url.pathname, method = route.request().method()
  if (!pathname.startsWith('/api/')) return route.continue()
  calls.push({ pathname, query: url.search, method, body: route.request().postData() })
  if (pathname === '/api/auth/csrf') return json(route, { token: 'test-only', headerName: 'X-CSRF-TOKEN' })
  if (pathname === '/api/students/me') return json(route, { studentId: 'test0001', name: 'テスト学生' })
  if (pathname === '/api/items/options') return json(route, {
    categories: [{ id: 1, name: '電子機器' }, { id: 2, name: '文房具' }],
    subcategories: [{ id: 2, categoryId: 1, name: 'USBメモリ' }, { id: 4, categoryId: 1, name: 'マウス' }],
    colors: [{ id: 3, name: '黒' }, { id: 5, name: '白' }],
    buildings: [], floors: [],
  })
  if (pathname === '/api/found-items') {
    if (failNextList) { failNextList = false; return json(route, { code: 'INTERNAL_SERVER_ERROR' }, 500) }
    const filtered = url.searchParams.has('itemNo') ? allItems.filter(item => String(item.itemNo) === url.searchParams.get('itemNo'))
      : url.searchParams.has('categoryId') ? allItems.filter(item => item.category === '電子機器') : allItems
    const page = Number(url.searchParams.get('page') || 0)
    return json(route, { items: filtered.slice(page * 20, page * 20 + 20), page, size: 20,
      totalElements: filtered.length, totalPages: Math.ceil(filtered.length / 20) })
  }
  if (/^\/api\/found-items\/\d+$/.test(pathname)) {
    if (detail404) return json(route, {}, 404)
    const item = allItems.find(item => item.itemId === Number(pathname.split('/').at(-1)))
    return item ? json(route, { itemId: item.itemId, itemNo: item.itemNo, academicYear: item.academicYear,
      category: item.category, subcategory: item.subcategory, colors: item.colors, isBookmarked: false,
      imageIds: [101, 102], images: [{ imageId: 101, url: 'https://images.example.invalid/photo-101' },
        { imageId: 102, url: 'https://images.example.invalid/photo-102' }] }) : json(route, {}, 404)
  }
  if (pathname === '/api/bookmarks' && method === 'POST') return failPost ? json(route, {}, 500) : json(route, { itemId: JSON.parse(route.request().postData()).itemId }, 201)
  if (/^\/api\/bookmarks\/\d+$/.test(pathname) && method === 'DELETE') return failDelete ? json(route, { code: 'INTERNAL_SERVER_ERROR' }, 500) : route.fulfill({ status: 204 })
  if (/^\/api\/images\/\d+$/.test(pathname)) return json(route, { imageId: Number(pathname.split('/').at(-1)), url: `https://images.example.invalid/reissued-${pathname.split('/').at(-1)}` })
  if (pathname === '/api/auth/logout') return route.fulfill({ status: 204 })
  return json(route, {}, 404)
})
await context.route('https://images.example.invalid/**', route => {
  if (failOriginalImage && new URL(route.request().url()).pathname === '/photo-101') return route.fulfill({ status: 403 })
  return route.fulfill({ status: 200, contentType: 'image/png', body: /photo-101|reissued-101/.test(route.request().url()) ? mousePhoto : placeholderPhoto })
})
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
try {
  await page.goto(`${origin}/student/items`)
  await page.getByText('全22件中 1〜20件を表示').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 20)
  assert.equal(await page.locator('.lf-item-card').first().locator('.lf-color-swatch').count(), 3)
  assert.match(await page.locator('[data-color-name="未定義"]').first().evaluate(el => getComputedStyle(el).backgroundImage), /gradient/)
  assert.equal(await page.locator('.lf-item-card').first().getByText('2026年度').count(), 0)
  assert.equal(calls.filter(call => call.pathname === '/api/items/options').length, 1)
  assert.equal(calls.filter(call => call.pathname === '/api/found-items').length, 1)

  for (const width of [1920,1280,768,390]) {
    await page.setViewportSize({width,height:844})
    const toggle=page.locator('.lf-search-filter__toggle')
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    if(width===390) {
      assert.equal(await toggle.innerText(),'絞り込み設定')
      const style=await toggle.evaluate(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width,parent:el.parentElement.clientWidth,padding:getComputedStyle(el.parentElement).padding,border:getComputedStyle(el.parentElement).borderRadius}))
      assert.equal(style.height,48);assert.equal(style.border,'12px')
      await page.screenshot({path:path.join(evidence,'collapsed-390.png')})
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  }
  await page.setViewportSize({width:1920,height:1080})
  const boxes = await page.evaluate(() => Object.fromEntries(['.lf-header', '.lf-header__brand', '.s01-page__search > .lf-page-title', '.lf-search-filter', '.lf-item-card'].map(selector => {
    const box = document.querySelector(selector).getBoundingClientRect()
    return [selector, { x: box.x, y: box.y, width: box.width, height: box.height }]
  })))
  assert.equal(boxes['.lf-header'].height, 103)
  assert.equal(boxes['.lf-header__brand'].width, 250)
  assert.equal(boxes['.lf-search-filter'].x, 80)
  assert.equal(boxes['.lf-search-filter'].width, 1760)
  assert.equal(boxes['.lf-item-card'].width, 380)
  assert.equal(boxes['.lf-item-card'].height, 375)
  await page.screenshot({ path: path.join(evidence, 's01-1920.png'), fullPage: true })
  await page.screenshot({ path: path.join(evidence, 's01-1920-viewport.png') })

  await page.getByRole('button', { name: '次のページ' }).click()
  await page.getByText('全22件中 21〜22件を表示').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 2)
  await page.getByRole('button', { name: '最初のページ' }).click()
  await page.getByText('全22件中 1〜20件を表示').waitFor()

  await page.getByRole('button', { name: '電子機器', exact: true }).click()
  await page.locator('.lf-multi__trigger').first().click()
  await page.getByRole('checkbox', { name: 'USBメモリ' }).check()
  await page.getByRole('checkbox', { name: 'マウス' }).check()
  await page.locator('.lf-multi__trigger').first().click()
  await page.locator('.lf-multi__trigger').nth(1).click()
  await page.getByRole('checkbox', { name: '黒' }).check()
  await page.getByRole('checkbox', { name: '白' }).check()
  await page.locator('.lf-multi__trigger').nth(1).click()
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全11件中 1〜11件を表示').waitFor()
  const classification = calls.filter(call => call.pathname === '/api/found-items').at(-1)
  assert.match(classification.query, /categoryId=1/)
  assert.deepEqual(new URLSearchParams(classification.query).getAll('subcategoryIds'), ['2', '4'])
  assert.deepEqual(new URLSearchParams(classification.query).getAll('colorIds'), ['3', '5'])
  await page.getByPlaceholder('拾得物ナンバーを入力').fill('101')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全1件中 1〜1件を表示').waitFor()
  const noSearch = calls.filter(call => call.pathname === '/api/found-items').at(-1)
  assert.match(noSearch.query, /itemNo=101/)
  assert.doesNotMatch(noSearch.query, /categoryId|colorIds|subcategoryIds/)

  await page.getByRole('button', { name: /No.101.*詳細を表示/ }).click()
  await page.getByRole('dialog', { name: '落とし物の詳細' }).waitFor()
  assert.equal(await page.getByRole('dialog', { name: '落とし物の詳細' }).getByText('2026年度').count(), 1)
  await page.screenshot({ path: path.join(evidence, 's01-detail-1920.png') })
  await page.getByRole('button', { name: '次の画像' }).click()
  await page.getByText('2 / 2').waitFor()
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークに登録', exact: true }).click()
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークから削除', exact: true }).waitFor()
  assert.equal(calls.filter(call => call.pathname === '/api/bookmarks' && call.method === 'POST').length, 1)
  await page.getByRole('button', { name: 'QRコードを表示' }).click()
  await page.getByRole('dialog', { name: '本人確認用QRコード' }).getByRole('img', { name: '本人確認用QRコード' }).waitFor()
  await page.screenshot({ path: path.join(evidence, 's01-qr-1920.png') })
  await page.getByRole('dialog', { name: '本人確認用QRコード' }).getByRole('button', { name: '閉じる', exact: true }).click()
  failDelete = true
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークから削除', exact: true }).click()
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('alert').waitFor()
  assert.equal(await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークから削除', exact: true }).count(), 1)
  failDelete = false
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークから削除', exact: true }).click()
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークに登録', exact: true }).waitFor()
  failPost = true
  await page.getByRole('button', { name: '元に戻す', exact: true }).click()
  await page.getByText('元に戻せませんでした。もう一度お試しください。').waitFor()
  assert.equal(await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークに登録', exact: true }).count(), 1)
  failPost = false
  const beforeUndo = calls.filter(call => call.pathname === '/api/bookmarks' && call.method === 'POST').length
  await page.getByRole('button', { name: '元に戻す', exact: true }).evaluate(button => { button.click(); button.click() })
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ブックマークから削除', exact: true }).waitFor()
  assert.equal(calls.filter(call => call.pathname === '/api/bookmarks' && call.method === 'POST').length, beforeUndo + 1)
  await page.getByRole('dialog', { name: '落とし物の詳細' }).getByRole('button', { name: 'ダイアログを閉じる' }).click()
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全22件中 1〜20件を表示').waitFor()

  await page.getByPlaceholder('拾得物ナンバーを入力').fill('9999')
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByText('全0件').waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 0)
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全22件中 1〜20件を表示').waitFor()
  failNextList = true
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await page.getByRole('alert').first().waitFor()
  assert.equal(await page.locator('.lf-item-card').count(), 0)
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全22件中 1〜20件を表示').waitFor()
  failOriginalImage = true
  await page.reload()
  await page.getByText('全22件中 1〜20件を表示').waitFor()
  await page.waitForFunction(() => document.querySelector('.lf-item-card .lf-item-image img')?.getAttribute('src')?.includes('reissued-101'))
  assert.equal(calls.filter(call => call.pathname === '/api/images/101').length, 1)
  detail404 = true
  await page.getByRole('button', { name: /No.101.*詳細を表示/ }).click()
  await page.getByText('この拾得物は現在閲覧できません。一覧を更新します。').waitFor()
  assert.equal(await page.getByRole('dialog', { name: '落とし物の詳細' }).count(), 0)
  detail404 = false
  await page.getByRole('button', { name: '条件をクリア' }).click()
  await page.getByText('全22件中 1〜20件を表示').waitFor()
  assert.equal(await page.getByText('この拾得物は現在閲覧できません。一覧を更新します。').count(), 0)

  for (const [width, height] of [[1280, 800], [1024, 768], [390, 844], [375, 812]]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: path.join(evidence, `s01-${width}.png`), fullPage: true })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px horizontal overflow`)
    if (width === 1024) assert.equal(await page.locator('.s01-page__grid > .lf-item-grid').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length), 4)
    if (width === 390) {
      // Resizing preserves the user's open state; collapsing remains an explicit action.
      await page.getByRole('button', { name: '検索条件を折り畳む' }).click()
      assert.equal(await page.getByRole('button', { name: '検索条件を展開' }).getAttribute('aria-expanded'), 'false')
      await page.getByRole('button', { name: '検索条件を展開' }).click()
      await page.getByRole('button', { name: '検索条件を折り畳む' }).click()
    }
  }
  await page.getByRole('button', { name: 'メニューを開く' }).click()
  await page.getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.getByRole('dialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.waitForURL('**/login')
  assert.equal(calls.filter(call => call.pathname === '/api/auth/logout' && call.method === 'POST').length, 1)
  assert.deepEqual(errors, [])
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const guestCalls = []
  await guest.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname
    if (!pathname.startsWith('/api/')) return route.continue()
    guestCalls.push(pathname)
    if (pathname === '/api/auth/csrf') return json(route, { token: 'test-only', headerName: 'X-CSRF-TOKEN' })
    return json(route, {}, 401)
  })
  const guestPage = await guest.newPage()
  await guestPage.goto(`${origin}/student/items`)
  await guestPage.waitForURL('**/login')
  for (const route of ['lost-items', 'bookmarks', 'guide']) {
    await guestPage.goto(`${origin}/student/${route}`)
    await guestPage.waitForURL('**/login')
    assert.equal(await guestPage.getByText(/現在準備中です/).count(), 0)
  }
  assert.equal(await guestPage.locator('.s01-page').count(), 0)
  assert.equal(guestCalls.includes('/api/found-items'), false)
  await guest.close()
  console.log(JSON.stringify({ result: 'PASS', screenshots: evidence, calls: calls.map(({ pathname, query, method }) => ({ pathname, query, method })) }, null, 2))
} finally { await browser.close() }
