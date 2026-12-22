import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=new URL(process.env.UI_PREVIEW_URL||'http://127.0.0.1:5187').origin
const evidence=process.env.UI_EVIDENCE_DIR||await fs.mkdtemp(path.join(os.tmpdir(),'multi-select-'))
await fs.mkdir(evidence,{recursive:true})
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})})
const results=[],calls=[],errors=[]
async function check(name,action){try{await action();results.push({name,pass:true})}catch(error){results.push({name,pass:false,error:error.stack});throw error}}
async function context(options={}){
  const ctx=await browser.newContext({serviceWorkers:'block',colorScheme:'light',...options})
  await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin||url.pathname.startsWith('/api/')){calls.push(url.origin+url.pathname);return route.abort()}return route.continue()})
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  return {ctx,page}
}
async function active(locator){assert(await locator.evaluate(element=>element===document.activeElement))}
try{
  const {ctx,page}=await context()
  const trigger=id=>page.locator(`[id="${id}"]`)
  const field=id=>page.locator('.lf-multi').filter({has:trigger(id)})
  const panel=id=>page.locator(`[id="${id}-panel"]`)
  const option=(id,value)=>panel(id).locator(`input[type="checkbox"][value="${value}"]`)
  async function open(id,key){
    if(await trigger(id).getAttribute('aria-expanded')!=='true'){
      if(key){await trigger(id).focus();await page.keyboard.press(key)}else await trigger(id).click()
    }
    await panel(id).waitFor({state:'visible'})
  }
  async function countSelected(id){await open(id);const n=await panel(id).locator('input:checked').count();await close(id);return n}
  async function close(id){if(await trigger(id).getAttribute('aria-expanded')==='true'){await trigger(id).focus();await page.keyboard.press('Escape')}}
  for(const [width,height]of [[1920,1080],[1440,900],[1024,768],[768,1024]]){
    await page.setViewportSize({width,height});await page.goto(origin+'/ui-preview');await page.locator('[data-multi-theme="admin"]').waitFor();await page.evaluate(()=>document.fonts.ready)
    await check(`layout ${width}x${height}: themes, no overflow, popup stays in viewport`,async()=>{
      assert.equal(await page.locator('[data-multi-theme]').count(),2)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(width===1920){
        const css=await trigger('multi-figma-reference').evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {width:r.width,height:r.height,radius:s.borderRadius,border:s.borderTopColor,font:s.fontSize,background:s.backgroundColor}})
        assert.deepEqual(css,{width:364,height:66,radius:'12px',border:'rgb(103, 103, 103)',font:'20px',background:'rgb(255, 255, 255)'})
        await trigger('multi-figma-reference').screenshot({path:path.join(evidence,'reference-10463-4213.png')})
        for(const theme of ['student','admin']){
          assert.equal(await trigger(`${theme}-multi-edit-parent`).inputValue(),'2')
          assert.match(await trigger(`${theme}-multi-edit-child`).textContent(),/Type-C/)
        }
      }
      const ids=await page.locator('.multi-preview [id]').evaluateAll(nodes=>nodes.map(n=>n.id));assert.equal(ids.length,new Set(ids).size)
      for(const theme of ['student','admin']){
        const section=page.locator(`[data-multi-theme="${theme}"]`)
        await section.screenshot({path:path.join(evidence,`${theme}-${width}x${height}.png`)})
        const id=`${theme}-multi-long`;await open(id)
        const box=await panel(id).boundingBox();assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1)
        await option(id,'2').click();assert.equal(await trigger(id).getAttribute('aria-expanded'),'true')
        assert(await field(id).evaluate(element=>element.scrollWidth<=element.clientWidth))
        await panel(id).screenshot({path:path.join(evidence,`${theme}-popup-${width}.png`)})
        await close(id)
      }
    })
  }
  await page.setViewportSize({width:1440,height:900})
  for(const theme of ['student','admin']){
    const section=page.locator(`[data-multi-theme="${theme}"]`),id=name=>`${theme}-multi-${name}`
    const output=name=>section.locator(`[data-multi-output="${name}"]`)
    const reset=()=>trigger(id('reset')).click()
    await check(`${theme}: disclosure, real checkbox, maximum three rejects fourth, removal unlocks`,async()=>{
      await reset();await open(id('colors'))
      assert.equal(await panel(id('colors')).getAttribute('role'),'group')
      assert.equal(await panel(id('colors')).locator('[role="menu"],[role="listbox"]').count(),0)
      for(const value of ['1','2','3'])await option(id('colors'),value).click()
      assert.equal(await trigger(id('colors')).getAttribute('aria-expanded'),'true')
      assert.deepEqual(JSON.parse(await output('colors').textContent()),['1','2','3'])
      assert.equal(await option(id('colors'),'4').isDisabled(),true)
      await option(id('colors'),'4').click({force:true})
      assert.deepEqual(JSON.parse(await output('colors').textContent()),['1','2','3'])
      await option(id('colors'),'1').click();assert.equal(await option(id('colors'),'4').isEnabled(),true)
      await option(id('colors'),'4').click()
      assert.deepEqual(JSON.parse(await output('colors').textContent()),['2','3','4'])
      await close(id('colors'));assert.match(await trigger(id('colors')).textContent(),/白.*ネイビー.*グレー/)
      await open(id('colors'));assert.equal(await panel(id('colors')).locator('input:checked').count(),3);await close(id('colors'))
    })
    await check(`${theme}: full-row labels and clear-all update controlled value once, no duplicates`,async()=>{
      const before=Number(await output('changes').textContent())
      await open(id('colors'));assert.equal(await field(id('colors')).locator('.lf-multi__tags,.lf-multi__close').count(),0);await option(id('colors'),'2').locator('..').click({position:{x:8,y:20}});await close(id('colors'))
      assert.deepEqual(JSON.parse(await output('colors').textContent()),['3','4']);await active(trigger(id('colors')))
      assert.equal(Number(await output('changes').textContent()),before+1)
      await open(id('colors'));await panel(id('colors')).getByRole('button',{name:/の選択をすべて解除/}).click();await close(id('colors'))
      assert.deepEqual(JSON.parse(await output('colors').textContent()),[])
      await open(id('colors'));await option(id('colors'),'1').click();await option(id('colors'),'1').click();await option(id('colors'),'1').click()
      assert.deepEqual(JSON.parse(await output('colors').textContent()),['1']);assert.equal(await countSelected(id('colors')),1);await close(id('colors'))
    })
    await check(`${theme}: max-one replacement and deselection, unlimited can select all six`,async()=>{
      await open(id('one'));assert.equal(await option(id('one'),'2').isChecked(),true)
      await option(id('one'),'3').click();assert.equal(await option(id('one'),'2').isChecked(),false);assert.equal(await option(id('one'),'3').isChecked(),true)
      assert.equal(await panel(id('one')).locator('input:checked').count(),1)
      await option(id('one'),'3').click();assert.equal(await panel(id('one')).locator('input:checked').count(),0);await close(id('one'))
      await open(id('unlimited'));for(const value of ['1','2','3','4','5','6'])await option(id('unlimited'),value).click()
      assert.equal(await panel(id('unlimited')).locator('input:checked').count(),6);await close(id('unlimited'))
      assert.equal(await countSelected(id('unlimited')),6)
    })
    await check(`${theme}: uncontrolled values survive rerender; form reset restores initial values`,async()=>{
      await open(id('uncontrolled'));await option(id('uncontrolled'),'2').click();await close(id('uncontrolled'))
      await trigger(id('load-edit')).click();assert.equal(await countSelected(id('uncontrolled')),2)
      await reset();assert.equal(await countSelected(id('uncontrolled')),1)
      assert.equal(await countSelected(id('colors')),0)
      assert.equal(await countSelected(id('required')),0)
    })
    await check(`${theme}: keyboard opens, Space selects, Escape restores focus, Tab exits naturally`,async()=>{
      await open(id('colors'),'Enter');await active(option(id('colors'),'1'))
      await page.keyboard.press('Space');assert.equal(await option(id('colors'),'1').isChecked(),true)
      await page.keyboard.press('Escape');assert.equal(await trigger(id('colors')).getAttribute('aria-expanded'),'false');await active(trigger(id('colors')))
      await open(id('colors'),'ArrowUp');await active(option(id('colors'),'6'))
      await page.keyboard.press('Tab')
      // The in-popup clear button follows the checkbox group.
      await active(panel(id('colors')).getByRole('button',{name:/の選択をすべて解除/}));await page.keyboard.press('Tab')
      assert.equal(await trigger(id('colors')).getAttribute('aria-expanded'),'false')
      await section.locator('[data-multi-outside]').focus();assert.equal(await trigger(id('colors')).getAttribute('aria-expanded'),'false')
      await open(id('colors'));await section.locator('[data-multi-outside]').click();await active(section.locator('[data-multi-outside]'))
      assert.equal(await trigger(id('colors')).getAttribute('aria-expanded'),'false')
      await trigger(id('ref')).focus();await page.keyboard.press('Enter');await active(trigger(id('colors')))
      const css=await trigger(id('colors')).evaluate(e=>({color:getComputedStyle(e).outlineColor,width:getComputedStyle(e).outlineWidth}))
      assert.equal(css.width,'3px');assert.equal(css.color,theme==='student'?'rgb(43, 108, 176)':'rgb(221, 107, 32)')
    })
    await check(`${theme}: label/ARIA/error, disabled blocks opening and removal, zero options`,async()=>{
      assert.equal(await trigger(id('disabled')).isDisabled(),true)
      await trigger(id('disabled')).click({force:true});assert.equal(await trigger(id('disabled')).getAttribute('aria-expanded'),'false')
      assert.equal(await field(id('disabled')).locator('.lf-multi__panel').count(),0)
      assert.equal(await trigger(id('error')).getAttribute('aria-invalid'),'true')
      const described=(await trigger(id('error')).getAttribute('aria-describedby')).split(' ')
      assert(described.includes(id('error')+'-error'));assert.equal(await page.locator(`[id="${id('error')}-error"]`).getAttribute('role'),'alert')
      assert.equal(await section.locator(`label[for="${id('colors')}"]`).count(),1)
      await section.locator(`label[for="${id('colors')}"]`).click();await active(trigger(id('colors')));await close(id('colors'))
      await open(id('empty'));assert.equal(await panel(id('empty')).locator('input[type=checkbox]').count(),0);assert.match(await panel(id('empty')).textContent(),/選択肢がありません/);await close(id('empty'))
    })
    await check(`${theme}: cascade filters, replaces at one, clears unrelated children and handles no children`,async()=>{
      await reset();assert.equal(await trigger(id('cascade')+'-child').isDisabled(),true)
      await trigger(id('cascade')+'-parent').selectOption('1');await open(id('cascade')+'-child')
      assert.deepEqual(await panel(id('cascade')+'-child').locator('input').evaluateAll(inputs=>inputs.map(i=>i.value)),['2','3'])
      await option(id('cascade')+'-child','2').click();await option(id('cascade')+'-child','3').click()
      assert.deepEqual(JSON.parse(await output('cascade').textContent()),{parentValue:'1',childValues:['3']})
      await close(id('cascade')+'-child');await trigger(id('cascade')+'-parent').selectOption('2')
      assert.deepEqual(JSON.parse(await output('cascade').textContent()),{parentValue:'2',childValues:[]})
      await open(id('cascade')+'-child');assert.equal(await panel(id('cascade')+'-child').locator('input').count(),1)
      await option(id('cascade')+'-child','4').click();await close(id('cascade')+'-child')
      await trigger(id('cascade')+'-parent').selectOption('3');assert.equal(await trigger(id('cascade')+'-child').isDisabled(),true)
      assert.deepEqual(JSON.parse(await output('cascade').textContent()),{parentValue:'3',childValues:[]})
    })
    await check(`${theme}: edit initial values, controlled reinitialization and uncontrolled cascade`,async()=>{
      // The prior load-edit action changed the controlled fixture to category 1 / USB.
      assert.equal(await trigger(id('edit')+'-parent').inputValue(),'1');assert.match(await trigger(id('edit')+'-child').textContent(),/USBメモリ/)
      assert.equal(await countSelected(id('edit-colors')),2)
      assert.equal(await trigger(id('cascade-default')+'-parent').inputValue(),'1');assert.match(await trigger(id('cascade-default')+'-child').textContent(),/USBメモリ/)
      await trigger(id('cascade-default')+'-parent').selectOption('2');assert.equal(await countSelected(id('cascade-default')+'-child'),0)
      await open(id('cascade-default')+'-child');await option(id('cascade-default')+'-child','4').click();await close(id('cascade-default')+'-child')
      await trigger(id('cascade-ref')).click();await active(trigger(id('cascade')+'-parent'))
    })
    await check(`${theme}: loading/failure block validation, recovery preserves saved selection`,async()=>{
      await trigger(id('cascade')+'-parent').selectOption('1');await open(id('cascade')+'-child');await option(id('cascade')+'-child','2').click();await close(id('cascade')+'-child')
      await trigger(id('loading')).click();assert.equal(await trigger(id('cascade')+'-parent').isDisabled(),true)
      assert.equal(await section.locator('[data-multi-form]').evaluate(form=>form.checkValidity()),false)
      await trigger(id('failure')).click();assert.match(await section.textContent(),/選択肢を取得できませんでした/)
      await trigger(id('ready')).click();assert.equal(await trigger(id('cascade')+'-parent').inputValue(),'1')
      assert.deepEqual(JSON.parse(await output('cascade').textContent()),{parentValue:'1',childValues:['2']});assert.match(await trigger(id('cascade')+'-child').textContent(),/USBメモリ/)
    })
    await check(`${theme}: mismatch and over-limit initial values stay visible, block form and allow repair`,async()=>{
      const form=section.locator('[data-mismatch-form]');assert.equal(await form.evaluate(f=>f.checkValidity()),false)
      const child=id('mismatch')+'-child';assert.equal(await trigger(child).getAttribute('aria-invalid'),'true')
      assert.equal(await countSelected(id('over-limit')),4)
      await open(child);await panel(child).getByRole('button',{name:/の選択をすべて解除/}).click();await close(child)
      await open(id('over-limit'));await option(id('over-limit'),'4').click();await close(id('over-limit'))
      assert.equal(await form.evaluate(f=>f.checkValidity()),true)
      assert.equal(await trigger(id('unknown-parent')+'-parent').inputValue(),'')
      assert.equal(await trigger(id('unknown-parent')+'-parent').getAttribute('aria-invalid'),'true')
    })
    await check(`${theme}: native required, repeated FormData names, submit and reset`,async()=>{
      await reset();const form=section.locator('[data-multi-form]')
      assert.equal(await form.evaluate(f=>f.checkValidity()),false)
      await trigger(id('submit')).click();assert.equal(await output('submits').textContent(),'0');await active(trigger(id('required')))
      await open(id('required'));await option(id('required'),'1').click();await close(id('required'))
      await trigger(id('cascade')+'-parent').selectOption('1');await open(id('cascade')+'-child');await option(id('cascade')+'-child','2').click();await close(id('cascade')+'-child')
      await open(id('colors'));await option(id('colors'),'1').click();await option(id('colors'),'2').click();await close(id('colors'))
      assert.equal(await form.evaluate(f=>f.checkValidity()),true)
      assert.deepEqual(await form.evaluate(f=>new FormData(f).getAll('colors')),['1','2'])
      assert.deepEqual(await form.evaluate(f=>new FormData(f).getAll('subcategory')),['2'])
      await trigger(id('submit')).focus();await page.keyboard.press('Space');assert.equal(await output('submits').textContent(),'1')
      assert.equal(JSON.parse(await output('payload').textContent()).filter(([key])=>key==='colors').length,2)
      await reset();assert.equal(await form.evaluate(f=>f.checkValidity()),false)
      assert.deepEqual(await form.evaluate(f=>new FormData(f).getAll('colors')),[])
      assert.deepEqual(await form.evaluate(f=>new FormData(f).getAll('initialColors')),['1'])
    })
  }
  await ctx.close()
  await check('touch: full-row selection, trigger toggle, removal and one-choice replacement',async()=>{
    const {ctx,page}=await context({viewport:{width:768,height:1024},hasTouch:true})
    await page.goto(origin+'/ui-preview');await page.locator('.multi-preview').waitFor()
    for(const theme of ['student','admin']){
      const id=`${theme}-multi-colors`;await page.locator(`[id="${id}"]`).tap()
      const panel=page.locator(`[id="${id}-panel"]`)
      await panel.locator('label').first().tap();assert.equal(await panel.locator('input:checked').count(),1)
      assert((await panel.locator('label').first().boundingBox()).height>=44)
      await page.locator(`[id="${id}"]`).tap();assert.equal(await panel.count(),0);await page.locator(`[id="${id}"]`).tap()
      const row=panel.locator('.lf-choice').first();const bounds=await row.boundingBox()
      await page.touchscreen.tap(bounds.x+bounds.width-4,bounds.y+bounds.height/2)
      assert.equal(await panel.locator('input:checked').count(),0)
      await page.locator(`[id="${id}"]`).tap()
      const one=`${theme}-multi-one`;await page.locator(`[id="${one}"]`).tap()
      const onePanel=page.locator(`[id="${one}-panel"]`)
      await onePanel.locator('label').nth(1).tap()
      assert.equal(await onePanel.locator('input:checked').count(),1)
      assert.equal(await onePanel.locator('input:checked').inputValue(),'3')
      await page.locator(`[id="${one}"]`).tap()
    }
    await ctx.close()
  })
  await check('no API/external calls or runtime/React errors',async()=>{assert.deepEqual(calls,[]);assert.deepEqual(errors,[])})
}finally{
  await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,calls,errors},null,2))
  console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,evidence}))
}
