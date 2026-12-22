import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'selection-controls-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) })
const results = [], calls = [], errors = [], assets = []
async function check(name, action) {
  try { await action(); results.push({ name, pass: true }) }
  catch(error) { results.push({ name, pass: false, error:error.stack }); throw error }
}
async function context(options={}) {
  const ctx=await browser.newContext({serviceWorkers:'block',colorScheme:'light',...options})
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin || url.pathname.startsWith('/api/')) {calls.push(url.origin+url.pathname);return route.abort()}
    return route.continue()
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  return {ctx,page}
}
async function active(locator) {assert(await locator.evaluate(element=>element===document.activeElement))}
try {
  const {ctx,page}=await context()
  for(const [width,height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({width,height})
    await page.goto(origin+'/ui-preview')
    await page.locator('[data-selection-theme="admin"]').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    await check(`layout ${width}x${height}: both themes, no overflow, unique IDs`,async()=>{
      assert.equal(await page.locator('[data-selection-theme]').count(),2)
      const previewText=await page.locator('.selection-preview').innerText()
      for(const sample of ['受け取り方法','窓口','その他'])assert.equal(previewText.includes(sample),false)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const ids=await page.locator('.selection-preview [id]').evaluateAll(elements=>elements.map(element=>element.id))
      assert.equal(ids.length,new Set(ids).size)
      const overflow=await page.locator('.selection-preview .lf-choice, .selection-preview .lf-choice__label, .selection-preview fieldset, .selection-preview .lf-error-message').evaluateAll(elements=>elements.filter(element=>{
        const rect=element.getBoundingClientRect()
        return rect.width<=0 || rect.x < -1 || rect.right>innerWidth+1 || element.scrollWidth>element.clientWidth+1
      }).map(element=>element.id||element.className))
      assert.deepEqual(overflow,[])
      for(const theme of ['student','admin']) await page.locator(`[data-selection-theme="${theme}"]`).screenshot({path:path.join(evidence,`${theme}-${width}x${height}.png`)})
    })
    if(width===1920) await check('Figma geometry and all four local SVGs retain intrinsic dimensions',async()=>{
      for(const [node,width,height] of [['10463:4164',98,50],['10463:4262',98,50],['10463:1900',186,126]]) {
        const element=page.locator(`[data-selection-node="${node}"]`)
        const box=await element.boundingBox()
        assert.equal(box.width,width);assert.equal(box.height,height)
        await element.screenshot({path:path.join(evidence,`reference-${node.replace(':','-')}.png`)})
      }
      const controls=[
        [page.locator('[data-selection-node="10463:4164"]'),98,50],
        [page.locator('[data-selection-node="10463:4262"]'),98,50],
        [page.locator('[data-selection-node="10463:1900"] input').nth(0),32,32],
        [page.locator('[data-selection-node="10463:1900"] input').nth(1),28,28],
      ]
      for(const [control,w,h] of controls) {
        const data=await control.evaluate(async element=>{
          const css=getComputedStyle(element),url=css.backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1]
          const image=new Image();image.src=url;await image.decode()
          return {url,width:image.naturalWidth,height:image.naturalHeight,slotWidth:element.getBoundingClientRect().width,slotHeight:element.getBoundingClientRect().height,backgroundSize:css.backgroundSize,backgroundPosition:css.backgroundPosition}
        })
        assert.equal(data.width,w);assert.equal(data.height,h);assert.equal(data.backgroundSize,'auto')
        assert(data.url.startsWith('data:')||new URL(data.url).origin===origin)
        assets.push(data)
      }
    })
  }
  await page.setViewportSize({width:1440,height:900})
  for(const theme of ['student','admin']) {
    const panel=page.locator(`[data-selection-theme="${theme}"]`)
    const control=name=>panel.locator(`#${theme}-choice-${name}`)
    const output=name=>panel.locator(`[data-selection-output="${name}"]`)
    const label=name=>panel.locator(`label[for="${theme}-choice-${name}"]`)
    await check(`${theme}: Checkbox label/click/Space, controlled change event and native attributes`,async()=>{
      assert.equal(await control('checkbox').isChecked(),false)
      await label('checkbox').click()
      assert.equal(await control('checkbox').isChecked(),true);assert.equal(await output('checkbox').textContent(),'true')
      assert.equal(await output('changes').textContent(),'1')
      await control('checkbox').focus();await page.keyboard.press('Space')
      assert.equal(await control('checkbox').isChecked(),false);assert.equal(await output('changes').textContent(),'2')
      assert.equal(await control('checkbox').getAttribute('name'),'sample-notice')
      assert.equal(await control('checkbox').getAttribute('value'),'email')
      assert.equal(await control('checkbox').getAttribute('type'),'checkbox')
    })
    await check(`${theme}: native radio single choice, option values, arrows skip disabled and wrap`,async()=>{
      const group=control('radio-controlled'),radios=group.locator('input')
      assert.equal(await radios.nth(0).isChecked(),true)
      await group.locator('label').nth(1).click()
      assert.equal(await radios.nth(1).isChecked(),true);assert.equal(await radios.nth(0).isChecked(),false)
      assert.equal(await output('radio').textContent(),'planned')
      assert.equal(await group.locator('input:checked').count(),1)
      await radios.nth(1).focus();await page.keyboard.press('ArrowRight')
      assert.equal(await radios.nth(0).isChecked(),true);await active(radios.nth(0))
      await page.keyboard.press('ArrowLeft');assert.equal(await radios.nth(1).isChecked(),true)
      assert.equal(await radios.nth(2).isChecked(),false)
      const names=await radios.evaluateAll(elements=>elements.map(element=>element.name))
      assert.equal(new Set(names).size,1);assert(names[0])
      assert.notEqual(names[0],await control('radio-default').locator('input').first().getAttribute('name'))
    })
    await check(`${theme}: Switch label/Space, role and accessibility checked state, stable name`,async()=>{
      const name=await label('switch').textContent()
      assert.equal(await control('switch').getAttribute('role'),'switch')
      assert.equal(await control('switch').isChecked(),false)
      await label('switch').click()
      assert.equal(await control('switch').isChecked(),true);assert.equal(await output('switch').textContent(),'ON')
      assert.match(await control('switch').ariaSnapshot(),/switch.*\[checked\]/)
      await control('switch').focus();await page.keyboard.press('Space')
      assert.equal(await control('switch').isChecked(),false);assert.equal(await output('switch').textContent(),'OFF')
      assert.equal(await label('switch').textContent(),name)
    })
    await check(`${theme}: Uncontrolled state survives parent rerender; separate radio groups are isolated`,async()=>{
      assert.equal(await control('checkbox-default').isChecked(),true)
      assert.equal(await control('switch-default').isChecked(),true)
      await label('checkbox-default').click();await label('switch-default').click()
      const group=control('radio-default')
      await group.locator('label').first().click()
      assert.equal(await group.locator('input:checked').inputValue(),'stored')
      assert.equal(await output('radio').textContent(),'planned')
      await control('toggle-error').click()
      assert.equal(await control('checkbox-default').isChecked(),false)
      assert.equal(await control('switch-default').isChecked(),false)
      assert.equal(await group.locator('input:checked').inputValue(),'stored')
    })
    await check(`${theme}: Disabled label/pointer suppression, fieldset inheritance and Tab skips`,async()=>{
      for(const name of ['checkbox-disabled','checkbox-disabled-on','switch-disabled','switch-disabled-on']) {
        const before=await control(name).isChecked()
        assert.equal(await control(name).isDisabled(),true)
        // Bypass Playwright's enabled-wait so the browser can reject a real pointer click.
        await label(name).click({force:true});await control(name).click({force:true})
        assert.equal(await control(name).isChecked(),before)
      }
      const disabled=control('radio-disabled')
      for(const radio of await disabled.locator('input').all())assert.equal(await radio.isDisabled(),true)
      await disabled.locator('label').nth(1).click({force:true})
      assert.equal(await disabled.locator('input:checked').inputValue(),'stored')
      await control('checkbox-default').focus();await page.keyboard.press('Tab');await active(control('checkbox-long'))
      await control('switch-default').focus();await page.keyboard.press('Tab');await active(control('switch-long'))
    })
    await check(`${theme}: errors linked to native inputs, legend/required badge, merged descriptions`,async()=>{
      for(const name of ['checkbox-field','switch-field']) {
        assert.equal(await control(name).getAttribute('aria-invalid'),'true')
        const ids=(await control(name).getAttribute('aria-describedby')).split(' ')
        assert.deepEqual(ids,[`${theme}-choice-${name}-hint`,`${theme}-choice-${name}-error`])
        assert.equal(await page.locator(`[id="${ids[1]}"]`).getAttribute('role'),'alert')
        assert((await control(name).evaluate(element=>getComputedStyle(element).boxShadow)).includes('rgb(229, 62, 62)'))
        await label(name).click();await active(control(name))
      }
      const group=control('radio-controlled'),ids=(await group.getAttribute('aria-describedby')).split(' ')
      assert.deepEqual(ids,[`${theme}-choice-external-help`,`${theme}-choice-radio-controlled-hint`,`${theme}-choice-radio-controlled-error`])
      assert.equal(await group.locator('legend').textContent(),'保管方針（Controlled）')
      for(const input of await group.locator('input').all()) {
        assert.equal(await input.getAttribute('aria-describedby'),ids.join(' '));assert.equal(await input.getAttribute('aria-invalid'),'true')
      }
      await panel.screenshot({path:path.join(evidence,`${theme}-errors.png`)})
      await control('toggle-error').click()
      assert.equal(await group.getAttribute('aria-invalid'),null)
      assert.equal(await panel.locator('[role="alert"]').count(),0)
      assert.equal(await control('checkbox-field').getAttribute('aria-invalid'),null)
      assert.equal(await control('required-radio').locator('legend .lf-required-badge').getAttribute('aria-hidden'),'true')
    })
    await check(`${theme}: forwarded refs and genuine keyboard-visible theme focus`,async()=>{
      for(const [button,target,focus] of [['ref-checkbox','checkbox','checkbox'],['ref-radio','radio-controlled','radio'],['ref-switch','switch','switch']]) {
        await control(button).focus();await page.keyboard.press('Enter')
        const input=target==='radio-controlled'?control(target).locator('input').first():control(target)
        await active(input);assert.equal(await output('focus').textContent(),focus)
        const css=await input.evaluate(element=>({visible:element.matches(':focus-visible'),color:getComputedStyle(element).outlineColor,width:getComputedStyle(element).outlineWidth}))
        assert.equal(css.visible,true);assert.equal(css.width,'3px')
        assert.equal(css.color,theme==='student'?'rgb(43, 108, 176)':'rgb(221, 107, 32)')
      }
      await control('switch').screenshot({path:path.join(evidence,`${theme}-focus.png`)})
    })
    await check(`${theme}: required blocks submit, native FormData, valid submit and reset`,async()=>{
      const form=panel.locator('[data-selection-form]')
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
      await control('submit').click();assert.equal(await output('submits').textContent(),'0')
      await label('required-checkbox').click()
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
      await control('required-radio').locator('label').first().click()
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
      await label('required-switch').click()
      assert.equal(await form.evaluate(element=>element.checkValidity()),true)
      await control('submit').focus();await page.keyboard.press('Space')
      assert.equal(await output('submits').textContent(),'1')
      assert.deepEqual(JSON.parse(await output('payload').textContent()),{agreement:'accepted',[`${theme}-status`]:'stored',publish:'on'})
      await control('reset').click()
      assert.equal(await control('required-checkbox').isChecked(),false);assert.equal(await control('required-switch').isChecked(),false)
      assert.equal(await control('required-radio').locator('input:checked').count(),0)
      assert.equal(await form.evaluate(element=>element.checkValidity()),false)
      assert.deepEqual(await form.evaluate(element=>Object.fromEntries(new FormData(element))),{})
    })
  }
  await ctx.close()
  await check('touch: Checkbox/Radio/Switch labels operate and coarse labels retain 44px targets',async()=>{
    const {ctx,page}=await context({viewport:{width:768,height:1024},hasTouch:true})
    await page.goto(origin+'/ui-preview');await page.locator('.selection-preview').waitFor()
    for(const theme of ['student','admin']) {
      for(const name of ['checkbox','switch']) {
        const label=page.locator(`label[for="${theme}-choice-${name}"]`)
        assert((await label.boundingBox()).height>=44)
        await label.tap();assert.equal(await page.locator(`#${theme}-choice-${name}`).isChecked(),true)
      }
      const group=page.locator(`#${theme}-choice-radio-controlled`)
      await group.locator('label').nth(1).tap();assert.equal(await group.locator('input:checked').inputValue(),'planned')
    }
    await ctx.close()
  })
  await check('forced-colors: checked and unchecked radio/switch fall back to native appearance',async()=>{
    const {ctx,page}=await context({viewport:{width:1024,height:768},forcedColors:'active'})
    await page.goto(origin+'/ui-preview');await page.locator('.selection-preview').waitFor()
    for(const node of ['10463:4164','10463:4262']) {
      const input=page.locator(`[data-selection-node="${node}"]`)
      assert.equal(await input.evaluate(element=>getComputedStyle(element).backgroundImage),'none')
      assert.equal(await input.evaluate(element=>getComputedStyle(element).appearance),'auto')
      const before=await input.isChecked();await input.click();assert.equal(await input.isChecked(),!before)
    }
    for(const input of await page.locator('[data-selection-node="10463:1900"] input').all())assert.equal(await input.evaluate(element=>getComputedStyle(element).backgroundImage),'none')
    await ctx.close()
  })
  await check('no API/external requests or runtime/React errors',async()=>{assert.deepEqual(calls,[]);assert.deepEqual(errors,[])})
} finally {
  await browser.close()
  await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,assets,calls,errors},null,2))
  console.log(JSON.stringify({passed:results.filter(result=>result.pass).length,failed:results.filter(result=>!result.pass).length,evidence}))
}
