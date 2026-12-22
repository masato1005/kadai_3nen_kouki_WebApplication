import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const origin = process.env.UI_PREVIEW_URL ?? 'http://localhost:5182'
const evidence = process.env.UI_EVIDENCE_DIR
if (evidence) await mkdir(evidence,{recursive:true})
const root = '/student/lost-items'
const run = Date.now().toString(36)
const browser = await chromium.launch({channel:'chrome', headless:true})
const results = []
const button = (page, name) => page.getByRole('button',{name,exact:true})
const field = (page, name) => page.getByLabel(name,{exact:true})
const confirm = page => page.getByRole('dialog',{name:'遺失物を登録しますか？'})
const clearConfirm = page => page.getByRole('dialog',{name:'入力内容をクリアしますか？'})
const show = locator => locator.waitFor({state:'visible'})
const candidate = (page, field) => page.getByRole('group',{name:field+'の候補',exact:true})

async function choose(page, label, option) {
  await field(page,label).click()
  await button(candidate(page,label),option).click()
  await page.keyboard.press('Escape')
}

async function session(viewport = {width:1280,height:900}) {
  const context = await browser.newContext({viewport})
  const page = await context.newPage()
  const posts = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/')) assert.equal(url.origin, origin)
    if (url.pathname === '/api/loss-reports' && request.method() === 'POST') {
      posts.push({body:request.postDataJSON(), csrf:request.headers()['x-csrf-token']})
    }
  })
  return {context, page, posts}
}
async function check(name, action, viewport) {
  const state = await session(viewport)
  try {
    await action(state)
    results.push({name, passed:true})
    console.log('PASS',name)
  } catch (error) {
    results.push({name, passed:false,error:String(error)})
    console.error('FAIL',name,error)
  } finally {
    await state.context.close()
  }
}

async function openForm(page, scenario) {
  await page.goto(origin+root+'?scenario='+scenario+':'+run)
  await show(page.getByRole('link',{name:/遺失物を登録する/}).or(page.locator('#student-id')))
  if (new URL(page.url()).pathname === '/login') {
    await page.locator('#student-id').fill('demo01')
    await page.locator('#student-password').fill('demo')
    await button(page,'学生としてログイン').click()
    await page.waitForURL(url=>url.pathname!=='/login')
    await page.goto(origin+root+'?scenario='+scenario+':'+run)
  }
  await page.getByRole('link',{name:/遺失物を登録する/}).click()
  await page.waitForURL(url=>url.pathname===root+'/register')
}
async function preview(page) {
  await button(page,'登録する').click()
  await show(confirm(page))
  assert.equal(await confirm(page).locator('.lf-modal__close').count(),0)
}
async function openClear(page) {
  await button(page,'条件をクリア').click()
  const dialog = clearConfirm(page)
  await show(dialog)
  assert.equal(await dialog.locator('.lf-modal__close').count(),0)
  return dialog
}
async function draftSnapshot(page) {
  const selections = await Promise.all(['カテゴリ','サブカテゴリ','色','号館','階'].map(label=>field(page,label).innerText()))
  const inputs = await Promise.all(['紛失日','具体的な場所','特徴'].map(label=>field(page,label).inputValue()))
  return {selections,inputs}
}
async function expectRegistration(page) {
  await page.waitForURL(url=>url.pathname===root)
  await show(page.locator('.s02-notice').getByText('遺失物を登録しました',{exact:true}))
  await show(page.locator('.s02-report[aria-pressed="true"]'))
}

async function dimensions(locator, viewportWidth) {
  const items = await locator.evaluateAll(buttons => buttons.map(button => {
    const rect = button.getBoundingClientRect(), style = getComputedStyle(button)
    const range = document.createRange()
    range.selectNodeContents(button.querySelector('.app-button__label') ?? button)
    return {label:button.innerText, x:rect.x, y:rect.y, width:rect.width, height:rect.height,
      font:style.fontSize, padding:style.paddingInline, gap:getComputedStyle(button.parentElement).gap,
      textWidth:range.getBoundingClientRect().width, lines:range.getClientRects().length, bottom:rect.bottom}
  }))
  assert.equal(items.length,2)
  assert(items.every(item=>item.height>=44 && item.x>=0 && item.x+item.width<=viewportWidth+1 && item.textWidth<=item.width))
  const [left,right] = [...items].sort((a,b)=>a.x-b.x)
  const [top,bottom] = [...items].sort((a,b)=>a.y-b.y)
  assert(left.x+left.width<right.x || top.bottom<bottom.y)
  return items
}

try {
  await check('S-02から遷移・カテゴリのみ・確定前0回・連打1回・登録後の新規カード',async ({page,posts})=>{
    await openForm(page,'register-minimum')
    await button(page,'登録する').click()
    await show(page.getByText('カテゴリを選択してください。',{exact:true}))
    assert.equal(await confirm(page).count(),0)
    await choose(page,'カテゴリ','電子機器')
    await preview(page)
    assert.equal(posts.length,0)
    const action = button(confirm(page),'登録確定')
    await action.evaluate(node=>{node.click();node.click()})
    await show(confirm(page).getByText('遺失物を登録しています。しばらくお待ちください。',{exact:true}))
    assert(await action.isDisabled())
    await expectRegistration(page)
    assert.match(await page.locator('.s02-report[aria-pressed="true"]').innerText(),/電子機器.*候補0件/s)
    assert.deepEqual(posts,[{csrf:'s01-local-mock',body:{categoryId:1,subcategoryId:null,colorIds:[],lostDay:null,
      buildingId:null,floorId:null,lostPlace:null,memo:null}}])
  })

  await check('連動・全項目クリア・4色・50/51文字・キャンセル・失敗後再送',async ({page,posts})=>{
    await openForm(page,'register-error')
    await choose(page,'カテゴリ','電子機器')
    await choose(page,'サブカテゴリ','マウス')
    await choose(page,'カテゴリ','文房具')
    assert.equal(await field(page,'サブカテゴリ').innerText(),'未選択')
    await choose(page,'サブカテゴリ','ノート')
    await choose(page,'カテゴリ','未選択')
    assert.equal(await field(page,'サブカテゴリ').innerText(),'未選択')
    await choose(page,'号館','2号館')
    await choose(page,'階','3階')
    await choose(page,'号館','3号館')
    assert.equal(await field(page,'階').innerText(),'階')
    await choose(page,'階','1階')
    await choose(page,'号館','未選択')
    assert.equal(await field(page,'階').innerText(),'階')
    async function fillOptions() {
      await choose(page,'カテゴリ','電子機器')
      await choose(page,'サブカテゴリ','マウス')
      await choose(page,'号館','2号館')
      await choose(page,'階','3階')
      await field(page,'色').click()
      for (const color of ['黒','白','青','赤']) await page.getByRole('checkbox',{name:color,exact:true}).check()
      await page.keyboard.press('Escape')
      await field(page,'紛失日').fill('2026-11-22')
      await field(page,'具体的な場所').fill('教'.repeat(51))
      await field(page,'特徴').fill('登録試験のメモ')
    }
    await fillOptions()
    await button(page,'登録する').click()
    const placeError = page.getByText('具体的な場所は50文字以内で入力してください。',{exact:true})
    await show(placeError)
    const before = await draftSnapshot(page)
    const dialog = await openClear(page)
    await button(dialog,'キャンセル').click()
    await dialog.waitFor({state:'hidden'})
    assert.deepEqual(await draftSnapshot(page),before)
    await show(placeError)
    await openClear(page)
    await button(dialog,'条件をクリア').click()
    await dialog.waitFor({state:'hidden'})
    assert.equal(await page.locator('.s03-form [aria-invalid="true"], .s03-form [role="alert"]').count(),0)
    assert.equal(posts.length,0)
    assert.equal(await field(page,'カテゴリ').innerText(),'未選択')
    assert.equal(await field(page,'サブカテゴリ').innerText(),'未選択')
    assert.equal(await field(page,'色').innerText(),'未選択')
    assert.equal(await field(page,'号館').innerText(),'号館')
    assert.equal(await field(page,'階').innerText(),'階')
    for (const input of ['紛失日','具体的な場所','特徴']) assert.equal(await field(page,input).inputValue(),'')
    await fillOptions()
    await button(page,'登録する').click()
    await show(page.getByText('具体的な場所は50文字以内で入力してください。',{exact:true}))
    assert.equal(await confirm(page).count(),0)
    await field(page,'具体的な場所').fill('教'.repeat(50))
    await preview(page)
    for (const text of ['電子機器','マウス','黒、白、青、赤','2026-11-22','登録試験のメモ']) {
      await show(confirm(page).getByText(text,{exact:true}))
    }
    await button(confirm(page),'キャンセル').click()
    assert.equal(await field(page,'具体的な場所').inputValue(),'教'.repeat(50))
    assert.equal(await field(page,'特徴').inputValue(),'登録試験のメモ')
    assert.match(await field(page,'色').innerText(),/黒、白、青、赤/)
    assert.equal(posts.length,0)
    await field(page,'特徴').fill('確認後に修正したメモ')
    await preview(page)
    const submit = button(confirm(page),'登録確定')
    await submit.evaluate(node=>{node.click();node.click()})
    await show(confirm(page).getByText('遺失物を登録しています。しばらくお待ちください。',{exact:true}))
    assert(await submit.isDisabled())
    await show(confirm(page).getByRole('alert').filter({hasText:'サーバーでエラーが発生しました'}))
    assert(await submit.isEnabled())
    assert.equal(posts.length,1)
    await show(confirm(page).getByText('確認後に修正したメモ',{exact:true}))
    const sent = {categoryId:1,subcategoryId:10,colorIds:[1,2,3,4],lostDay:'2026-11-22',buildingId:1,floorId:1,
      lostPlace:'教'.repeat(50),memo:'確認後に修正したメモ'}
    assert.deepEqual(posts[0].body,sent)
    await button(confirm(page),'登録確定').click()
    await expectRegistration(page)
    assert.deepEqual(posts.map(post=>post.body),[sent,sent])
    await show(page.getByText('確認後に修正したメモ',{exact:true}))
    assert.match(await page.locator('.s02-report[aria-pressed="true"]').innerText(),/電子機器.*マウス.*赤/s)
  })

  await check('API-05の読み込み・取得失敗・再取得',async ({page})=>{
    await openForm(page,'register-options-error')
    await show(page.getByText('選択肢を読み込んでいます',{exact:true}))
    await show(page.getByRole('alert').filter({hasText:'選択肢を取得できませんでした。'}))
    await button(page,'選択肢を再取得').click()
    await show(field(page,'カテゴリ'))
  })

  for (const width of [360,390]) {
    await check(width+'px 入力欄のエラー・表示位置・修正後の確認',async ({page,posts})=>{
      await openForm(page,'register-invalid-'+width)
      const place = field(page,'具体的な場所')
      await place.fill('教'.repeat(51))
      await button(page,'登録する').click()
      async function verifyError(label,message) {
        const input = field(page,label)
        const element = await input.elementHandle()
        await page.waitForFunction(control=>{
          const field = control.closest('.lf-form-field')
          const alert = field.querySelector('[role="alert"]')
          if (!alert) return false
          const box = alert.getBoundingClientRect()
          return document.activeElement===control && box.top>=0 && box.bottom<=innerHeight
        },element)
        const id = await input.getAttribute('aria-describedby')
        assert(id)
        assert.equal(await page.getByRole('alert').filter({hasText:message}).count(),1)
        assert.equal(await input.getAttribute('aria-invalid'),'true')
      }
      await verifyError('カテゴリ','カテゴリを選択してください。')
      assert.equal(await confirm(page).count(),0)
      await choose(page,'カテゴリ','電子機器')
      assert.equal(await page.getByText('カテゴリを選択してください。',{exact:true}).count(),0)
      await button(page,'登録する').click()
      await verifyError('具体的な場所','具体的な場所は50文字以内で入力してください。')
      assert.equal(await confirm(page).count(),0)
      assert.equal(await place.inputValue(),'教'.repeat(51))
      assert.equal(posts.length,0)
      for (const value of ['', '教'.repeat(50)]) {
        await place.fill(value)
        assert.equal(await page.getByText('具体的な場所は50文字以内で入力してください。',{exact:true}).count(),0)
        await preview(page)
        await button(confirm(page),'キャンセル').click()
        assert.equal(posts.length,0)
      }
    },{width,height:780})
  }

  for (const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,800]]) {
    await check(width+'×'+height+' フォームと2種類の確認モーダル',async ({page,posts})=>{
      await openForm(page,'register-layout-'+width)
      await choose(page,'カテゴリ','電子機器')
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const edges = await page.locator('.s03-form').evaluate(element=>{
        const form = element.getBoundingClientRect()
        const category = element.querySelector('.s03-classification .lf-single-cascade__trigger').getBoundingClientRect()
        const color = element.querySelector('.s03-classification .lf-multi__trigger').getBoundingClientRect()
        const building = element.querySelector('.s03-place .lf-single-cascade__trigger').getBoundingClientRect()
        const place = element.querySelector('.s03-place .lf-input').getBoundingClientRect()
        const memo = element.querySelector('textarea').getBoundingClientRect()
        return [form.left-(innerWidth-form.right), category.left-memo.left, building.left-memo.left,
          color.right-memo.right, place.right-memo.right]
      })
      assert(edges.every(difference=>Math.abs(difference)<1))
      const form = await dimensions(page.locator('.s03-actions button'),width)
      if (width<=600) {
        const [clear, register] = form
        assert(register.bottom<clear.y)
        assert.equal(clear.width,register.width)
      }
      if (evidence) await page.screenshot({path:evidence+'/s03-form-'+width+'.png',fullPage:true})
      await field(page,'特徴').fill('キャンセル後も保持')
      const before = await draftSnapshot(page)
      await preview(page)
      async function verifyDialog(dialog, kind, labels) {
        const actions = await dimensions(dialog.locator('footer button'),width)
        const box = await dialog.boundingBox()
        assert.equal(box.width,Math.min(885,width-32))
        assert.deepEqual(actions.map(action=>action.label),labels)
        assert(actions.every(action=>action.lines===1))
        const [first,second] = actions
        if (kind === 'confirm' && width <= 600) {
          assert.equal(first.x,second.x)
          assert.equal(first.width,second.width)
          assert.equal(first.height,60)
          assert.equal(second.height,60)
          assert.equal(second.y-first.bottom,12)
          await button(dialog,'登録確定').focus()
          await page.keyboard.press('Tab')
          assert(await button(dialog,'キャンセル').evaluate(el=>document.activeElement===el))
          await page.keyboard.press('Shift+Tab')
          assert(await button(dialog,'登録確定').evaluate(el=>document.activeElement===el))
        } else {
          assert.equal(first.y,second.y)
          assert.equal(second.x-first.x-first.width,width<=600 ? 12 : width<960 ? 16 : 24)
        }
        assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
        if (evidence) await dialog.screenshot({path:evidence+'/s03-'+kind+'-'+width+'.png'})
        await button(dialog,'キャンセル').click()
        await dialog.waitFor({state:'hidden'})
        assert.deepEqual(await draftSnapshot(page),before)
        assert.equal(posts.length,0)
        console.log(JSON.stringify({width,height,kind,modalWidth:box.width,actions}))
      }
      await verifyDialog(confirm(page),'confirm',width<=600 ? ['登録確定','キャンセル'] : ['キャンセル','登録確定'])
      const dialog = await openClear(page)
      await verifyDialog(dialog,'clear',['キャンセル','条件をクリア'])
      await openClear(page)
      await button(dialog,'条件をクリア').click()
      await dialog.waitFor({state:'hidden'})
      assert.equal(await field(page,'カテゴリ').innerText(),'未選択')
      assert.equal(posts.length,0)
    },{width,height})
  }

  await check('学生ヘッダーの遷移とログアウト',async ({page})=>{
    for (const [label,path] of [['落とし物検索','/student/items'],['ブックマーク閲覧','/student/bookmarks'],
      ['落とし物の受け取り方','/student/guide']]) {
      await openForm(page,'register-navigation')
      await page.getByRole('link',{name:label,exact:true}).click()
      await page.waitForURL(url=>url.pathname===path)
    }
    await openForm(page,'register-navigation')
    await button(page,'ログアウト').click()
    await button(page.getByRole('dialog'),'ログアウト').click()
    await page.waitForURL(url=>url.pathname==='/login')
  })
} finally {
  await browser.close()
}
if (evidence) await writeFile(evidence+'/results.json',JSON.stringify(results,null,2))
console.log(JSON.stringify({pass:results.filter(result=>result.passed).length, fail:results.filter(result=>!result.passed).length}))
if (results.some(result=>!result.passed)) process.exitCode=1
