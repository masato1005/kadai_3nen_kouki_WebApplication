import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const origin = process.env.UI_PREVIEW_URL ?? 'http://localhost:5182'
const evidence = process.env.UI_EVIDENCE_DIR ?? 'test-results/s02'
await mkdir(evidence, {recursive:true})
const browser = await chromium.launch({channel:'chrome', headless:true, args:['--disable-gpu']})
const results = []
const requests = []
const measurements = []
const base = '/student/lost-items'
const closeTitle = 'この遺失物の捜索を終了しますか？'
const runId = Date.now().toString(36)
const group = process.env.S02_TEST_GROUP
const widths = group === 'errors' ? [] : group ? group.split(',').map(Number) : [1440,1024,768,390,360]
const button = (page, name) => page.getByRole('button', {name, exact:true})
const visible = locator => locator.waitFor({state:'visible'})
const counts = (log, method, pattern) => log.filter(call => call.method === method && pattern.test(call.path)).length

async function fixture(width,hasTouch=false) {
  const context = await browser.newContext({viewport:{width,height:900},hasTouch,serviceWorkers:'block'})
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = [], calls = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const url = new URL(request.url())
    calls.push({origin:url.origin,path:url.pathname + url.search,method:request.method(),type:request.resourceType()})
  })
  page.on('response', async response => {
    if (new URL(response.url()).pathname.startsWith('/api/')) {
      const header = await response.headerValue('X-S01-Mock')
      if (header !== 'development-only') errors.push('Non-mock response: ' + new URL(response.url()).pathname)
    }
  })
  return {context,page,calls,errors}
}
async function check(name, run) {
  try { await run(); results.push({name,pass:true}); console.log('PASS',name) }
  catch (error) { results.push({name,pass:false,message:error.message}); console.error('FAIL',name,error.message) }
}
async function load(page,scenario) {
  await page.goto(origin+base+'?scenario='+scenario+':'+runId)
  await visible(page.getByRole('heading',{name:'遺失物検索',exact:true}))
}
function open(page,no){return page.getByRole('button',{name:new RegExp('^No\\.'+no+'(?: |の).*詳細を表示$')})}
const exclude = (page,no) => button(page,'No.'+no+'を遺失物候補から削除')
const cards = page => page.locator('.s02-candidates .lf-item-card')
async function checkReportSelection(page,reportId) {
  await visible(page.locator('.s02-selected').getByText('確認用メモ '+reportId,{exact:true}))
  const states=await page.locator('.s02-report').evaluateAll(cards=>cards.map(card=>{
    const style=getComputedStyle(card)
    return {
      pressed:card.getAttribute('aria-pressed')==='true',
      outlined:style.borderTopColor==='rgb(0, 0, 0)'&&style.boxShadow==='rgb(0, 0, 0) 0px 0px 0px 1px inset',
    }
  }))
  assert.equal(states.filter(state=>state.pressed).length,1, '選択中のカード: '+JSON.stringify({reportId,states,url:page.url()}))
  assert(states.every(state=>state.pressed===state.outlined))
}

async function geometry(page) {
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  for(const target of await page.locator('.s02-content .app-button, .s02-report, .s02-candidates .lf-item-card__open, .s02-candidates .lf-item-card__remove').all()){
    const box=await target.boundingBox()
    if(box) assert(box.height>=44 && box.x>=-1 && box.x+box.width<=(await page.viewportSize()).width+1,JSON.stringify(box))
  }
}
async function measure(locator) {
  return locator.evaluateAll(buttons => buttons.map(button => {
    const {x,y,width,height}=button.getBoundingClientRect()
    const css=getComputedStyle(button)
    const label=button.querySelector('.app-button__label') ?? button
    const text=document.createRange()
    text.selectNodeContents(label)
    const {width:textWidth}=text.getBoundingClientRect()
    const dialog=button.closest('dialog').getBoundingClientRect()
    return {x,y,width,height,font:css.fontSize,padding:css.padding,clipped:label.scrollWidth>label.clientWidth,
      gap:getComputedStyle(button.parentElement).columnGap,textWidth,textLines:text.getClientRects().length,
      dialogCenter:dialog.x+dialog.width/2}
  }))
}
function checkButtons(actions) {
  assert.equal(actions.length,2)
  const [a,b]=actions
  assert(actions.every(button=>button.height>=44&&!button.clipped))
  assert(a.x+a.width<=b.x+1 || a.y+a.height<=b.y+1)
}

function checkConfirmationButtons(actions,viewportWidth) {
  checkButtons(actions)
  const [first,second]=actions
  for(const button of actions){
    assert(button.x>=0&&button.x+button.width<=viewportWidth)
  }
  if(viewportWidth<=600){
    assert.equal(first.height,60)
    assert.equal(second.height,60)
    assert.equal(first.width,viewportWidth-64)
    assert.equal(first.width,second.width)
    assert.equal(first.x,second.x)
    assert(actions.every(button=>button.textLines===1))
    assert(Math.abs(second.y-first.y-first.height-12)<0.1)
  }else{
    assert.equal(first.height,74)
    assert.equal(second.height,first.height)
    assert(actions.every(button=>button.textLines===1&&button.width>=button.textWidth+50))
    assert(Math.abs(second.x-first.x-first.width-18)<0.1)
    assert(Math.abs((first.x+second.x+second.width)/2-first.dialogCenter)<1)
  }
}

async function checkReasonColors(dialog) {
  const first=dialog.getByRole('radio').first()
  const second=dialog.getByRole('radio').nth(1)
  await visible(second)
  const background=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundImage)
  const unchecked=await background(first)
  assert.notEqual(unchecked,'none')
  assert.equal(unchecked,await background(second))
  await first.check()
  const checked=await background(first)
  assert.notEqual(checked,'none')
  assert.notEqual(checked,unchecked)
  assert.equal(await background(second),unchecked)
  await second.check()
  assert.equal(await background(first),unchecked)
  assert.equal(await background(second),checked)
  assert.deepEqual(await dialog.locator('.s02-reasons label, .s02-reasons legend').evaluateAll(nodes=>
    nodes.map(node=>getComputedStyle(node).color)),Array(6).fill('rgb(0, 0, 0)'))
}

async function checkMobileActionOrder(page,dialog,action) {
  const actions=dialog.locator('.lf-modal__actions button')
  assert.deepEqual(await actions.allTextContents(),[action,'キャンセル'])
  const [confirm,cancel]=await measure(actions)
  assert(confirm.y+confirm.height<=cancel.y)
  await button(dialog,action).focus()
  await page.keyboard.press('Tab')
  assert(await button(dialog,'キャンセル').evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Shift+Tab')
  assert(await button(dialog,action).evaluate(el=>document.activeElement===el))
}

async function checkMobileHelp(page) {
  const trigger=button(page,'遺失物検索とは')
  const popup=page.getByRole('group',{name:'遺失物検索の説明'})
  const register=page.getByRole('link',{name:/遺失物を登録する/})
  const before=(await register.boundingBox()).y
  await trigger.tap()
  await visible(popup.getByText('遺失物を登録すると、似たカテゴリの品物が学生厚生に届いたときに、メールでお知らせします。心当たりのある品物は、学生厚生窓口でご確認ください。',{exact:true}))
  assert.equal(await trigger.getAttribute('aria-expanded'),'true')
  assert.equal((await register.boundingBox()).y,before)
  const { gap, error, fits }=await popup.evaluate(el=>{
    const box=el.getBoundingClientRect()
    const icon=document.querySelector('.s02-mobile-help img').getBoundingClientRect()
    const tip=parseFloat(getComputedStyle(el).getPropertyValue('--lf-popup-anchor-x'))
    return {
      gap:box.top-icon.bottom,
      error:Math.abs(box.left+tip-icon.left-icon.width/2),
      fits:box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight &&
        el.scrollHeight<=el.clientHeight && el.scrollWidth<=el.clientWidth,
    }
  })
  assert(fits && gap>=3 && gap<=5 && error<1,JSON.stringify({gap,error,fits}))
  const url=page.url()
  const area=await popup.boundingBox()
  await page.touchscreen.tap(area.x+area.width/2,area.y+27)
  assert.equal(page.url(),url)
  await visible(popup)
  const tab=new URL(url).pathname.endsWith('/closed')?'s05':'s02'
  await page.screenshot({path:evidence+'/'+tab+'-help-'+page.viewportSize().width+'.png'})
  await trigger.tap()
  await popup.waitFor({state:'hidden'})
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  assert.equal(page.url(),url)
}

async function verifyConfirmationHasNoClose(page,dialog) {
  await visible(dialog)
  assert.equal(await dialog.locator('.lf-modal__close').count(),0)
  await button(dialog,'キャンセル').focus()
  for(const key of ['Tab','Shift+Tab']){
    await page.keyboard.press(key)
    assert(await dialog.evaluate(el=>el.contains(document.activeElement)
      && !document.activeElement.matches('.lf-modal__close')))
  }
}

async function checkLogoutConfirmation(page,width,screen,calls) {
  const writes=()=>counts(calls,'POST',/^\/api\/auth\/logout$/)
  const before=writes()
  const menu=button(page,'メニューを開く')
  if(await menu.isVisible()) await menu.click()
  await button(page,'ログアウト').click()
  const session=page.getByRole('dialog',{name:'ログアウトしますか？'})
  await verifyConfirmationHasNoClose(page,session)
  const actions=await measure(session.locator('.lf-modal__actions button'))
  checkButtons(actions)
  assert(actions.every(button=>button.x>=0&&button.x+button.width<=width))
  if(width===768)measurements.push({screen,actions})
  await button(session,'キャンセル').click()
  await session.waitFor({state:'hidden'})
  assert.equal(writes(),before)
  const closeMenu=button(page,'メニューを閉じる')
  if(await closeMenu.isVisible()) await closeMenu.click()
}

async function verifyToast(page,title) {
  const toast=page.locator('.s02-notice').getByRole('status').filter({hasText:title})
  await visible(toast)
  const box=await toast.boundingBox(),viewport=page.viewportSize()
  assert(box.x>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height)
  assert(viewport.width-box.x-box.width<=25 && viewport.height-box.y-box.height<=25)
}

try {
  for(const width of widths.filter(width=>width>600)){
    const touch=width<=1024
    const selection=await fixture(width,touch)
    try {
      await check(width+' 選択枠と詳細の一致・S-02とS-05・'+(touch?'タップ':'クリック'),async()=>{
        const {page}=selection
        const report=name=>page.locator('.s02-report').filter({hasText:name}).first()
        const mouse=report('電子機器 / マウス'), umbrella=report('傘 / 折りたたみ傘')
        const activate=target=>touch?target.tap():target.click()
        const cardSizes=()=>page.locator('.s02-report').evaluateAll(cards=>
          cards.map(card=>[card.offsetLeft,card.offsetTop,card.offsetWidth,card.offsetHeight]))
        async function switchCards(){
          const before=await cardSizes()
          for(const [target,id] of [[umbrella,2],[mouse,1],[umbrella,2]]){
            await activate(target)
            await checkReportSelection(page,id)
            assert.equal(await target.getAttribute('aria-pressed'),'true')
            assert.deepEqual(await cardSizes(),before)
          }
          if(!touch){
            await page.keyboard.press('Shift+Tab')
            await page.keyboard.press('Space')
            await checkReportSelection(page,1)
            const focus=await mouse.evaluate(card=>[card.matches(':focus-visible'),getComputedStyle(card).outline])
            assert.deepEqual(focus,[true,'rgb(43, 108, 176) solid 3px'])
            await mouse.hover()
          }
        }
        async function openAction(name){
          await activate(button(page,name))
          return page.getByRole('dialog')
        }
        async function closeSelected(){
          const dialog=await openAction('捜索を終了する')
          await dialog.getByRole('radio').first().check()
          await activate(button(dialog,'捜索を終了する'))
        }
        await load(page,'selection'+width)
        await checkReportSelection(page,1)
        await switchCards()
        const targetId=touch?2:1
        let dialog=await openAction('捜索を終了する')
        await activate(button(dialog,'キャンセル'))
        await checkReportSelection(page,targetId)
        await button(page,'次のページ').click()
        await checkReportSelection(page,13)
        await button(page,'前のページ').click()
        await checkReportSelection(page,1)
        await closeSelected()
        await checkReportSelection(page,2)
        await closeSelected()
        await checkReportSelection(page,3)
        await activate(page.getByRole('link',{name:'終了済み',exact:true}))
        await checkReportSelection(page,1)
        await switchCards()
        dialog=await openAction('捜索を再開する')
        await activate(button(dialog,'キャンセル'))
        await checkReportSelection(page,targetId)
        dialog=await openAction('捜索を再開する')
        await activate(button(dialog,'捜索を再開する'))
        await page.waitForURL(url=>url.pathname===base)
        await visible(page.getByRole('heading',{name:'選択中の遺失物',exact:true}))
        await checkReportSelection(page,targetId)
        await activate(page.getByRole('link',{name:'終了済み',exact:true}))
        await visible(page.getByRole('heading',{name:'選択中の遺失物（終了済み）',exact:true}))
        await checkReportSelection(page,targetId===1?2:1)
        assert.equal(await page.locator('.s02-report').count(),1,'再開後の終了済みカード件数')
        assert.deepEqual(selection.errors,[])
      })
    }finally{
      requests.push({width,touch,calls:selection.calls})
      await selection.context.close()
    }
    const {context,page,calls,errors}=await fixture(width)
    try{
      await check(width+' 一覧・選択競合・ページ送り・候補0件',async()=>{
        await load(page,'width'+width)
        await visible(page.locator('.s02-intro').getByText('遺失物を登録すると、似たカテゴリの品物が学生厚生に届いたときに、メールでお知らせします。心当たりのある品物は、学生厚生窓口でご確認ください。',{exact:true}))
        const reports=page.locator('.s02-report')
        await visible(reports.nth(11))
        await reports.nth(1).click()
        await visible(page.getByText('類似候補はありません',{exact:true}))
        await visible(page.getByText('確認用メモ 2',{exact:true}))
        await page.waitForTimeout(420)
        assert.equal(await page.getByText('確認用メモ 1',{exact:true}).count(),0)
        await button(page,'次のページ').click()
        await visible(page.getByText('確認用メモ 13',{exact:true}))
        assert.equal(await reports.count(),3)
        await button(page,'前のページ').click()
        await visible(open(page,101)); assert.equal(await cards(page).count(),3)
        await visible(page.getByText('確認用メモ 1',{exact:true}))
        assert(calls.some(c=>c.path.includes('page=1')))
        await geometry(page)
        assert.equal(await page.locator('.s02-report time').count(),0)
        assert(!((await reports.first().innerText()).includes('2号館')))
        await visible(page.locator('.s02-detail time'))
        await visible(page.locator('.s02-detail').getByText(/2号館.*3階/))
        for (const card of await cards(page).all()) {
          assert.deepEqual(await card.evaluate(el=>[getComputedStyle(el).borderRadius,getComputedStyle(el).overflow]),['12px','hidden'])
        }
        if(width===768 || width===1024)await page.screenshot({path:evidence+'/s02-tablet-'+width+'.png',fullPage:true})
        if(width===1440)await page.screenshot({path:evidence+'/s02-pc.png',fullPage:true})
      })
      await check(width+' 公開詳細・画像再発行・制限詳細のAPI/画像通信0件',async()=>{
        await visible(open(page,101))
        const detail = page.getByRole('dialog',{name:'落とし物の詳細'})
        assert.equal(await cards(page).filter({hasText:/年度/}).count(),0)
        await open(page,101).click()
        await visible(detail.getByText('2026年度',{exact:true}))
        assert(calls.some(c=>c.path==='/api/found-items/1501'))
        assert(calls.some(c=>c.path==='/api/images/101'))
        await button(detail,'ダイアログを閉じる').click()
        await detail.waitFor({state:'hidden'})
        await visible(open(page,101))
        for(const [no,year,message] of [[9001,2026,/学生厚生窓口/],[9002,2025,/現在確認できません/]]){
          const before=calls.length
          await open(page,no).click()
          await visible(detail.getByText(year+'年度',{exact:true}))
          await visible(detail.getByText(message))
          assert.equal(await detail.locator('.lf-item-detail__classification,.lf-item-detail__colors,.lf-item-image').count(),0)
          if(width===768)await page.screenshot({path:evidence+'/restricted-'+no+'.png'})
          const box=await detail.boundingBox()
          assert.equal(box.width,Math.min(1100,width-(width<=600?24:32)))
          await geometry(page)
          await detail.getByRole('button',{name:'ダイアログを閉じる',exact:true}).click()
          await detail.waitFor({state:'hidden'})
          await visible(open(page,no))
          assert.equal(calls.slice(before).filter(c=>/^\/api\/(found-items|images)\//.test(c.path)||(c.type==='image'&&!c.path.startsWith('/src/components/items/assets/'))).length,0)
        }
      })
      await check(width+' 除外キャンセル・成功・連打・別遺失物の同一候補維持',async()=>{
        await load(page,'exclude'+width)
        const writes=()=>counts(calls,'DELETE',/similar-items/)
        await open(page,9002).click()
        const detail=page.getByRole('dialog',{name:'落とし物の詳細'})
        await visible(button(detail,'ダイアログを閉じる'))
        await button(detail,'遺失物候補から削除').click()
        await detail.waitFor({state:'hidden'})
        const dialog=page.getByRole('dialog',{name:/候補から外しますか/})
        await verifyConfirmationHasNoClose(page,dialog)
        if([768,390,360].includes(width))await dialog.screenshot({path:evidence+'/s02-exclude-confirm-'+width+'.png'})
        const cancel=dialog.getByRole('button',{name:'キャンセル'})
        const ok=dialog.getByRole('button',{name:'除外する'})
        const a=await cancel.boundingBox(),b=await ok.boundingBox()
        assert(a.height>=44&&b.height>=44)
        const actions=await measure(dialog.locator('.lf-modal__actions button'))
        checkConfirmationButtons(actions,width)
        if(width===768){
          measurements.push({screen:'S-02 候補除外',actions})
          assert(Math.abs(actions[0].width-304)<0.5)
          assert(Math.abs(actions[1].width-276.4)<0.5)
        }
        assert(a.x+a.width<=b.x+1 || a.y+a.height<=b.y+1)
        await cancel.click()
        await dialog.waitFor({state:'hidden'})
        assert.equal(writes(),0); assert.equal(await cards(page).count(),3)
        await exclude(page,101).click()
        await ok.evaluate(el=>{el.click();el.click()})
        await verifyToast(page,'候補から除外しました')
        assert.equal(writes(),1); assert.equal(await cards(page).count(),2)
        assert(calls.some(c=>c.method==='DELETE'&&c.path==='/api/loss-reports/1/similar-items/1501'))
        await visible(page.getByText('近い拾得物 2件',{exact:true}))
        await page.locator('.s02-report').nth(2).click()
        await visible(open(page,101))
        await page.locator('.s02-report').first().click()
        await visible(page.getByText('近い拾得物 2件',{exact:true}))
        assert.equal(await open(page,101).count(),0)
      })
      await check(width+' 終了未選択・キャンセル・成功・連打・S-05遷移',async()=>{
        await load(page,'close'+width)
        const readCandidates = async id => {
          const response = await page.request.get(origin+'/api/loss-reports/'+id+'/similar-items', {headers:{referer:page.url()}})
          assert.equal(response.status(),200)
          return (await response.json()).items.map(item=>[item.itemNo,item.itemId])
        }
        const mouse = [[101,1501],[9001,9001],[9002,9002]], notebook = [[101,1501]]
        assert.deepEqual(await readCandidates(1),mouse)
        assert.deepEqual(await readCandidates(3),notebook)
        await visible(open(page,101))
        const exclusions=counts(calls,'DELETE',/similar-items/)
        const writes=()=>counts(calls,'PATCH',/\/close$/)
        await button(page,'捜索を終了する').click()
        const dialog=page.getByRole('dialog',{name:closeTitle})
        const copy=dialog.locator('.lf-modal__body > p')
        await visible(copy)
        assert.equal(await copy.innerText(),'捜索を終了すると、この遺失物に関する情報提供メールの配信と、新しい候補の追加が停止します。\nこれまでの「近い拾得物」は、終了済みの遺失物の詳細には表示されません。')
        const spacing=await copy.evaluate(el=>{
          const br=el.querySelector('br')
          const first=document.createRange(), second=document.createRange()
          first.selectNodeContents(br.previousSibling)
          second.selectNodeContents(br.nextSibling)
          const firstLines=Array.from(first.getClientRects())
          return {lineHeight:parseFloat(getComputedStyle(el).lineHeight),
            difference:second.getClientRects()[0].top-firstLines.at(-1).top}
        })
        assert(Math.abs(spacing.lineHeight-spacing.difference)<1)
        const actions=await measure(dialog.locator('.lf-modal__actions button'))
        checkConfirmationButtons(actions,width)
        if(width===768)measurements.push({screen:'S-02 捜索終了',actions})
        const ok=dialog.getByRole('button',{name:'捜索を終了する'})
        await visible(dialog.getByRole('radio').first())
        await verifyConfirmationHasNoClose(page,dialog)
        if([768,390,360].includes(width))await dialog.screenshot({path:evidence+'/s02-end-confirm-'+width+'.png'})
        await ok.click();await visible(dialog.getByText('終了する理由を選択してください。'))
        assert.equal(writes(),0)
        await checkReasonColors(dialog)
        await dialog.getByRole('button',{name:'キャンセル'}).click()
        await dialog.waitFor({state:'hidden'})
        assert.equal(writes(),0)
        await button(page,'捜索を終了する').click()
        await dialog.getByRole('radio').nth(1).check()
        await ok.evaluate(el=>{el.click();el.click()})
        await verifyToast(page,'捜索を終了しました')
        await visible(page.getByRole('link',{name:'捜索中 14',exact:true}))
        assert.equal(writes(),1)
        assert.equal(counts(calls,'DELETE',/similar-items/),exclusions)
        await visible(page.getByText('確認用メモ 2',{exact:true}))
        await page.locator('.s02-report').filter({hasText:'文房具 / ノート'}).first().click()
        await visible(open(page,101))
        await visible(page.getByText('近い拾得物 1件',{exact:true}))
        assert.deepEqual(await readCandidates(3),notebook)
        await page.getByRole('link',{name:'終了済み',exact:true}).click()
        await page.waitForURL('**/closed?*')
        await visible(page.getByText('選択中の遺失物（終了済み）'))
        await visible(page.getByText('確認用メモ 1',{exact:true}))
        assert.equal(await page.getByRole('region',{name:'近い拾得物'}).count(),0)
        assert.deepEqual(await readCandidates(1),mouse)
        await page.getByRole('link',{name:'捜索中',exact:true}).click()
        await visible(page.getByRole('link',{name:'捜索中 14',exact:true}))
      })
      await check(width+' ブックマーク登録・解除・QRと非公開詳細の通信制限',async()=>{
        const bookmarkLabel='ブックマークに登録', removeLabel='ブックマークから削除'
        const qrLabel='QRコードを表示', closeLabel='ダイアログを閉じる'
        let reference
        if(width===768){
          await page.goto(origin+'/student/items')
          await visible(open(page,101).first())
          await open(page,101).first().click()
          const s01=page.getByRole('dialog',{name:'落とし物の詳細'})
          await visible(button(s01,bookmarkLabel))
          reference=await measure(s01.locator('.lf-item-detail__actions button'))
          measurements.push({screen:'S-01 詳細',actions:reference})
          await button(s01,closeLabel).click()
          const menu=button(page,'メニューを開く')
          if(await menu.isVisible()) await menu.click()
          await button(page,'ログアウト').click()
          const session=page.getByRole('dialog',{name:'ログアウトしますか？'})
          await visible(session)
          const confirmation=await measure(session.locator('.lf-modal__actions button'))
          checkButtons(confirmation)
          measurements.push({screen:'S-01 ログアウト確認',actions:confirmation})
          await button(session,'キャンセル').click()
        }
        await load(page,'bookmark'+width)
        await checkLogoutConfirmation(page,width,'S-02 ログアウト確認',calls)
        const detail=page.getByRole('dialog',{name:'落とし物の詳細'})
        const qr=page.getByRole('dialog',{name:'本人確認用QRコード'})
        async function qrRoundTrip(){
          await button(detail,qrLabel).click()
          const image=qr.getByRole('img',{name:'本人確認用QRコード'})
          await visible(image)
          assert.match(await image.getAttribute('src'),/^data:image\/png/)
          await button(qr,'閉じる').click()
          await visible(button(detail,qrLabel))
        }
        await open(page,101).click()
        await visible(button(detail,bookmarkLabel))
        const actions=await measure(detail.locator('.lf-item-detail__actions button'))
        checkButtons(actions)
        if(reference){
          const sizes=values=>values.map(({width,height,font,padding,gap})=>({width,height,font,padding,gap}))
          measurements.push({screen:'S-02 公開詳細',actions})
          assert.deepEqual(sizes(actions),sizes(reference))
        }
        await qrRoundTrip()
        await button(detail,bookmarkLabel).click()
        await visible(button(detail,removeLabel))
        await button(detail,closeLabel).click()
        await open(page,101).click()
        await button(detail,removeLabel).click()
        await visible(button(detail,bookmarkLabel))
        await button(detail,closeLabel).click()
        await open(page,101).click()
        await visible(button(detail,bookmarkLabel))
        await button(detail,closeLabel).click()
        const before=calls.length
        await open(page,9001).click()
        await visible(button(detail,removeLabel))
        await qrRoundTrip()
        await button(detail,removeLabel).click()
        await visible(detail.getByText('非公開の拾得物は新しくブックマークに登録できません。'))
        await button(detail,closeLabel).click()
        await open(page,9001).click()
        await visible(detail.getByText('非公開の拾得物は新しくブックマークに登録できません。'))
        assert.equal(await button(detail,bookmarkLabel).count(),0)
        await button(detail,closeLabel).click()
        const privateCalls=calls.slice(before)
        assert.equal(counts(privateCalls,'DELETE',/^\/api\/bookmarks\/9001$/),1)
        assert(counts(privateCalls,'GET',/^\/api\/students\/me$/)>=1)
        assert.equal(privateCalls.filter(c=>/^\/api\/(found-items|images)\//.test(c.path)||(c.type==='image'&&!c.path.startsWith('/src/components/items/assets/'))).length,0)
        assert.equal(counts(calls,'POST',/^\/api\/bookmarks$/),1)
        assert.equal(counts(calls,'DELETE',/^\/api\/bookmarks\/1501$/),1)
      })
      await check(width+' 登録画面・編集画面往復と内部ID',async()=>{
        await load(page,'close'+width)
        const before = calls.filter(c=>/^(POST|PUT|PATCH|DELETE)$/.test(c.method)).length
        await page.getByRole('link',{name:/遺失物を登録する/}).click()
        await page.waitForURL('**/register?*'); await visible(page.getByRole('heading',{name:'遺失物登録',exact:true}))
        await page.getByRole('link',{name:'戻る',exact:true}).click()
        const reports=page.locator('.s02-report')
        await reports.nth(1).click()
        await page.getByRole('link',{name:'編集する'}).click()
        await page.waitForURL('**/3/edit?*')
        await visible(page.getByRole('heading',{name:'遺失物情報変更',exact:true}))
        await visible(page.getByLabel('特徴',{exact:true}))
        assert.equal(await page.getByLabel('特徴',{exact:true}).inputValue(),'確認用メモ 3')
        await page.getByRole('button',{name:'戻る',exact:true}).click()
        await visible(page.getByText('確認用メモ 3',{exact:true}))
        assert.equal(calls.filter(c=>/^(POST|PUT|PATCH|DELETE)$/.test(c.method)).length,before)
        assert.deepEqual(errors,[])
        // The shared layout loads Noto Sans JP separately from the local mock API and app assets.
        assert(calls.every(call=>call.origin===origin
          || (call.origin==='https://fonts.googleapis.com' && call.type==='stylesheet')
          || (call.origin==='https://fonts.gstatic.com' && call.type==='font')))
      })
      await check(width+' S-05 再開キャンセル・確定・同じ遺失物に復帰',async()=>{
        const writes=()=>counts(calls,'PATCH',/\/reopen$/)
        await page.getByRole('link',{name:'終了済み',exact:true}).click()
        await page.locator('.s02-report').first().click()
        assert.equal(await page.locator('.s02-report time').count(),0)
        await visible(page.getByText('確認用メモ 1',{exact:true}))
        await checkLogoutConfirmation(page,width,'S-05 ログアウト確認',calls)
        const reopen=button(page,'捜索を再開する')
        await visible(reopen)
        if(width===768 || width===1024)await page.screenshot({path:evidence+'/s05-tablet-'+width+'.png',fullPage:true})
        await reopen.click()
        const dialog=page.getByRole('dialog',{name:'捜索を再開しますか？'})
        await verifyConfirmationHasNoClose(page,dialog)
        const actions=await measure(dialog.locator('.lf-modal__actions button'))
        checkConfirmationButtons(actions,width)
        if(width===768){
          measurements.push({screen:'S-05 捜索再開',actions})
          const ending=measurements.find(row=>row.screen==='S-02 捜索終了')
          assert.deepEqual(actions.map(action=>action.width),ending.actions.map(action=>action.width))
          const palette=await dialog.evaluate(element=>{
            const colors=node=>{
              const style=getComputedStyle(node)
              return [style.backgroundColor,style.color,style.borderTopColor]
            }
            return {
              background:getComputedStyle(element).backgroundColor,
              heading:getComputedStyle(element.querySelector('.lf-modal__title')).color,
              body:getComputedStyle(element.querySelector('.s02-description')).color,
              buttons:[...element.querySelectorAll('.lf-modal__actions button')].map(colors),
              backdrop:getComputedStyle(element,'::backdrop').backgroundColor,
            }
          })
          assert.deepEqual(palette,{
            background:'rgb(255, 255, 255)',heading:'rgb(0, 0, 0)',body:'rgb(103, 103, 103)',
            buttons:[
              ['rgb(255, 255, 255)','rgb(0, 0, 0)','rgb(103, 103, 103)'],
              ['rgb(43, 108, 176)','rgb(255, 255, 255)','rgb(103, 103, 103)'],
            ],
            backdrop:'rgba(0, 0, 0, 0.5)',
          })
          await page.screenshot({path:evidence+'/s05-reopen-confirm-768.png'})
        }
        await dialog.getByRole('button',{name:'キャンセル',exact:true}).click()
        await dialog.waitFor({state:'hidden'})
        assert.equal(writes(),0)
        await visible(page.getByText('確認用メモ 1',{exact:true}))
        await reopen.click()
        await dialog.getByRole('button',{name:'捜索を再開する',exact:true}).evaluate(el=>{el.click();el.click()})
        await page.waitForURL(url=>url.pathname===base)
        await verifyToast(page,'捜索を再開しました')
        await visible(page.getByText('確認用メモ 1',{exact:true}))
        assert.equal(writes(),1)
        assert(calls.some(call=>call.method==='PATCH'&&call.path==='/api/loss-reports/1/reopen'))
        await page.getByRole('link',{name:'終了済み',exact:true}).click()
        await visible(page.getByText('終了済みの遺失物はありません',{exact:true}))
      })
    }finally{
      requests.push({width,calls})
      await context.close()
    }
  }
  for (const width of widths.filter(width => width <= 600)) {
    const { context, page, calls, errors } = await fixture(width, true)
    const list = page.getByRole('region', { name: '遺失物一覧' })
    const report = id => page.locator('.s02-report[data-report-id="' + id + '"]')
    const back = button(page, '一覧へ戻る')
    const summary = page.getByRole('region', { name: '選択中の遺失物' })
    const candidates = page.getByRole('region', { name: '近い拾得物' })
    const memoOpen = button(page, '自分用メモを開く')
    const memoClose = button(page, '自分用メモを閉じる')
    const candidateReads = () => counts(calls, 'GET', /\/similar-items$/)
    const detailReads = () => counts(calls, 'GET', /^\/api\/loss-reports\/\d+$/)
    try {
      await check(width + 'px S-02 一覧・詳細・メモ・候補・戻る位置', async () => {
        await load(page, 'mobile-layout-' + width)
        await visible(report(1))
        assert.equal(await back.count(), 0)
        assert.equal(detailReads(), 0)
        assert.equal(candidateReads(), 0)
        await geometry(page)
        await page.screenshot({ path: evidence + '/s02-mobile-list-' + width + '.png' })
        await checkMobileHelp(page)
        await report(1).tap()
        await visible(back)
        assert.equal(await list.isVisible(), false)
        await visible(candidates)
        await visible(open(page, 101))
        assert.equal(await cards(page).count(), 3)
        assert.equal(await summary.getByText('確認用メモ 1', { exact: true }).isVisible(), false)
        assert.equal(await memoOpen.getAttribute('aria-expanded'), 'false')
        const photo = await cards(page).first().boundingBox()
        const adjacent = await cards(page).nth(1).boundingBox()
        assert(photo && adjacent && photo.y === adjacent.y && photo.x + photo.width < adjacent.x)
        await geometry(page)
        await page.screenshot({ path: evidence + '/s02-mobile-details-' + width + '.png', fullPage: true })
        await memoOpen.tap()
        await visible(summary.getByText('確認用メモ 1', { exact: true }))
        await page.screenshot({ path: evidence + '/s02-mobile-memo-' + width + '.png', fullPage: true })
        await memoClose.tap()
        assert.equal(await summary.getByText('確認用メモ 1', { exact: true }).isVisible(), false)
        await open(page, 9001).tap()
        const modal = page.getByRole('dialog', { name: '落とし物の詳細' })
        await visible(modal)
        await modal.getByRole('button', { name: /閉じる/ }).tap()
        await back.tap()
        await visible(list)

        await page.setViewportSize({ width, height: 640 })
        await button(page, '次のページ').tap()
        await visible(report(15))
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const previous = await page.evaluate(() => scrollY)
        assert(previous > 0)
        const before = counts(calls, 'GET', /^\/api\/loss-reports\?/)
        await report(15).tap()
        await visible(back)
        await memoOpen.tap()
        await visible(summary.getByText('確認用メモ 15', { exact: true }))
        await back.tap()
        await visible(report(15))
        assert(Math.abs(await page.evaluate(() => scrollY) - previous) <= 1)
        assert(await report(15).evaluate(card => document.activeElement === card))
        assert.equal(counts(calls, 'GET', /^\/api\/loss-reports\?/), before)
        await button(page, '前のページ').tap()
        await visible(report(1))
        await page.setViewportSize({ width, height: 900 })
      })
      await check(width + 'px 捜索終了・S-05 詳細に候補なし・捜索再開', async () => {
        await report(1).tap()
        await visible(memoOpen)
        await page.getByRole('link', { name: '編集する', exact: true }).tap()
        await page.waitForURL('**/1/edit?*')
        await visible(page.getByLabel('特徴', { exact: true }))
        await button(page, '戻る').tap()
        await visible(back)
        await memoOpen.tap()
        await visible(summary.getByText('確認用メモ 1', { exact: true }))
        const close = button(page, '捜索を終了する')
        await close.tap()
        const ending = page.getByRole('dialog', { name: closeTitle })
        await verifyConfirmationHasNoClose(page, ending)
        checkConfirmationButtons(await measure(ending.locator('.lf-modal__actions button')), width)
        await checkReasonColors(ending)
        await checkMobileActionOrder(page, ending, '捜索を終了する')
        await button(ending, 'キャンセル').tap()
        await visible(close)
        await close.tap()
        await ending.getByRole('radio').first().check()
        await button(ending, '捜索を終了する').tap()
        await verifyToast(page, '捜索を終了しました')
        await visible(list)
        assert.equal(await report(1).count(), 0)
        assert.equal(counts(calls, 'PATCH', /\/1\/close$/), 1)
        await page.getByRole('link', { name: '終了済み', exact: true }).tap()
        await visible(report(1).getByText('捜索済み', { exact: true }))
        await checkMobileHelp(page)
        await geometry(page)
        await page.screenshot({ path: evidence + '/s05-mobile-list-' + width + '.png' })
        const beforeCandidates = candidateReads()
        const beforeDetails = detailReads()
        await report(1).tap()
        await visible(memoOpen)
        assert(detailReads() > beforeDetails)
        assert.equal(candidateReads(), beforeCandidates)
        assert.equal(await candidates.count(), 0)
        assert.equal(await page.getByText('類似候補はありません').count(), 0)
        await back.tap()
        await visible(report(1))
        await report(1).tap()
        const reopen = button(page, '捜索を再開する')
        await visible(reopen)
        await memoOpen.tap()
        await visible(summary.getByText('確認用メモ 1', { exact: true }))
        await geometry(page)
        await page.screenshot({ path: evidence + '/s05-mobile-details-' + width + '.png' })
        await reopen.tap()
        const starting = page.getByRole('dialog', { name: '捜索を再開しますか？' })
        await verifyConfirmationHasNoClose(page, starting)
        checkConfirmationButtons(await measure(starting.locator('.lf-modal__actions button')), width)
        await checkMobileActionOrder(page, starting, '捜索を再開する')
        await button(starting, 'キャンセル').tap()
        await visible(reopen)
        await reopen.tap()
        await button(starting, '捜索を再開する').tap()
        await page.waitForURL(url => url.pathname === base)
        await verifyToast(page, '捜索を再開しました')
        await visible(report(1))
        assert.equal(counts(calls, 'PATCH', /\/1\/reopen$/), 1)
        assert.equal(candidateReads(), beforeCandidates)
        assert.deepEqual(errors, [])
      })
      await check(width + 'px S-02 候補除外の配置・Tab順・キャンセル・確定', async () => {
        await load(page, 'mobile-exclude-actions-' + width)
        await report(1).tap()
        await visible(open(page, 101))
        const dialog = page.getByRole('dialog', { name: /候補から外しますか/ })
        const remove = exclude(page, 101)
        const writes = () => counts(calls, 'DELETE', /similar-items/)
        const previous = writes()
        await remove.tap()
        await visible(dialog)
        await checkMobileActionOrder(page, dialog, '除外する')
        checkConfirmationButtons(await measure(dialog.locator('.lf-modal__actions button')), width)
        await page.screenshot({ path: evidence + '/s02-exclude-confirm-' + width + '.png' })
        await button(dialog, 'キャンセル').tap()
        await dialog.waitFor({ state: 'hidden' })
        assert.equal(writes(), previous)
        await visible(open(page, 101))
        await remove.tap()
        await button(dialog, '除外する').tap()
        await verifyToast(page, '候補から除外しました')
        await open(page, 101).waitFor({ state: 'hidden' })
        assert.equal(writes(), previous + 1)
      })
    } finally {
      requests.push({ width, calls })
      await context.close()
    }
  }
  if(!group || group === 'errors'){
  const {context,page,calls,errors}=await fixture(768)
  try{
    const reopenLabel='捜索を再開する'
    const conflictUrl=name=>origin+base+'/closed?scenario=reopen-not-found:'+name+'-'+runId
    const openReopen=async (tab,id)=>{
      await tab.locator('.s02-report').filter({hasText:id===1?'マウス':'折りたたみ傘'}).click()
      await visible(tab.getByText('確認用メモ '+id,{exact:true}))
      await button(tab,reopenLabel).click()
      return tab.getByRole('dialog',{name:'捜索を再開しますか？'})
    }
    const submitReopen=async (tab,dialog,id,status)=>{
      const response=tab.waitForResponse(r=>new URL(r.url()).pathname==='/api/loss-reports/'+id+'/reopen'&&r.request().method()==='PATCH')
      await button(dialog,reopenLabel).click()
      assert.equal((await response).status(),status)
    }
    const waitForClosedList=()=>page.waitForResponse(r=>{
      const url=new URL(r.url())
      return url.pathname==='/api/loss-reports'&&url.searchParams.get('status')==='捜索終了'&&r.ok()
    })
    await check('S-05 API-19 404後に傘へ自動切り替え',async()=>{
      await page.goto(conflictUrl('404'))
      const dialog=await openReopen(page,1)
      await visible(dialog.getByText('対象の遺失物：電子機器／マウス／黒',{exact:true}))
      const refreshed=waitForClosedList()
      await submitReopen(page,dialog,1,404)
      const result=await (await refreshed).json()
      assert.deepEqual(result.items.map(item=>item.reportId),[2])
      await visible(page.getByRole('alert').filter({hasText:'対象の遺失物が見つからない'}))
      await checkReportSelection(page,2)
      assert.equal(await page.locator('.s02-report').count(),1)
      assert.equal(await page.locator('.s02-report').filter({hasText:'マウス'}).count(),0)
      await dialog.waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).pathname,base+'/closed')
    })
    await check('S-05 最後の1件のAPI-19 404後に0件・古い詳細なし',async()=>{
      const url=conflictUrl('404-last')
      await page.goto(url)
      await submitReopen(page,await openReopen(page,2),2,204)
      await page.waitForURL(u=>u.pathname===base)
      await page.goto(url)
      const dialog=await openReopen(page,1)
      const refreshed=waitForClosedList()
      await submitReopen(page,dialog,1,404)
      assert.equal((await (await refreshed).json()).totalElements,0)
      await visible(page.getByText('終了済みの遺失物はありません',{exact:true}))
      assert.equal(await page.locator('.s02-selected,.s02-report').count(),0)
      assert.equal(await button(page,reopenLabel).count(),0)
    })
    await check('S-05 別タブで先に再開した後の409で一覧・選択・詳細を同期',async()=>{
      const url=conflictUrl('409')
      await page.goto(url)
      const dialog=await openReopen(page,2)
      await visible(dialog.getByText('対象の遺失物：傘／折りたたみ傘／青',{exact:true}))
      const other=await context.newPage()
      try{
        await other.goto(url)
        await submitReopen(other,await openReopen(other,2),2,204)
        await other.waitForURL(u=>u.pathname===base)
      }finally{await other.close()}
      const refreshed=waitForClosedList()
      await submitReopen(page,dialog,2,409)
      assert.deepEqual((await (await refreshed).json()).items.map(item=>item.reportId),[1])
      await visible(page.getByRole('alert').filter({hasText:'すでに捜索中か'}))
      await checkReportSelection(page,1)
      assert.equal(await page.locator('.s02-report').count(),1)
      await dialog.waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).pathname,base+'/closed')
    })
    await check('S-02 最後の候補除外で件数とバッジ色を更新',async()=>{
      await load(page,'badge-review')
      const notebook=page.locator('.s02-report').filter({hasText:'文房具 / ノート'}).first()
      await notebook.click()
      await visible(open(page,101))
      const badge=notebook.locator('.s02-badge')
      const palette=()=>badge.evaluate(el=>{const style=getComputedStyle(el);return [style.backgroundColor,style.color,style.fontWeight]})
      assert.equal(await badge.innerText(),'候補1件')
      assert.deepEqual(await palette(),['rgb(235, 248, 255)','rgb(44, 82, 130)','700'])
      await exclude(page,101).click()
      await button(page.getByRole('dialog'),'除外する').click()
      await visible(notebook.getByText('候補0件',{exact:true}))
      assert.deepEqual((await palette()).slice(0,2),['rgb(240, 240, 240)','rgb(103, 103, 103)'])
    })
    await check('S-05 再開対象の分類・色の表示と選択変更後の送信ID',async()=>{
      await page.route('**/api/loss-reports?*',async route=>{
        const response=await route.fetch()
        const data=await response.json()
        const items=data.items.map(item=>item.reportId===2
          ? {...item,subcategory:null,colors:[]}
          : {...item,colors:['黒','白']})
        await route.fulfill({response,json:{...data,items}})
      })
      try{
        await page.goto(conflictUrl('target'))
        const first=await openReopen(page,1)
        await visible(first.getByText('対象の遺失物：電子機器／マウス／黒、白',{exact:true}))
        await button(first,'キャンセル').click()
        await page.locator('.s02-report').filter({hasText:'傘'}).click()
        await visible(page.getByText('確認用メモ 2',{exact:true}))
        await button(page,reopenLabel).click()
        const second=page.getByRole('dialog',{name:'捜索を再開しますか？'})
        await visible(second.getByText('対象の遺失物：傘',{exact:true}))
        await submitReopen(page,second,2,204)
        await page.waitForURL(u=>u.pathname===base)
      }finally{await page.unroute('**/api/loss-reports?*')}
    })
    await check('S-05 404後の一覧取得失敗・手動再取得で理由を消去',async()=>{
      await page.goto(conflictUrl('404-retry'))
      const dialog=await openReopen(page,1)
      await page.route('**/api/loss-reports?*',route=>route.abort('failed'),{times:1})
      await submitReopen(page,dialog,1,404)
      const reason=page.getByRole('alert').filter({hasText:'対象の遺失物が見つからない'})
      await visible(reason)
      await button(page,'一覧を再取得').click()
      await checkReportSelection(page,2)
      assert.equal(await reason.count(),0)
    })
    for(const nextAction of ['選択','ページ変更']){
      await check('S-05 409の理由を自動同期後も保持し、次の'+nextAction+'で消去',async()=>{
        const url=origin+base+'/closed?scenario=review-409-'+encodeURIComponent(nextAction)+'-'+runId
        const csrf=await (await page.request.get(origin+'/api/auth/csrf')).json()
        const headers={referer:url,[csrf.headerName]:csrf.token}
        const responses=await Promise.all(Array.from({length:15},(_,i)=>
          page.request.patch(origin+'/api/loss-reports/'+(i+1)+'/close',{headers,data:{closureReasonId:1}})))
        assert(responses.every(response=>response.status()===204))
        await page.goto(url)
        await page.locator('.s02-report').nth(1).click()
        await visible(page.getByText('確認用メモ 2',{exact:true}))
        await button(page,reopenLabel).click()
        const dialog=page.getByRole('dialog',{name:'捜索を再開しますか？'})
        assert.equal((await page.request.patch(origin+'/api/loss-reports/2/reopen',{headers})).status(),204)
        const refreshed=waitForClosedList()
        await submitReopen(page,dialog,2,409)
        const rows=(await (await refreshed).json()).items
        assert.deepEqual(rows.slice(0,2).map(item=>item.reportId),[1,3])
        await checkReportSelection(page,1)
        const reason=page.getByRole('alert').filter({hasText:'すでに捜索中か'})
        await visible(reason)
        if(nextAction==='選択'){
          await page.locator('.s02-report').nth(1).click()
          await checkReportSelection(page,3)
        }else{
          await button(page,'次のページ').click()
          await checkReportSelection(page,14)
        }
        assert.equal(await reason.count(),0)
      })
    }
    for(const [failure,message] of [['network','サーバーに接続できません'],['500','サーバーでエラーが発生しました']]){
      await check('S-05 再開'+failure+'は対象を保持し、同じダイアログで再試行できる',async()=>{
        await page.goto(conflictUrl(failure))
        const dialog=await openReopen(page,2)
        const listRequests=()=>counts(calls,'GET',/^\/api\/loss-reports\?/)
        const before=listRequests()
        await page.route('**/api/loss-reports/2/reopen',route=>failure==='network'
          ?route.abort('failed')
          :route.fulfill({status:500,headers:{'X-S01-Mock':'development-only'},json:{code:'INTERNAL_SERVER_ERROR'}}),{times:1})
        await button(dialog,reopenLabel).click()
        await visible(dialog.getByRole('alert').filter({hasText:message}))
        assert.equal(new URL(page.url()).pathname,base+'/closed')
        assert.equal(await page.locator('.s02-report').count(),2)
        await checkReportSelection(page,2)
        assert.equal(listRequests(),before)
        await submitReopen(page,dialog,2,204)
        await page.waitForURL(u=>u.pathname===base)
        await verifyToast(page,'捜索を再開しました')
      })
    }
    for(const [scenario,retry] of [['list-error','一覧を再取得'],['detail-error','詳細を再取得'],['candidate-error','詳細を再取得']]){
      await check(scenario+' エラー表示と再試行',async()=>{
        await load(page,scenario)
        await visible(page.getByRole('alert'))
        const before=calls.length
        await button(page,retry).click()
        await visible(page.getByRole('alert'))
        assert(calls.slice(before).some(c=>c.path.startsWith('/api/loss-reports')))
      })
    }
    await check('読み込み表示',async()=>{
      const loading=page.waitForResponse(response=>response.url().includes('/api/loss-reports?'))
      await load(page,'slow')
      await visible(page.locator('.s02-sidebar [role=status]'))
      await loading
      await visible(page.locator('.s02-report').first())
    })
    await check('登録0件',async()=>{
      await load(page,'empty');await visible(page.getByText('捜索中の遺失物はありません',{exact:true}))
      assert.equal(await page.getByText('類似候補はありません',{exact:true}).count(),0)
    })
    await check('除外失敗でカード・件数が維持される',async()=>{
      await load(page,'exclude-error');await exclude(page,101).click()
      await button(page,'除外する').click();await visible(page.getByRole('dialog').getByRole('alert'))
      await button(page,'キャンセル').click()
      assert.equal(await cards(page).count(),3);await visible(page.getByText('近い拾得物 3件',{exact:true}))
    })
    await check('終了失敗で捜索中の件数が維持される',async()=>{
      await load(page,'close-error');await button(page,'捜索を終了する').click()
      const dialog=page.getByRole('dialog',{name:closeTitle})
      await dialog.getByRole('radio').first().check()
      await dialog.getByRole('button',{name:'捜索を終了する'}).click();await visible(dialog.getByRole('alert'))
      await button(page,'キャンセル').click()
      await visible(page.getByRole('link',{name:'捜索中 15',exact:true}))
    })
    await check('最後の1件を終了すると登録0件へ切替',async()=>{
      await load(page,'single');await button(page,'捜索を終了する').click()
      const dialog=page.getByRole('dialog',{name:closeTitle})
      await dialog.getByRole('radio').first().check()
      await dialog.getByRole('button',{name:'捜索を終了する'}).click()
      await visible(page.getByText('捜索中の遺失物はありません',{exact:true}))
      await verifyToast(page,'捜索を終了しました')
    })
    await check('共通ナビ S-01・S-06・S-07、ログアウト→AUTH-01',async()=>{
      await page.setViewportSize({width:390,height:900})
      await load(page,'default')
      for(const [label,path] of [['落とし物検索','/student/items'],['ブックマーク閲覧','/student/bookmarks'],['落とし物の受け取り方','/student/guide']]){
        await button(page,'メニューを開く').click()
        await page.getByRole('link',{name:label,exact:true}).filter({visible:true}).click()
        await page.waitForURL(origin+path)
      }
      await page.goto(origin+base)
      await button(page,'メニューを開く').click()
      await page.getByRole('button',{name:'ログアウト',exact:true}).filter({visible:true}).click()
      await page.getByRole('dialog').getByRole('button',{name:'ログアウト',exact:true}).click()
      await page.waitForURL(origin+'/login')
      assert(calls.some(c=>c.path==='/api/auth/logout'&&c.method==='POST'))
    })
    await check('セッション失効401→AUTH-01',async()=>{
      if(!page.url().endsWith('/login'))await page.goto(origin+'/login')
      await page.getByLabel('学籍番号',{exact:true}).fill('demo01')
      await page.getByLabel('パスワード',{exact:true}).fill('demo')
      await page.getByRole('button',{name:'学生としてログイン',exact:true}).click()
      await page.waitForURL(origin+'/student/items')
      await page.goto(origin+base+'?scenario=auth:'+runId)
      await page.waitForURL(origin+'/login')
      assert.deepEqual(errors,[])
    })
  }finally{requests.push({width:768,calls});await context.close()}
  }
}finally{
  await browser.close()
  await writeFile(evidence+'/results'+(group ? '-'+group : '')+'.json',JSON.stringify(results,null,2))
  if(measurements.length)await writeFile(evidence+'/measurements-actions.json',JSON.stringify(measurements,null,2))
  await writeFile(evidence+'/network'+(group ? '-'+group : '')+'.json',JSON.stringify(requests,null,2))
}
console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length}))
if (results.some(r=>!r.pass)) process.exitCode=1