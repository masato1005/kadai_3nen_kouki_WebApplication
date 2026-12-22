import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

// Use an existing development tool; do not add a production UI dependency.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'form-controls-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) })
const results = [], measurements = [], calls = [], errors = []
async function check(name, operation) {
  try { await operation(); results.push({ name, pass: true }) }
  catch (error) { results.push({ name, pass: false, error: error.stack }); throw error }
}
async function active(page, locator) {
  assert.equal(await locator.evaluate(element => element === document.activeElement), true)
}
try {
  const context = await browser.newContext({ serviceWorkers: 'block', colorScheme: 'light' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || url.pathname.startsWith('/api/')) {
      calls.push(url.origin + url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({ width, height })
    await page.goto(origin + '/ui-preview')
    await page.locator('[data-form-theme="admin"]').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await check(`layout ${width}x${height}: no overflow, two themes, unique IDs`, async () => {
      assert.equal(await page.locator('[data-form-theme]').count(), 2)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      const overflow = await page.locator('.form-preview .lf-form-control, .form-preview .lf-form-field, .form-preview .lf-error-message').evaluateAll(elements => elements.filter(element => {
        const rect = element.getBoundingClientRect(), parent = element.parentElement.getBoundingClientRect()
        return rect.width <= 0 || rect.x < -1 || rect.right > innerWidth + 1 || rect.right > parent.right + 1
      }).map(element => element.id || element.className))
      assert.deepEqual(overflow, [])
      const ids = await page.locator('.form-preview [id]').evaluateAll(elements => elements.map(element => element.id))
      assert.equal(ids.length, new Set(ids).size)
      for (const theme of ['student', 'admin']) {
        const panel = page.locator(`[data-form-theme="${theme}"]`)
        assert.equal(await panel.locator('textarea').count(), 6)
        const error = panel.locator(`#${theme}-form-textarea-error-error`)
        assert(await error.evaluate(element => element.scrollWidth <= element.clientWidth))
        await panel.screenshot({ path: path.join(evidence, `${theme}-${width}x${height}.png`) })
      }
    })
    if (width === 1920) {
      // Independently measured Figma node bounds. AUTO line-height is not asserted as a design value.
      const golden = [
        ['10463:5447',400,40,4,14,'rgb(164, 164, 164)'],
        ['10463:4255',535,66,12,20,'rgb(103, 103, 103)'],
        ['10483:15611',597,74,12,20,'rgb(103, 103, 103)'],
        ['10463:4213',364,66,12,20,'rgb(103, 103, 103)'],
        ['10463:4875',1024,98,12,20,'rgb(103, 103, 103)'],
        ['10463:4211',50,29,20,16,'rgb(229, 62, 62)'],
        ['10463:4208',364,103], ['10463:5442',400,75],
      ]
      await check('Figma reference geometry, font size, radius, borders, local assets', async () => {
        for (const [node,w,h,r,font,border] of golden) {
          const control = page.locator(`[data-form-node="${node}"]`)
          const actual = await control.evaluate(element => {
            const rect=element.getBoundingClientRect(), css=getComputedStyle(element)
            return { width:rect.width,height:rect.height,radius:parseFloat(css.borderRadius),font:parseFloat(css.fontSize),border:css.borderTopColor,borderWidth:css.borderTopWidth,shadow:css.boxShadow,padding:css.padding,fontFamily:css.fontFamily }
          })
          measurements.push({ node, ...actual })
          assert(Math.abs(actual.width-w)<1, `${node} width ${actual.width}`)
          assert(Math.abs(actual.height-h)<1, `${node} height ${actual.height}`)
          if (r !== undefined) {
            assert.equal(actual.radius,r); assert.equal(actual.font,font); assert.equal(actual.border,border)
            assert.equal(actual.borderWidth,'1px'); assert.equal(actual.shadow,'none')
          }
          await control.screenshot({ path:path.join(evidence,`reference-${node.replace(':','-')}.png`) })
        }
        for (const node of ['10483:15611','10463:4213']) {
          const asset=await page.locator(`[data-form-node="${node}"]`).evaluate(async element=>{
            const url=getComputedStyle(element).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1]
            if (!url) return null
            const image=new Image(); image.src=url
            await image.decode()
            return {url,width:image.naturalWidth,height:image.naturalHeight}
          })
          assert(asset && asset.width>0 && asset.height>0)
          assert(asset.url.startsWith('data:') || new URL(asset.url).origin===origin)
        }
      })
    }
    if (width === 768) await page.locator('.form-preview__references').screenshot({ path:path.join(evidence,'references-tablet.png') })
  }
  await page.setViewportSize({width:1440,height:900})
  for (const theme of ['student','admin']) {
    const panel=page.locator(`[data-form-theme="${theme}"]`)
    const input=name=>panel.locator(`#${theme}-form-${name}`)
    const output=name=>panel.locator(`[data-readout="${name}"]`)
    await check(`${theme}: controlled input/change/blur, uncontrolled rerender, native attributes`,async()=>{
      await input('controlled').fill('変更した日本語123')
      assert.equal(await output('text-length').textContent(),String('変更した日本語123'.length))
      await input('uncontrolled').fill('初期値からの変更')
      assert(Number(await output('blur').textContent())>=1)
      await input('toggle-error').click()
      assert.equal(await input('uncontrolled').inputValue(),'初期値からの変更')
      assert.equal(await input('controlled').getAttribute('name'),'sampleText')
      assert.equal(await input('controlled').getAttribute('maxlength'),'200')
      assert.equal(await input('controlled').getAttribute('autocomplete'),'off')
      assert.equal(await input('pin').inputValue(),'907428')
      for (const [attr,value] of [['type','password'],['inputmode','numeric'],['maxlength','6'],['minlength','6'],['pattern','[0-9]{6}']]) assert.equal(await input('pin').getAttribute(attr),value)
      await input('pin').fill('000123'); assert.equal(await input('pin').inputValue(),'000123')
      await input('pin').fill('00a123'); assert.equal(await input('pin').evaluate(element=>element.validity.patternMismatch),true)
      await input('pin').fill('907428'); assert.equal(await input('pin').evaluate(element=>element.checkValidity()),true)
      await input('number').focus(); await page.keyboard.press('ArrowUp')
      assert.equal(await input('number').inputValue(),'3')
    })
    await check(`${theme}: select value/label, uncontrolled, parent-managed cascade, keyboard`,async()=>{
      assert.equal(await input('select-empty').inputValue(),'')
      assert.equal(await input('select-selected').inputValue(),'stationery')
      assert.equal(await input('select-selected').locator('option:checked').textContent(),'文房具')
      await input('select-selected').selectOption('electronics')
      assert.equal(await input('subcategory').isDisabled(),true)
      await input('category').selectOption('stationery')
      await input('subcategory').selectOption('pen')
      assert.equal(await output('subcategory').textContent(),'pen')
      await input('category').selectOption('electronics')
      assert.equal(await input('subcategory').inputValue(),'')
      assert.deepEqual(await input('subcategory').locator('option').allTextContents(),['未選択','マウス','充電器'])
      await input('select-empty').focus(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
      assert.notEqual(await input('select-empty').inputValue(),'')
      await input('toggle-error').click()
      assert.equal(await input('select-selected').inputValue(),'electronics')
    })
    await check(`${theme}: textarea newlines, controlled/uncontrolled, rows/maxLength/ref`,async()=>{
      await input('textarea-controlled').fill('日本語の特徴です。\n2行目です。')
      assert.equal(await input('textarea-controlled').inputValue(),'日本語の特徴です。\n2行目です。')
      assert.equal(await input('textarea-controlled').getAttribute('rows'),'3')
      assert.equal(await input('textarea-controlled').getAttribute('maxlength'),'500')
      await input('textarea-long').fill('変更済み\n長い文章です。'.repeat(10))
      await input('toggle-error').click()
      assert((await input('textarea-long').inputValue()).includes('変更済み\n'))
      for (const [button,target,readout] of [['ref-input','controlled','input'],['ref-select','category','select'],['ref-textarea','textarea-controlled','textarea']]) {
        await input(button).click(); await active(page,input(target)); assert.equal(await output('focus').textContent(),readout)
      }
    })
    await check(`${theme}: FormField ID/label/describedBy, dynamic error notification/removal`,async()=>{
      const field=panel.locator('[data-dynamic-field]'), control=field.locator('input')
      const id=await control.getAttribute('id')
      assert.equal(await field.locator('label').getAttribute('for'),id)
      await field.locator('label').click(); await active(page,control)
      // Previous three toggles leave the error visible.
      assert.equal(await control.getAttribute('aria-invalid'),'true')
      let ids=(await control.getAttribute('aria-describedby')).split(' ')
      assert.deepEqual(ids,[`${theme}-form-shared-help`,`${id}-hint`,`${id}-error`])
      for (const target of ids) assert.equal(await page.locator(`[id="${target}"]`).count(),1)
      assert.equal(await field.locator('[role=alert]').getAttribute('aria-atomic'),'true')
      await input('toggle-error').click()
      assert.equal(await control.getAttribute('id'),id)
      assert.equal(await control.getAttribute('aria-invalid'),null)
      assert.equal(await field.locator('[role=alert]').count(),0)
      ids=(await control.getAttribute('aria-describedby')).split(' ')
      assert.deepEqual(ids,[`${theme}-form-shared-help`,`${id}-hint`])
      assert.equal(await input('empty-error').count(),0)
      assert.equal(await input('badge-only').evaluate(element=>element.required),false)
    })
    await check(`${theme}: disabled/read-only values, Tab skips disabled, real themed focus`,async()=>{
      for (const name of ['disabled','select-disabled','textarea-disabled']) assert.equal(await input(name).isDisabled(),true)
      const before=await input('disabled').inputValue()
      await input('focus').focus(); await page.keyboard.press('Tab'); await active(page,input('error'))
      await input('select-selected').focus(); await page.keyboard.press('Tab'); await active(page,input('select-error'))
      await input('textarea-long').focus(); await page.keyboard.press('Tab'); await active(page,input('textarea-error'))
      assert.equal(await input('disabled').inputValue(),before)
      await input('controlled').focus()
      const css=await input('controlled').evaluate(element=>({border:getComputedStyle(element).borderTopColor,shadow:getComputedStyle(element).boxShadow}))
      assert.equal(css.border,theme==='student'?'rgb(43, 108, 176)':'rgb(221, 107, 32)')
      assert.notEqual(css.shadow,'none')
      await input('controlled').screenshot({path:path.join(evidence,`${theme}-actual-focus.png`)})
    })
    await check(`${theme}: native required/invalid submission, label click, reset, valid submit`,async()=>{
      const form=panel.locator('[data-validation-form]')
      for (const name of ['required-input','required-select','required-textarea']) assert.equal(await input(name).evaluate(element=>element.required),true)
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
      await input('submit').click(); assert.equal(await output('submits').textContent(),'0')
      const label=panel.locator(`label[for="${theme}-form-required-input"]`)
      await label.click(); await active(page,input('required-input'))
      await page.keyboard.insertText('長い文字列を入力して最大文字数を超えないことを確認します。')
      assert.equal((await input('required-input').inputValue()).length,20)
      await input('required-input').fill('固定の場所')
      await input('required-select').selectOption('stationery')
      await input('required-textarea').fill('特徴\n2行目')
      assert.equal(await form.evaluate(element=>element.checkValidity()),true)
      await input('submit').focus(); await page.keyboard.press('Enter')
      assert.equal(await output('submits').textContent(),'1')
      await input('reset').click()
      for (const name of ['required-input','required-select','required-textarea']) assert.equal(await input(name).inputValue(),'')
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
    })
  }
  await check('preview makes no API/external requests and has no runtime/React errors',async()=>{
    assert.deepEqual(calls,[]); assert.deepEqual(errors,[])
  })
  await context.close()
  await check('coarse pointer retains at least 44px login input target',async()=>{
    const touch=await browser.newContext({viewport:{width:768,height:1024},hasTouch:true,serviceWorkers:'block'})
    await touch.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==origin || url.pathname.startsWith('/api/')) { calls.push(url.origin+url.pathname);return route.abort() }
      return route.continue()
    })
    const page=await touch.newPage()
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(origin+'/ui-preview')
    const input=page.locator('[data-form-node="10463:5447"]')
    await input.waitFor()
    assert(await input.evaluate(element=>element.getBoundingClientRect().height>=44))
    assert.deepEqual(calls,[]);assert.deepEqual(errors,[])
    await touch.close()
  })
} finally {
  await browser.close()
  await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,measurements,calls,errors},null,2))
  console.log(JSON.stringify({passed:results.filter(result=>result.pass).length,failed:results.filter(result=>!result.pass).length,evidence}))
}
