import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=new URL(process.env.UI_PREVIEW_URL||'http://127.0.0.1:5187').origin
const evidence=process.env.UI_EVIDENCE_DIR||await fs.mkdtemp(path.join(os.tmpdir(),'items-'))
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})})
const results=[],api=[],requests=[],errors=[]
async function check(name,action){try{await action();results.push({name,pass:true})}catch(error){results.push({name,pass:false,error:error.stack});throw error}}
async function context(options={}){
  const ctx=await browser.newContext({serviceWorkers:'block',...options})
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());requests.push(u.pathname+u.search)
    if(u.origin!==origin||u.pathname.startsWith('/api/')){api.push(u.href);return route.abort()}
    if(u.pathname==='/ui06-missing-fixture.png')return route.fulfill({status:404,contentType:'text/plain',body:'missing fixture'})
    return route.continue()})
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));return {ctx,page}
}
async function privateClean(page){
  assert(await page.evaluate(()=>!/(漏洩検出|private-secret|private-photo-should-not-load)/.test(document.documentElement.outerHTML)))
  assert(!requests.some(url=>/private-secret|private-photo-should-not-load/.test(url)))
}
try{
  const {ctx,page}=await context()
  for(const [width,height]of [[1920,1080],[1440,900],[1024,768],[768,1024]]){
    await page.setViewportSize({width,height});await page.goto(origin+'/ui-preview');await page.locator('[data-item-theme="admin"]').waitFor()
    const artwork=await page.evaluate(async()=>({
      'restricted.svg':(await import('/src/components/items/assets/restricted.svg?import')).default,
      'card-restricted.svg':(await import('/src/components/items/assets/card-restricted.svg?import')).default,
      'card-not-held.svg':(await import('/src/components/items/assets/card-not-held.svg?import')).default,
      'not-held.svg':(await import('/src/components/items/assets/not-held.svg?import')).default,
    }))
    await check(`layout ${width}x${height}: themes, 11 cards, search, long text, image states and no overflow`,async()=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      for(const theme of ['student','admin']){
        const section=page.locator(`[data-item-theme="${theme}"]`)
        assert.equal(await section.locator('[data-item-node]').count(),11)
        assert.equal(await section.locator('[data-detail-node]').count(),9)
        const search=section.locator('.lf-search-filter');await search.screenshot({path:path.join(evidence,`${theme}-search-${width}.png`)})
        for(const variant of ['student','bookmarks','admin']){
          await section.locator('.item-preview__toolbar').first().getByRole('button',{name:variant,exact:true}).click()
          assert(await search.evaluate(e=>e.scrollWidth<=e.clientWidth))
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          await search.screenshot({path:path.join(evidence,`${theme}-${variant}-search-${width}.png`)})
        }
        await section.locator('.item-preview__toolbar').first().getByRole('button',{name:'student',exact:true}).click()
        const regular=section.locator('[data-item-node="10463:1889"] .lf-item-card')
        await regular.screenshot({path:path.join(evidence,`${theme}-card-${width}.png`)})
        const geom=await regular.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {width:r.width,height:r.height,radius:s.borderRadius,border:s.borderTopColor}})
        if(width>1600)assert.equal(geom.width,380)
        else assert(geom.width>=280&&geom.width<=340,'compact cards fit their grid cell')
        assert.deepEqual({...geom,width:0},{width:0,height:width>1600?375:331,radius:'12px',border:'rgb(103, 103, 103)'})
        const svgSizes=await regular.locator('.lf-item-card__bookmark-bg,.lf-item-card__bookmark-icon,.lf-item-card__colors img').evaluateAll(nodes=>nodes.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})))
        assert.deepEqual(svgSizes,[{w:20,h:20},{w:width>1600?75:56,h:width>1600?75:56},{w:width>1600?64:48,h:width>1600?64:48}])
        const candidate=section.locator('[data-item-node="10463:1866"] .lf-item-card')
        const closeSizes=await candidate.locator('.lf-item-card__remove img').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().width))
        assert.equal(closeSizes[0],46);assert(Math.abs(closeSizes[1]-27.5355)<.1)
        for(const node of ['10463:1757','10463:1769','10463:1785','10463:1800','10463:1812','10463:1828','10463:1843']){
          const card=section.locator(`[data-item-node="${node}"] .lf-item-card`)
          assert.equal(await card.locator('.lf-item-card__classification,.lf-item-card__colors').count(),0)
          assert.equal(await card.locator('.lf-item-card__content > span').count(),1)
          assert.equal(await card.locator('.lf-item-image > img').count(),0)
          const image=card.locator('.lf-item-unavailable img'),expected=['10463:1757','10463:1769','10463:1785'].includes(node)?'card-not-held.svg':'card-restricted.svg'
          assert.equal(await image.getAttribute('src')===artwork[expected],true,'Restricted card uses its expected local artwork, including Vite inlined assets')
          const geometry=await card.evaluate(e=>{const card=e.getBoundingClientRect(),frame=e.querySelector('.lf-item-image').getBoundingClientRect(),art=e.querySelector('.lf-item-unavailable img').getBoundingClientRect();return {w:card.width,h:card.height,fw:frame.width,fh:frame.height,fy:frame.top-card.top,cx:art.x+art.width/2-frame.x-frame.width/2,cy:art.y+art.height/2-frame.y-frame.height/2}})
          if(width>1600)assert.equal(geometry.w,['10463:1769','10463:1812'].includes(node)?342:380)
          else assert(geometry.w<=(['10463:1769','10463:1812'].includes(node)?306:340)&&geometry.w>=234)
          assert.equal(geometry.h,width>1600?374:331);assert.equal(geometry.fh,width>1600?221:196);assert.equal(geometry.fy,1);assert.equal(geometry.fw,geometry.w-2)
          assert(Math.abs(geometry.cx)<1);const caption=card.locator('.lf-item-unavailable__caption');assert.match(await caption.textContent(),/^(非表示中|取扱終了)$/);assert((await image.boundingBox()).y+(await image.boundingBox()).height<=(await caption.boundingBox()).y)
          assert(!/年度|2026|カテゴリ/.test(await card.textContent()))
        }
        const comparison=section.locator('[data-availability-comparison]')
        const dimensions=await comparison.locator('.lf-item-card').evaluateAll(cards=>cards.map(e=>{const c=e.getBoundingClientRect(),f=e.querySelector('.lf-item-image').getBoundingClientRect();const n=e.querySelector('.lf-item-card__number'),nr=n.getBoundingClientRect(),s=getComputedStyle(n),padding=getComputedStyle(e.querySelector('.lf-item-card__content')).padding;return {w:c.width,h:c.height,fw:f.width,fh:f.height,y:f.top-c.top,top:c.top,number:{x:nr.left-c.left,y:nr.top-c.top,font:s.font,spacing:s.letterSpacing,color:s.color,padding}}}))
        assert.equal(dimensions.length,5)
        for(const [i,value] of dimensions.entries()){assert.equal(value.w,dimensions[0].w);assert.equal(value.h,width>1600?(i===0?375:374):331);assert.equal(value.fh,width>1600?(i===0?222:221):196);assert.equal(value.fw,value.w-2);assert.equal(value.y,1);assert.deepEqual({...value.number,y:0},{...dimensions[0].number,y:0});assert.equal(value.number.y,width>1600?(i===0?247:246):217)}
        assert.equal(dimensions[0].number.x,width>1600?25:21);assert.equal(dimensions[0].number.y,width>1600?247:217);assert.equal(dimensions[0].number.padding,width>1600?'24px':'20px')
        assert.equal(dimensions[0].top,dimensions[1].top)
        assert(dimensions[0].w<=380&&dimensions[0].w>=340)
        await comparison.screenshot({path:path.join(evidence,`${theme}-availability-${width}.png`)})
        await fs.writeFile(path.join(evidence,`${theme}-availability-${width}.json`),JSON.stringify(dimensions,null,2))
        for(const key of ['private','planned','returned','disposed']){
          const card=comparison.locator(`[data-availability-case="${key}"] .lf-item-card`)
          assert.equal(await card.locator('.lf-item-card__classification,.lf-item-card__colors,.lf-item-image > img').count(),0)
          assert.equal(await card.locator('.lf-item-unavailable img').getAttribute('src')===artwork[key==='private'?'card-restricted.svg':'card-not-held.svg'],true)
        }
        await section.locator('[data-detail-node="10463:1736"]').click()
        const dialog=page.locator('.lf-item-detail-modal[open]');await dialog.waitFor()
        assert.equal(await dialog.locator('.lf-item-detail__identity h3').evaluate(e=>getComputedStyle(e).fontSize),width>1600?'32px':'24px')
        assert.equal(await dialog.locator('.lf-item-detail__colors img').evaluate(e=>e.getBoundingClientRect().width),16)
        assert.equal(await dialog.locator('.lf-item-detail__colors').evaluate(e=>getComputedStyle(e).fontSize),width>1600?'24px':'18px')
        const rect=await dialog.boundingBox();assert(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height)
        await dialog.screenshot({path:path.join(evidence,`${theme}-detail-${width}.png`)})
        await page.keyboard.press('Escape');await privateClean(page)
      }
      assert.equal(await page.locator('[data-item-image="missing"] .lf-item-image img').count(),0)
      assert.equal(await page.locator('[data-item-image="error"] .lf-item-image img').count(),0)
      assert.equal(await page.locator('[data-item-image="loading"] .lf-loading').count(),2)
      assert.equal(await page.locator('[data-item-image="native-error"] .lf-item-image').filter({hasText:'写真を読み込めませんでした'}).count(),2)
    })
  }
  await page.setViewportSize({width:1440,height:900})
  for(const theme of ['student','admin']){
    const section=page.locator(`[data-item-theme="${theme}"]`)
    const search=section.locator('.lf-search-filter'),toolbar=section.locator('.item-preview__toolbar').first()
    const output=name=>section.locator(`[data-item-output="${name}"]`)
    const panelFor=async label=>{const trigger=search.getByRole('button',{name:label,exact:true});await trigger.click();const panel=page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);return {trigger,panel}}
    await check(`${theme}: category chip selection, shared cascade, multiple child/color selection, clear and callbacks`,async()=>{
      await toolbar.getByRole('button',{name:'student',exact:true}).click()
      await search.getByRole('button',{name:'電子機器',exact:true}).click()
      let {panel,trigger}=await panelFor('サブカテゴリ')
      await panel.locator('input[value="2"]').check();await panel.locator('input[value="3"]').check();await trigger.press('Escape')
      assert.deepEqual(JSON.parse(await output('conditions').textContent()).subcategoryIds,['2','3'])
      await search.getByRole('button',{name:'充電器',exact:true}).click()
      assert.deepEqual(JSON.parse(await output('conditions').textContent()).subcategoryIds,[])
      ;({panel,trigger}=await panelFor('サブカテゴリ'));assert.equal(await panel.locator('input[value="2"]').count(),0);await panel.locator('input[value="4"]').check();await trigger.press('Escape')
      ;({panel,trigger}=await panelFor('色'));for(const value of ['1','2','3','4'])await panel.locator(`input[value="${value}"]`).check();await trigger.press('Escape')
      assert.equal(JSON.parse(await output('conditions').textContent()).colorIds.length,4)
      await search.getByLabel('拾得物ナンバー検索',{exact:true}).fill('1100')
      await search.getByRole('button',{name:'検索',exact:true}).click()
      const snapshot=JSON.parse(await output('snapshot').textContent());assert.equal(snapshot.itemNo,'1100');assert.equal(snapshot.categoryId,'2')
      await search.getByRole('button',{name:'条件をクリア',exact:true}).click()
      const cleared=JSON.parse(await output('conditions').textContent());assert.equal(cleared.itemNo,'');assert.equal(cleared.categoryId,'');assert.deepEqual(cleared.colorIds,[])
      assert(await search.getByRole('button',{name:'サブカテゴリ',exact:true}).isDisabled())
    })
    await check(`${theme}: three layouts, admin location cascade, foundDay and no unsupported student fields`,async()=>{
      await toolbar.getByRole('button',{name:'admin',exact:true}).click()
      await search.getByLabel('号館',{exact:true}).selectOption('1');await search.getByLabel('階',{exact:true}).selectOption('1')
      await search.getByLabel('号館',{exact:true}).selectOption('2');assert.equal(await search.getByLabel('階',{exact:true}).inputValue(),'')
      await search.getByLabel('拾得日',{exact:true}).fill('2026-11-02')
      await search.getByLabel('ステータス',{exact:true}).selectOption('処分予定')
      await search.getByRole('button',{name:'検索',exact:true}).click()
      assert.equal(JSON.parse(await output('snapshot').textContent()).foundDay,'2026-11-02')
      await toolbar.getByRole('button',{name:'bookmarks',exact:true}).click()
      assert.equal(await search.getByLabel('拾得物ナンバー検索',{exact:true}).count(),0)
      assert.equal(await search.locator('input[type="date"],select').count(),0)
      await search.getByRole('button',{name:'検索',exact:true}).click();assert.equal(JSON.parse(await output('snapshot').textContent()).categoryId,'')
      await toolbar.getByRole('button',{name:'student',exact:true}).click()
    })
    await check(`${theme}: collapse retains conditions, keyboard chip, long label, zero results and search error`,async()=>{
      const chip=search.getByRole('button',{name:'電子機器',exact:true});await chip.focus();await page.keyboard.press('Space');assert.equal(await chip.getAttribute('aria-pressed'),'true')
      const toggle=search.getByRole('button',{name:'検索条件を折り畳む',exact:true});await toggle.click();assert.equal(await search.locator('.lf-search-filter__body').isVisible(),false)
      await search.getByRole('button',{name:'検索条件を展開',exact:true}).press('Enter');assert.equal(await chip.getAttribute('aria-pressed'),'true')
      await chip.press('Enter');assert.equal(await chip.getAttribute('aria-pressed'),'false')
      const long=section.getByRole('group',{name:'長いカテゴリ名の折り返し'});assert(await long.evaluate(e=>e.scrollWidth<=e.clientWidth))
      await toolbar.getByRole('button',{name:'検索結果0件を切替',exact:true}).click();assert.equal(await section.locator('[data-item-node]').count(),0);assert.match(await section.locator('.lf-item-grid-region').first().textContent(),/条件に一致する/)
      await toolbar.getByRole('button',{name:'検索結果0件を切替',exact:true}).click()
      await toolbar.getByRole('button',{name:'検索エラーを切替',exact:true}).click();assert.match(await search.getByRole('alert').textContent(),/検索条件を確認/);await toolbar.getByRole('button',{name:'検索エラーを切替',exact:true}).click()
    })
    await check(`${theme}: all 9 details, restricted DOM, year only in detail, no admin-preview personal actions`,async()=>{
      for(const node of ['10463:1567','10463:1589','10463:1610','10463:1631','10463:1652','10463:1670','10463:1693','10463:1713','10463:1736']){
        const opener=section.locator(`[data-detail-node="${node}"]`);await opener.click()
        const dialog=page.locator('.lf-item-detail-modal[open]');assert.match(await dialog.textContent(),/2026年度/)
        if(!['10463:1652','10463:1693','10463:1736'].includes(node)){
          assert.equal(await dialog.locator('.lf-item-image,img[src*="reference-placeholder"]').count(),0)
          assert(!/(カテゴリ|サブカテゴリ|漏洩検出|private-secret)/.test(await dialog.innerHTML()))
          assert.match(await dialog.textContent(),/貴重品・個人情報保護|取り扱いは終了しました/)
          assert.equal(await dialog.locator('.lf-item-detail__restricted img').evaluate(e=>e.getBoundingClientRect().width),['10463:1567','10463:1589','10463:1610'].includes(node)?160:162)
          assert.equal(await dialog.getByRole('button',{name:'QRコードを表示',exact:true}).count(),0)
        }
        if(['10463:1567','10463:1631','10463:1652'].includes(node))assert.equal(await dialog.getByRole('button').count(),2)
        await page.keyboard.press('Escape');assert(await opener.evaluate(e=>e===document.activeElement));await privateClean(page)
      }
    })
    await check(`${theme}: bookmark mouse/double-click prevention, details click, disabled/loading and candidate confirmation`,async()=>{
      const card=section.locator('[data-item-node="10463:1889"] .lf-item-card')
      const mark=card.getByRole('button',{name:/ブックマーク/});const before=Number(await output('operations').textContent())
      await mark.dblclick({delay:10});await page.waitForFunction(e=>document.querySelector(`[data-item-theme="${e}"] [data-item-node="10463:1889"] [aria-pressed]`)?.getAttribute('aria-pressed')==='true',theme)
      assert.equal(Number(await output('operations').textContent()),before+1)
      for(const state of ['disabled','loading'])assert(await section.locator(`[data-item-state="${state}"] button`).evaluateAll(nodes=>nodes.every(e=>e.disabled)))
      await card.getByRole('button',{name:/詳細を表示/}).click();await page.locator('.lf-item-detail-modal[open]').getByRole('button',{name:'ダイアログを閉じる',exact:true}).click()
      await section.locator('[data-item-node="10463:1866"] button.lf-item-card__remove').click()
      const confirm=page.locator('.lf-confirm-dialog[open]');await confirm.getByRole('button',{name:'キャンセル',exact:true}).click();assert.equal(await section.locator('[data-item-node="10463:1866"]').count(),1)
      await section.locator('[data-item-node="10463:1866"] button.lf-item-card__remove').click();await page.locator('.lf-confirm-dialog[open]').getByRole('button',{name:'実行する',exact:true}).click()
      assert.equal(await section.locator('[data-item-node="10463:1866"]').count(),0)
      await section.getByRole('button',{name:'カード見本を戻す',exact:true}).click()
    })
    await check(`${theme}: same mounted card/detail removes public DOM immediately on restricted state`,async()=>{
      const transition=section.locator('[data-item-transition]')
      await transition.locator('[data-transition-state="PUBLIC_HELD"]').click()
      await transition.getByRole('button',{name:/詳細を表示/}).click()
      const dialog=page.locator('.lf-item-detail-modal[open]')
      assert.equal(await dialog.locator('.lf-item-image').count(),1)
      await dialog.locator('[data-transition-state="PRIVATE_HELD"]').click()
      assert.equal(await dialog.locator('.lf-item-image,.lf-item-detail__colors').count(),0)
      assert.equal(await transition.locator('.lf-item-image > img,.lf-item-card__classification').count(),0)
      assert.equal(await transition.locator('.lf-item-unavailable').count(),1)
      await dialog.locator('[data-transition-state="NOT_HELD"]').click();assert.match(await dialog.textContent(),/取り扱いは終了しました/)
      await privateClean(page);await page.keyboard.press('Escape')
    })
    await check(`${theme}: detail photo missing/loading/error states do not mount an image URL`,async()=>{
      for(const state of ['missing','loading','error']){
        await section.locator(`[data-item-image="${state}"] button.lf-item-card__open`).click()
        const dialog=page.locator('.lf-item-detail-modal[open]')
        assert.equal(await dialog.locator('.lf-item-image > img').count(),0)
        assert.match(await dialog.locator('.lf-item-image').textContent(),state==='missing'?/写真はありません/:state==='loading'?/読み込み中/:/読み込めませんでした/)
        await page.keyboard.press('Escape')
      }
    })
    await check(`${theme}: comparison artwork opens restricted detail; related restricted callbacks still work`,async()=>{
      const comparison=section.locator('[data-availability-comparison]')
      for(const key of ['private','planned','returned','disposed']){
        const card=comparison.locator(`[data-availability-case="${key}"] .lf-item-card`)
        await card.scrollIntoViewIfNeeded();const rect=await card.locator('.lf-item-image').boundingBox();await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
        const dialog=page.locator('.lf-item-detail-modal[open]');await dialog.waitFor();assert.match(await dialog.textContent(),/2026年度/)
        const cardSrc=await card.locator('.lf-item-unavailable img').getAttribute('src')
        assert.equal(await dialog.locator('.lf-item-detail__restricted img').count(),1);assert.notEqual(await dialog.locator('.lf-item-detail__restricted img').getAttribute('src'),cardSrc)
        assert.match(await dialog.textContent(),/貴重品・個人情報保護|取り扱いは終了しました/);await page.keyboard.press('Escape')
      }
      const before=Number(await output('operations').textContent())
      const bookmarked=section.locator('[data-item-node="10463:1828"] .lf-item-card')
      await bookmarked.locator('.lf-item-card__bookmark').click();await page.waitForFunction(t=>!document.querySelector(`[data-item-theme="${t}"] [data-item-node="10463:1828"] .lf-item-card__bookmark`),theme)
      assert.equal(Number(await output('operations').textContent()),before+1)
      await section.getByRole('button',{name:'カード見本を戻す',exact:true}).click()
      await section.locator('[data-item-node="10463:1812"] .lf-item-card__remove').click()
      await page.locator('.lf-confirm-dialog[open]').getByRole('button',{name:'実行する',exact:true}).click()
      assert.equal(await section.locator('[data-item-node="10463:1812"]').count(),0)
      await section.getByRole('button',{name:'カード見本を戻す',exact:true}).click();await privateClean(page)
    })
  }
  await ctx.close()
  const {ctx:touchCtx,page:touch}=await context({viewport:{width:768,height:1024},isMobile:true,hasTouch:true})
  await touch.goto(origin+'/ui-preview');await touch.locator('[data-item-theme="admin"]').waitFor()
  await check('touch: category, real checkbox, card modal and restricted detail',async()=>{
    for(const theme of ['student','admin']){
      const section=touch.locator(`[data-item-theme="${theme}"]`),search=section.locator('.lf-search-filter')
      await search.getByRole('button',{name:'電子機器',exact:true}).tap()
      const trigger=search.getByRole('button',{name:'サブカテゴリ',exact:true});await trigger.tap();const panel=touch.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`)
      await panel.locator('input[value="2"]').tap();await trigger.tap()
      await section.locator('[data-item-node="10463:1889"] button.lf-item-card__open').tap();await touch.locator('.lf-item-detail-modal[open]').getByRole('button',{name:'ダイアログを閉じる',exact:true}).tap()
      await section.locator('[data-detail-node="10463:1713"]').tap();await privateClean(touch);await touch.locator('.lf-item-detail-modal[open]').getByRole('button',{name:'ダイアログを閉じる',exact:true}).tap()
    }
  })
  await touchCtx.close()
  await check('no API/external calls, no private image request, no page errors',async()=>{assert.deepEqual(api,[]);assert.deepEqual(errors,[]);assert(!requests.some(s=>/private-secret|private-photo-should-not-load/.test(s)))})
}finally{
  await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,api,errors,requests},null,2))
  await browser.close();console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,evidence}))
}
