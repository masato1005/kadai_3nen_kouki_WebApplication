import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = process.env.UI_PREVIEW_URL || 'http://localhost:5186'
const evidence = process.env.UI_EVIDENCE_DIR
if (!evidence) throw Error('Set UI_EVIDENCE_DIR')
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
await context.addInitScript(() => localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.now(), locked: false, pendingLogout: false })))
context.setDefaultTimeout(15000); context.setDefaultNavigationTimeout(15000)
const calls = [], errors = [], checks = []
const page = await context.newPage()
page.on('request', req => { if (new URL(req.url()).pathname.startsWith('/api/')) calls.push({ path: new URL(req.url()).pathname, method: req.method(), query: new URL(req.url()).search }) })
page.on('pageerror', error => errors.push(error.message))
const ready = () => page.getByRole('button', { name: '検索', exact: true }).waitFor().then(() => page.waitForFunction(() => !document.querySelector('button[type="submit"]')?.disabled))
async function check(name, fn) { await fn(); checks.push(name) }
try {
  await context.request.post(origin + '/api/auth/logout', { timeout:15000, headers: { 'X-CSRF-TOKEN':'s01-local-mock' } })
  await page.goto(origin + '/admin/login')
  await page.getByLabel('PIN', {exact:true}).fill('000000')
  await page.getByRole('button', {name:'管理者としてログイン',exact:true}).click()
  await page.waitForURL('**/admin/register')
  await page.goto(origin + '/admin/student-view'); await ready()
  await check('public catalogue accepts admin null bookmark state; student endpoints unused', async () => {
    assert.equal(await page.locator('.lf-item-card').count(), 20)
    assert.equal(await page.getByRole('button', { name: /ブックマーク/ }).count(), 0)
    assert.equal(await page.locator('.lf-item-card').first().getByText('2026年度').count(), 0)
    assert.equal(await page.locator('.s01-bookmark-notice').count(), 0)
    assert.equal(await page.locator('.lf-header').getAttribute('data-ui-theme'), 'admin')
    assert.equal(await page.locator('.lf-search-filter').getAttribute('data-ui-theme'), 'student')
  })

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
  for (const [width, height] of [[1920,1080],[1280,720],[1024,768],[768,1024],[390,844],[375,667],[320,800]]) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => document.fonts.ready)
    await check(`responsive home/detail/QR ${width}x${height}`, async () => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert(await page.getByAltText('Findly').evaluate(img => img.naturalWidth > 0))
      if (width >= 1100) assert.equal(await page.getByRole('link', { name: '学生画面閲覧', exact: true }).getAttribute('aria-current'), 'page')
      await page.screenshot({ path: path.join(evidence, `home-${width}.png`) })
      await page.locator('.lf-item-card__open').first().click()
      const detail = page.getByRole('dialog', { name: '落とし物の詳細', exact: true })
      await detail.waitFor(); assert(await detail.getByText('2026年度').isVisible())
      assert.equal(await detail.getByRole('button', { name: /ブックマーク/ }).count(), 0)
      assert(await detail.evaluate(el => { const r=el.getBoundingClientRect(); return r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1 }))
      await page.screenshot({ path: path.join(evidence, `detail-${width}.png`) })
      await detail.getByRole('button', { name: 'QRコードを表示', exact: true }).click()
      const qr = page.getByRole('dialog', { name: '本人確認用QRコード', exact: true })
      await qr.getByText('管理者プレビューでは学生本人のQRコードを表示できません。').waitFor()
      assert.equal(await qr.locator('img').count(), 0)
      assert(await qr.evaluate(el => { const r=el.getBoundingClientRect(); return r.y>=0&&r.bottom<=innerHeight+1 }))
      await page.screenshot({ path: path.join(evidence, `qr-${width}.png`) })
      await qr.getByRole('button', { name: '閉じる', exact: true }).last().click()
      await detail.getByRole('button', { name: '閉じる', exact: true }).last().click()
      await page.evaluate(() => scrollTo(0,500)); assert.equal(await page.locator('.lf-header-shell').evaluate(el=>el.getBoundingClientRect().top),0)
      await page.evaluate(() => scrollTo(0,0))
    })
  }
  await page.setViewportSize({ width:1280, height:720 })
  await check('classification search, No priority, clear and pagination', async () => {
    await page.getByRole('button', { name:'電子機器', exact:true }).click()
    await page.locator('.lf-multi__trigger').first().click(); await page.getByRole('checkbox', { name:'マウス', exact:true }).check(); await page.keyboard.press('Escape')
    await page.getByRole('button', { name:'検索', exact:true }).click(); await ready()
    assert.match(calls.filter(c=>c.path==='/api/found-items').at(-1).query,/subcategoryIds=10/)
    await page.getByPlaceholder('拾得物ナンバーを入力').fill('101')
    await page.getByRole('button', { name:'検索', exact:true }).click(); await ready()
    const query=calls.filter(c=>c.path==='/api/found-items').at(-1).query
    assert.match(query,/itemNo=101/); assert(!query.includes('categoryId'))
    assert.equal(await page.locator('.lf-item-card').count(),2)
    await page.getByRole('button', { name:'条件をクリア', exact:true }).click(); await ready()
    await page.getByRole('button', { name:'次のページ', exact:true }).click(); await ready()
    assert.match(calls.filter(c=>c.path==='/api/found-items').at(-1).query,/page=1/)
    await page.getByRole('button', { name:'条件をクリア', exact:true }).click(); await ready()
  })
  await check('empty and error display', async () => {
    for(const [no,text] of [['9999','条件に一致する落とし物はありません'],['9998','サーバーでエラーが発生しました']]) {
      await page.getByPlaceholder('拾得物ナンバーを入力').fill(no)
      await page.getByRole('button', { name:'検索', exact:true }).click(); await page.getByText(text,{exact:false}).waitFor()
    }
    await page.getByRole('button', { name:'条件をクリア', exact:true }).click(); await ready()
  })
  await check('multiple classification filters survive a page change',async()=>{
    await page.route('**/api/found-items?*',route=>{
      const index=Number(new URL(route.request().url()).searchParams.get('page')||0)
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({items:Array.from({length:20},(_,i)=>({
        itemId:20000+index*20+i,itemNo:500+index*20+i,academicYear:2026,category:'電子機器',subcategory:'マウス',colors:['黒'],
        thumbnailImageId:101,thumbnailUrl:'/src/pages/dev/assets/figma-mouse.png',isBookmarked:null,
      })),page:index,size:20,totalElements:42,totalPages:3})})
    })
    await page.getByRole('button',{name:'電子機器',exact:true}).click()
    await page.locator('.lf-multi__trigger').first().click()
    await page.getByRole('checkbox',{name:'マウス',exact:true}).check()
    await page.getByRole('checkbox',{name:'USBメモリ',exact:true}).check();await page.keyboard.press('Escape')
    await page.locator('.lf-multi__trigger').nth(1).click()
    await page.getByRole('checkbox',{name:'黒',exact:true}).check()
    await page.getByRole('checkbox',{name:'白',exact:true}).check();await page.keyboard.press('Escape')
    await page.getByRole('button',{name:'検索',exact:true}).click();await ready()
    await page.getByRole('button',{name:'次のページ',exact:true}).click();await ready()
    const query=new URLSearchParams(calls.filter(c=>c.path==='/api/found-items').at(-1).query)
    assert.equal(query.get('categoryId'),'1');assert.equal(query.get('page'),'1')
    assert.deepEqual(query.getAll('subcategoryIds'),['10','11']);assert.deepEqual(query.getAll('colorIds'),['1','2'])
    await page.unroute('**/api/found-items?*')
    await page.getByRole('button',{name:'条件をクリア',exact:true}).click();await ready()
  })
  await check('404 detail removes old content and reloads list', async () => {
    await page.route('**/api/found-items/1501', route=>route.fulfill({status:404,contentType:'application/json',body:'{}'}))
    await page.locator('.lf-item-card__open').first().click()
    await page.getByText('この拾得物は現在閲覧できません。一覧を更新します。').waitFor()
    assert.equal(await page.getByRole('dialog').count(),0)
    await page.unroute('**/api/found-items/1501'); await ready()
  })
  await check('loading disables search without duplicate submission',async()=>{
    await page.route('**/api/found-items?*',async route=>{await new Promise(r=>setTimeout(r,600));await route.continue()})
    await page.getByRole('button',{name:'検索',exact:true}).click()
    assert(await page.getByRole('button',{name:'検索',exact:true}).isDisabled())
    assert.equal(await page.locator('.lf-item-grid-region').getAttribute('aria-busy'),'true')
    await ready();await page.unroute('**/api/found-items?*')
  })
  await check('student-only API and bookmark APIs never called; no runtime errors', async () => {
    assert.equal(calls.filter(c=>c.path.startsWith('/api/bookmarks')||c.path==='/api/students/me').length,0)
    assert.deepEqual(errors,[])
  })
  await check('API-30 failure blocks content; retry restores catalogue', async () => {
    await page.route('**/api/admin/me',route=>route.fulfill({status:500,contentType:'application/json',body:'{}'}))
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await page.getByRole('heading',{name:'ログイン状態を確認できません'}).waitFor()
    assert.equal(await page.locator('.lf-item-card').count(),0)
    await page.unroute('**/api/admin/me')
    await page.getByRole('button',{name:'ログイン状態を再確認'}).click();await ready()
  })
  await check('unauthenticated direct access never fetches public content', async () => {
    const guest=await browser.newContext({serviceWorkers:'block'}),requests=[]
    await guest.route('**/api/admin/me',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}))
    const g=await guest.newPage();g.on('request',r=>requests.push(new URL(r.url()).pathname))
    await g.goto(origin+'/admin/student-view');await g.waitForURL('**/admin/login')
    assert(!requests.includes('/api/found-items'));assert.equal(await g.locator('.lf-item-card').count(),0)
    await guest.close()
  })
  await check('60-minute idle lock excludes catalogue',async()=>{
    await page.evaluate(()=>{
      localStorage.setItem('lostfound.admin.activity.v1',JSON.stringify({lastActivity:Date.now()-60*60*1000,locked:false,pendingLogout:false}))
      window.dispatchEvent(new Event('focus'))
    })
    await page.waitForURL('**/admin/login');assert.equal(await page.locator('.lf-item-card').count(),0)
  })
  await check('manual logout from A-06 header uses the shared admin logout',async()=>{
    await page.getByLabel('PIN',{exact:true}).fill('000000')
    await page.getByRole('button',{name:'管理者としてログイン',exact:true}).click();await page.waitForURL('**/admin/register')
    await page.goto(origin+'/admin/student-view');await ready()
    const previous=calls.filter(c=>c.path==='/api/auth/logout').length
    await page.getByRole('banner',{name:'管理者ヘッダー'}).getByRole('button',{name:'ログアウト',exact:true}).click()
    await page.getByRole('dialog',{name:'ログアウトしますか？'}).getByRole('button',{name:'ログアウト',exact:true}).click()
    await page.waitForURL('**/admin/login')
    assert.equal(calls.filter(c=>c.path==='/api/auth/logout').length,previous+1)
    assert.equal(calls.filter(c=>c.path.startsWith('/api/bookmarks')||c.path==='/api/students/me').length,0)
  })
  console.log(`PASS ${checks.length} A-06 browser groups`)
} finally {
  await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({checks,errors,calls},null,2))
  await browser.close()
}
