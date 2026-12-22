import { chooseTime, readTimeSelection, confirmClear, openImagePicker, chooseBuilding } from './a01WheelHelpers.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { registrationOptions as options } from '../src/pages/dev/foundItemFixtures.ts'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'a01-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const results = [], unexpected = [], errors = [], apiCalls = [], posts = []
const buffer = await fs.readFile(new URL('../src/components/items/assets/reference-placeholder.png', import.meta.url))
const photo = name => ({ name, mimeType: 'image/png', buffer })
async function check(name, action) { try { await action(); results.push({ name, pass: true }); console.log('PASS',name) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
async function context({ guest = false, touch = false } = {}) {
  const control = { guest, optionsError: false, csrfError: false, postStatus: 201, postDelay: 0, verifyDelay: 0 }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: touch, serviceWorkers: 'block' })
  await ctx.addInitScript(({ guest }) => {
    if (!guest) localStorage.setItem('lostfound.admin.activity.v1', JSON.stringify({ lastActivity: Date.parse('2026-11-05T00:15:00Z'), locked: false, pendingLogout: false }))
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    window.__urls = { created: [], revoked: [] }
    URL.createObjectURL = value => { const url = create(value); window.__urls.created.push(url); return url }
    URL.revokeObjectURL = value => { window.__urls.revoked.push(value); revoke(value) }
  }, { guest })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.pathname.startsWith('/api/')) {
      apiCalls.push({ method: req.method(), path: url.pathname })
      const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
      if (url.pathname === '/api/items/options') { await new Promise(r=>setTimeout(r,150));if(control.optionsGate)await control.optionsGate;return control.optionsError ? json({ message: 'SECRET_OPTIONS_ERROR' }, 500) : json(options) }
      if (url.pathname === '/api/admin/found-items/photo-suggestions') return json({}, 503)
      if (url.pathname === '/api/auth/csrf') return json(control.csrfError ? {} : { token: 'test-csrf', headerName: 'X-Test-CSRF' }, control.csrfError ? 500 : 200)
      if (url.pathname === '/api/auth/logout') { control.guest = true; return route.fulfill({ status: 204 }) }
      if (url.pathname === '/api/admin/me' && req.method() === 'GET') {
        if (control.verifyDelay) await new Promise(resolve => setTimeout(resolve, control.verifyDelay))
        return control.guest ? json({}, 401) : json(control.verifyStatus && control.verifyStatus !== 200 ? {} : { role: 'ADMIN' }, control.verifyStatus ?? 200)
      }
      if (url.pathname === '/api/admin/found-items' && req.method() === 'POST') {
        const body = await new Request(url, { method: 'POST', headers: req.headers(), body: req.postDataBuffer() }).formData()
        const data = JSON.parse(await body.get('data').text())
        const captured = { data, images: body.getAll('images').map(file => ({ name: file.name, size: file.size, type: file.type })), contentType: req.headers()['content-type'], csrf: req.headers()['x-test-csrf'], dataType: body.get('data').type }
        posts.push(captured)
        if (control.postDelay) await new Promise(resolve => setTimeout(resolve, control.postDelay))
        if (control.postStatus === 0) return route.abort()
        return json(control.postStatus === 201 ? { itemId: 1501, itemNo: 1204, academicYear: 2026, createdDay: '2026-11-02', itemStatus: '保管中' } : { message: 'SECRET_DB_ERROR' }, control.postStatus)
      }
      unexpected.push(req.method() + ' ' + url.pathname); return route.abort()
    }
    if (url.origin === 'https://fonts.googleapis.com' && url.pathname === '/css2' && req.resourceType() === 'stylesheet') {
      return route.fulfill({ contentType: 'text/css', body: '' })
    }
    if (url.origin !== origin) { unexpected.push(url.origin + url.pathname); return route.abort() }
    return route.continue()
  })
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date('2026-11-05T00:15:00Z')); page.on('pageerror', e => errors.push(e.message)); return { ctx, page, control }
}
async function load(page) { await page.goto(origin + '/admin/register'); await page.getByRole('form', { name: '拾得物新規登録' }).waitFor(); await page.getByLabel('カテゴリ', { exact: true }).waitFor({ state: 'visible' }); await page.locator('.a01-category button:not(:disabled)').first().waitFor() }
async function choosePhoto(page, name = 'photo.png') {
  const picker = await openImagePicker(page)
  await picker.setFiles(photo(name)); await page.locator('.lf-image-upload img[src^="blob:"]').first().waitFor()
}

async function minimum(page) {
  await chooseCategory(page,'1'); await page.getByLabel('拾得日', { exact: true }).fill('2026-11-02')
  await chooseBuilding(page, '1'); await choosePhoto(page)
}
const form = page => page.getByRole('form', { name: '拾得物新規登録' })
const dialog = page => page.locator('dialog.a01-confirm-dialog[open]')

async function chooseCategory(page,id) {
  const button=page.getByLabel('カテゴリ',{exact:true}); if(await button.getAttribute('aria-expanded')!=='true')await button.click();
  await page.getByRole('group',{name:'カテゴリの候補',exact:true}).getByRole('button',{name:options.categories.find(row=>String(row.id)===String(id)).name,exact:true}).click();
  await page.keyboard.press('Escape');
}
async function imageCount(page) { return Number((await page.locator('.lf-image-upload > .lf-admin-hint').textContent()).match(/^(\d+)/)[1]) }
async function setHour(page,hour) { await chooseTime(page,String(hour)) }


const measurements=[],network=[];
try {
 const {ctx,page,control}=await context();const started=new Map();
 page.on('request',r=>{if(r.url().endsWith('/api/items/options'))started.set(r,performance.now())});
 page.on('requestfinished',r=>{if(started.has(r))network.push({durationMs:Math.round(performance.now()-started.get(r))})});
 await load(page);await page.getByLabel('カテゴリ',{exact:true}).click();await page.keyboard.press('Escape');
 await check('API-05: one deduplicated GET, retained across repeated opening, category changes, focus and clear',async()=>{
  const count=apiCalls.filter(x=>x.path==='/api/items/options').length;assert.equal(count,1);
  for(const value of ['1','2','1'])await chooseCategory(page,value);
  control.verifyDelay=100;
  for(let i=0;i<2;i++){await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await form(page).waitFor({state:'hidden'});await form(page).waitFor();assert.equal(await page.getByText('選択肢を読み込み中です',{exact:true}).count(),0)}
  await confirmClear(page);assert.equal(apiCalls.filter(x=>x.path==='/api/items/options').length,count);control.verifyDelay=0;
 });
 for(const[width,height]of[[1920,1080],[1280,800],[1024,768],[430,932],[390,844],[375,812],[360,800]]) {
  await page.setViewportSize({width,height});await load(page);await confirmClear(page);await page.evaluate(()=>document.fonts.ready);
  const cat=page.getByRole('button',{name:'カテゴリ',exact:true}),sub=page.getByRole('button',{name:'サブカテゴリ',exact:true});
  await check(`field validation ${width}: no summary, stable category/subcategory geometry and clear removes prerequisite error`,async()=>{
   const measure=()=>page.locator('.a01-category > .lf-form-field > button').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}}));
   const before=await measure();await form(page).getByRole('button',{name:'登録する',exact:true}).click();assert.deepEqual(await measure(),before);
   assert.equal(await page.locator('.a01-errors').count(),0);assert(await page.locator('.a01-category').getByRole('alert').isVisible());
   await sub.click();await confirmClear(page);assert.equal(await page.locator('.a01-form').getByRole('alert').count(),0);
   await page.screenshot({path:path.join(evidence,`empty-${width}.png`),fullPage:true});
  });
  await check(`single cascade ${width}: local prerequisite error, aligned controls, right-hand subcategory, category-only valid`,async()=>{
   const before=await cat.evaluate(e=>{const r=e.getBoundingClientRect();return{y:r.y+scrollY,height:r.height}});await sub.click();assert(await page.getByRole('alert').filter({hasText:'先にカテゴリを選択してください。'}).isVisible());
   const after=await cat.evaluate(e=>{const r=e.getBoundingClientRect();return{y:r.y+scrollY,height:r.height}});assert.equal(before.y,after.y);assert.equal(before.height,after.height);assert.equal(await page.locator('.a01-errors').count(),0);
   await cat.click();const group=page.getByRole('group',{name:'カテゴリの候補',exact:true});await group.getByRole('button',{name:options.categories[0].name,exact:true}).click();
   assert.equal(await page.getByRole('alert').filter({hasText:'先にカテゴリを選択してください。'}).count(),0);
   const popup=page.getByRole('group',{name:'カテゴリ・サブカテゴリの候補',exact:true});const r=await popup.boundingBox();assert(r.x>=0&&r.x+r.width<=width);assert.equal(await popup.getByRole('checkbox').count(),0);
   await page.screenshot({path:path.join(evidence,`cascade-${width}.png`)});
   await page.getByRole('group',{name:'サブカテゴリの候補',exact:true}).getByRole('button',{name:'USBメモリ',exact:true}).click();assert.match(await sub.textContent(),/USBメモリ/);
   await chooseCategory(page,'2');assert.equal(await page.locator('.a01-category input[name=subcategoryId]').count(),0);
   await chooseCategory(page,'3');await sub.click();assert(await page.getByText('このカテゴリにはサブカテゴリがありません。',{exact:true}).isVisible());await page.keyboard.press('Escape');
   await chooseCategory(page,'1');
  });
  await check(`color ${width}: row-wide hit target, 0/3 through3/3, sticky count while choices scroll, deselect at limit`,async()=>{
   await page.getByRole('button',{name:'色',exact:true}).click();const panel=page.locator('.lf-multi__panel');await panel.evaluate(e=>e.style.maxHeight='150px');
   const summary=panel.locator('.lf-multi__summary');assert.match(await summary.textContent(),/0 \/ 3/);
   for(const [i,label]of ['黒','白','青'].entries()) {const row=panel.locator('.lf-choice').filter({has:page.getByRole('checkbox',{name:label,exact:true})});await row.locator('label').click({position:{x:Math.max(10,(await row.locator('label').boundingBox()).width-8),y:12}});assert.match(await summary.textContent(),new RegExp(`${i+1} / 3`))}
   assert(await page.getByRole('checkbox',{name:'緑',exact:true}).isDisabled());const before=await summary.boundingBox();
   await panel.locator('.lf-multi__options').evaluate(e=>e.scrollTop=e.scrollHeight);assert.equal((await summary.boundingBox()).y,before.y);const panelRect=await panel.boundingBox();assert(before.y+before.height<=panelRect.y+panelRect.height);
   await page.getByRole('checkbox',{name:'白',exact:true}).uncheck();assert(await page.getByRole('checkbox',{name:'緑',exact:true}).isEnabled());await page.screenshot({path:path.join(evidence,`colors-${width}.png`)});await page.keyboard.press('Escape');
  });
  await check(`hour slots ${width}: unselected, midnight,23-next-day, keyboard and clear`,async()=>{
   assert.equal(await readTimeSelection(page),'');
   await setHour(page,0);assert.equal(await readTimeSelection(page),'0');await setHour(page,23);assert.equal(await readTimeSelection(page),'23');
   await page.getByRole('button',{name:'拾得時間',exact:true}).click();const wheel=page.getByRole('listbox',{name:'時間帯',exact:true});assert.equal(await wheel.getByRole('option').count(),25);
   await wheel.press('Home');await wheel.press('Enter');assert.equal(await readTimeSelection(page),'');await setHour(page,0);assert.equal(await readTimeSelection(page),'0');await setHour(page,'');assert.equal(await readTimeSelection(page),'');
  });
  await check(`Figma201 + native photo ${width}: anchored info bubble and direct file input`,async()=>{
   const info=page.getByRole('button',{name:'公開設定の説明',exact:true});await info.click();const bubble=page.getByRole('dialog',{name:'公開設定について',exact:true});await bubble.screenshot({path:path.join(evidence,`after-201-${width}.png`)});
   const b=await bubble.boundingBox();assert(b.x>=0&&b.y>=0&&b.x+b.width<=width);await page.keyboard.press('Escape');assert(await info.evaluate(e=>e===document.activeElement));
   await info.click();await page.getByRole('heading',{name:'拾得物登録',exact:true}).click();assert.equal(await bubble.count(),0);
   const picker=await openImagePicker(page);assert(picker.isMultiple());await picker.setFiles([]);assert.equal(await imageCount(page),0);assert.equal(await page.getByRole('dialog',{name:'写真の追加方法',exact:true}).count(),0);await page.locator('.lf-image-upload').screenshot({path:path.join(evidence,`native-photo-area-${width}.png`)});
  });
  await minimum(page);await setHour(page,0);await page.screenshot({path:path.join(evidence,`form-${width}.png`),fullPage:true});
  for(const pub of [false,true]) await check(`Figma${pub?'212':'213'} ${width}: Figma copy/actions only and stable footer`,async()=>{
   await page.getByRole('switch',{name:'公開設定',exact:true}).setChecked(pub);await form(page).getByRole('button',{name:'登録する',exact:true}).click();
   const d=dialog(page);assert.match(await d.getByRole('heading').textContent(),pub?/拾得物を登録しますか？/:/公開設定をoff/);assert.equal(await d.locator('dl,dt,dd,img').count(),0);
   await d.screenshot({path:path.join(evidence,`after-${pub?'212':'213'}-${width}.png`)});await page.screenshot({path:path.join(evidence,`screen-${pub?'212':'213'}-${width}.png`)});
   const r=await d.boundingBox(),foot=await d.locator('footer').boundingBox();assert(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height);assert(foot.y+foot.height<=r.y+r.height);
   measurements.push({kind:pub?'212':'213',width,height,rect:r,footer:foot});await d.getByRole('button',{name:'キャンセル',exact:true}).click();
  });
  await check(`Figma214 ${width}: API result number, completion before navigation, close to A-02`,async()=>{
   const count=posts.length;await form(page).getByRole('button',{name:'登録する',exact:true}).click();await dialog(page).getByRole('button',{name:'登録する',exact:true}).click();
   const done=page.getByRole('dialog',{name:'拾得物を登録しました',exact:true});await done.waitFor();assert.equal(posts.length,count+1);assert.equal(new URL(page.url()).pathname,'/admin/register');assert.match(await done.textContent(),/No.1204/);
   await done.screenshot({path:path.join(evidence,`after-214-${width}.png`)});const r=await done.boundingBox();assert(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height);if(width>=960){assert.equal(r.width,784);assert.equal(r.height,426)}
   measurements.push({kind:'214',width,height,rect:r});await done.getByRole('button',{name:'閉じる',exact:true}).click();await page.waitForURL(origin+'/admin/search');await load(page);
  });
 }
 await check('keyboard single-choice cascade: ArrowDown, Enter, ArrowRight, Escape and focus return',async()=>{
  await confirmClear(page);const trigger=page.getByRole('button',{name:'カテゴリ',exact:true});await trigger.focus();await page.keyboard.press('ArrowDown');
  assert(await page.getByRole('group',{name:'カテゴリの候補',exact:true}).getByRole('button').first().evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
  assert.match(await page.getByRole('button',{name:'サブカテゴリ',exact:true}).textContent(),/USBメモリ/);assert(await trigger.evaluate(e=>e===document.activeElement));
  await trigger.press('Space');await page.keyboard.press('Escape');assert(await trigger.evaluate(e=>e===document.activeElement));
 });
 await ctx.close();
 const touch=await context({touch:true});await touch.page.setViewportSize({width:1024,height:768});await load(touch.page);
 await check('tablet touch cascade/time wheel and native image input without capture',async()=>{
  const p=touch.page;await p.getByRole('button',{name:'カテゴリ',exact:true}).tap();await p.getByRole('group',{name:'カテゴリの候補',exact:true}).getByRole('button',{name:options.categories[0].name,exact:true}).tap();await p.getByRole('button',{name:'USBメモリ',exact:true}).tap();
  await p.getByRole('button',{name:'拾得時間',exact:true}).tap();const wheel=p.getByRole('listbox',{name:'時間帯',exact:true});await wheel.press('Home');await wheel.press('ArrowDown');await wheel.press('Enter');assert.equal(await readTimeSelection(p),'0');await chooseTime(p,'23');assert.equal(await readTimeSelection(p),'23');
  let picker=await openImagePicker(p,{touch:true});assert(picker.isMultiple());await picker.setFiles(photo('first.png'));
  picker=await openImagePicker(p,{touch:true});assert(picker.isMultiple());await picker.setFiles([photo('second.png'),photo('third.png')]);
  assert.equal(await imageCount(p),3);assert.equal(await p.locator('.lf-image-upload__item').count(),1);assert.equal(await p.locator('.lf-image-upload img[src^="blob:"]').count(),1);
  await p.getByRole('button',{name:'次の画像',exact:true}).tap();assert.match(await p.locator('.lf-image-viewer__navigation').textContent(),/3 \/ 3/);
  await p.getByRole('button',{name:'3枚目の画像を削除',exact:true}).tap();await p.getByRole('dialog',{name:'画像を削除しますか？',exact:true}).getByRole('button',{name:'削除する',exact:true}).tap();assert.equal(await imageCount(p),2);assert.match(await p.locator('.lf-image-viewer__navigation').textContent(),/2 \/ 2/);
  picker=await openImagePicker(p,{name:'2枚目を差し替え',touch:true});assert(!picker.isMultiple());await picker.setFiles(photo('replacement.png'));assert.equal(await imageCount(p),2);
  await confirmClear(p,true);await p.waitForFunction(()=>window.__urls.created.length===window.__urls.revoked.length);
 });await touch.ctx.close();
 await check('no unintended API or browser errors',async()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
} finally {
 await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,measurements,network,apiCalls,posts,unexpected,errors,mockedOptionsDelayMs:150,realBackend:false},null,2));await browser.close();
}
