import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.UI_PREVIEW_URL || 'http://127.0.0.1:5187').origin
const evidence = process.env.UI_EVIDENCE_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'ui-alignment-'))
await fs.mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const results = [], calls = [], errors = [], metrics = []
async function check(name, action) { try { await action(); results.push({ name, pass: true }) } catch (e) { results.push({ name, pass: false, error: e.stack }); throw e } }
const main = await (await fetch(origin + '/src/main.tsx')).text()
const navigation = await (await fetch(origin + '/src/components/layout/Navigation.tsx')).text()
function dependency(source, name) {
  const url = source.match(new RegExp('([A-Za-z0-9_@%:/.\u0080-\uFFFF~-]+/deps/' + name + '\\.js\\?v=[^"\']+)'))?.[1]
  assert(url); return url
}
// This HTML exists only in the test's route interceptor. It adds no application route.
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;background:white}#reference{width:364px}#toast-reference{width:791px}.comparison{display:flex;gap:24px;flex-wrap:wrap}</style>
<script type="module">import * as R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;</script></head>
<body><div id="root"></div><script type="module">
import React from '${dependency(main, 'react')}';import ReactDOM from '${dependency(main, 'react-dom_client')}';
import {MemoryRouter} from '${dependency(navigation, 'react-router-dom')}';
import {AdminHeader} from '/src/components/layout/AdminHeader.tsx';import {StudentHeader} from '/src/components/layout/StudentHeader.tsx';
import {AppButton} from '/src/components/CustomButton.tsx';import {Select} from '/src/components/ui/Select.tsx';
import {ConfirmDialog} from '/src/components/ui/ConfirmDialog.tsx';import {Toast,ToastRegion} from '/src/components/ui/Toast.tsx';
import {ItemCard} from '/src/components/items/ItemCard.tsx';import {itemFixtures} from '/src/pages/dev/itemFixtures.ts';
import '/src/styles/tokens.css';import '/src/styles/themes.css';
const {createRoot}=ReactDOM;const h=React.createElement,params=new URLSearchParams(location.search),mode=params.get('mode'),theme=params.get('theme')||'admin';
function Fixture(){const [pending,setPending]=React.useState(false);const [stackOpen,setStackOpen]=React.useState(true);const item={...itemFixtures[10].item,itemNo:1234};
if(mode==='header')return h(MemoryRouter,{initialEntries:[theme==='admin'?'/admin/register':'/student/items']},h(theme==='admin'?AdminHeader:StudentHeader,{userLabel:theme==='admin'?'管理者':'24f000',onLogout:()=>{}}));
if(mode==='input')return h('div',{id:'reference'},h(Select,{options:[{value:'',label:'選択'}]}));
if(mode==='button')return h(AppButton,{label:'登録する',variant:'black'});
if(mode==='toast')return h('div',{id:'toast-reference'},h(ToastRegion,{position:'inline'},h(Toast,{title:'遺失物を登録しました',message:'確認のメールを送信したのでメールを見れるか確認してください',onDismiss:()=>{}})));
if(mode==='confirm')return h(ConfirmDialog,{open:true,title:'拾得物を登録しますか？',message:'登録すると拾得物ナンバーが確定し、リストに追加されます。拾得物情報は後から変更できます。',confirmLabel:'登録する',theme,onConfirm:()=>{},onCancel:()=>{}});
if(mode==='stack')return h(React.Fragment,null,h('button',{id:'unmount-regions',onClick:()=>setStackOpen(false)},'通知見本を閉じる'),...(stackOpen?['student','admin']:[]).map(t=>h('div',{key:t,'data-ui-theme':t},h(ToastRegion,{'aria-label':t+' stack'},h(Toast,{title:'操作を確認しました',message:'固定データの通知です。',onDismiss:()=>{}})))));
if(mode==='card')return h(ItemCard,{item:{...item,category:'カテゴリ',subcategory:'サブカテゴリ',colors:['色']},onOpen:()=>{},onBookmarkChange:()=>{}});
return h('div',{className:'ui-theme','data-ui-theme':theme},h('div',{className:'comparison'},h(ItemCard,{item,onOpen:()=>{},onBookmarkChange:async()=>{setPending(true);await new Promise(resolve=>setTimeout(resolve,1000));setPending(false);throw Error('fixture failure')}}),h(ItemCard,{item:{itemId:99,itemNo:1235,academicYear:2026,displayState:'PRIVATE_HELD'},onOpen:()=>{}})),h('output',{id:'pending'},String(pending)));
}createRoot(document.getElementById('root')).render(h(Fixture));</script></body></html>`
try {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block', colorScheme: 'light' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || url.pathname.startsWith('/api/')) { calls.push(url.origin + url.pathname); return route.abort() }
    if (url.pathname === '/__ui-alignment__') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    return route.continue()
  })
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message))
  for (const [mode, selector, expected] of [
    ['header','.lf-header',[1920,103]],['input','.lf-select',[364,66]],['button','.app-button',[322,88]],
    ['card','.lf-item-card',[380,375]],['toast','.lf-toast',[791,163]],['confirm','.lf-confirm-dialog',[885,335]],
  ]) await check(`Figma same content / natural dimensions: ${mode}`, async () => {
    await page.goto(origin + '/__ui-alignment__?mode=' + mode);await page.locator(selector).waitFor();await page.evaluate(()=>document.fonts.ready)
    const element=page.locator(selector),box=await element.boundingBox()
    assert(Math.abs(box.width-expected[0])<1);assert.equal(box.height,expected[1])
    metrics.push({mode,width:box.width,height:box.height})
    // Capture Default state like Figma; focus behavior is exercised separately.
    if(mode==='confirm')await page.evaluate(()=>document.activeElement?.blur())
    await element.screenshot({path:path.join(evidence,`reference-${mode}.png`)})
    if(mode==='header'){
      const cdp=await context.newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('CSS.enable')
      const {root}=await cdp.send('DOM.getDocument');const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.lf-header__brand'})
      metrics.push({mode:'actual-font',...(await cdp.send('CSS.getPlatformFontsForNode',{nodeId}))});await cdp.detach()
    }
  })
  for (const [width,height] of [[1920,1080],[1440,900],[1024,768],[768,1024]]) {
    await page.setViewportSize({width,height})
    for(const theme of ['student','admin']) await check(`${theme} ${width}: header and long category detail`, async()=>{
      await page.goto(origin+'/__ui-alignment__?mode=header&theme='+theme);await page.locator('.lf-header').waitFor()
      if(width>1600)assert.equal((await page.locator('.lf-header').boundingBox()).height,103)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.goto(origin+'/ui-preview');await page.locator(`[data-item-theme="${theme}"]`).waitFor()
      const card=page.locator(`[data-item-theme="${theme}"] [data-item-state="long"] .lf-item-card`)
      const classification=card.locator('.lf-item-card__classification'),full=await classification.textContent()
      const css=await classification.evaluate(e=>({ellipsis:getComputedStyle(e).textOverflow,nowrap:getComputedStyle(e).whiteSpace,clipped:e.scrollWidth>e.clientWidth}))
      assert.deepEqual(css,{ellipsis:'ellipsis',nowrap:'nowrap',clipped:true});assert.equal((await card.boundingBox()).height,width>1600?375:331)
      await card.locator('.lf-item-card__open').click();const detail=page.locator('.lf-item-detail-modal[open] h4').first()
      assert.equal(await detail.textContent(),full);assert.equal(await detail.evaluate(e=>getComputedStyle(e).textOverflow),'clip')
      await page.keyboard.press('Escape')
    })
  }
  await page.setViewportSize({width:1440,height:900})
  await page.emulateMedia({reducedMotion:'reduce'})
  for(const theme of ['student','admin'])await check(`${theme}: pending/error toast outside cards, spinner gap and shared stack`,async()=>{
    await page.goto(origin+'/__ui-alignment__?mode=operation&theme='+theme);await page.locator('.lf-item-card').last().waitFor()
    const cards=page.locator('.lf-item-card'),before=await cards.evaluateAll(nodes=>nodes.map(e=>({height:e.offsetHeight,width:e.offsetWidth,top:e.offsetTop})))
    await page.locator('.lf-item-card__bookmark').click();await page.locator('#pending').filter({hasText:'true'}).waitFor()
    const toast=page.locator('.lf-toast'),loading=toast.locator('.lf-loading')
    assert.equal(await cards.locator('.lf-toast,.lf-loading').count(),0)
    const spinner=await loading.locator('.app-button__spinner').boundingBox(),text=await loading.locator('span').last().boundingBox()
    assert(text.x>=spinner.x+spinner.width+11)
    assert.equal(await loading.evaluate(e=>getComputedStyle(e).color),theme==='student'?'rgb(43, 108, 176)':'rgb(221, 107, 32)')
    assert((await toast.boundingBox()).y>=16);await toast.screenshot({path:path.join(evidence,theme+'-pending-toast.png')})
    assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(e=>({height:e.offsetHeight,width:e.offsetWidth,top:e.offsetTop}))),before)
    await page.locator('.lf-toast[data-tone="error"]').waitFor();assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(e=>({height:e.offsetHeight,width:e.offsetWidth,top:e.offsetTop}))),before)
    await page.locator('.lf-toast button').click();assert.equal(await toast.count(),0)
  })
  await check('fixed regions share a stack and unmount releases the host',async()=>{await page.goto(origin+'/__ui-alignment__?mode=stack');await page.locator('.lf-toast').last().waitFor();assert.equal(await page.locator('.lf-toast-viewport').count(),1);const boxes=await page.locator('.lf-toast').evaluateAll(nodes=>nodes.map(e=>{const b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom}}));assert.equal(boxes.length,2);assert(boxes[1].top>=boxes[0].bottom+15);await page.screenshot({path:path.join(evidence,'toast-stack.png')});await page.locator('#unmount-regions').click();await page.locator('.lf-toast-viewport').waitFor({state:'detached'});assert.equal(await page.locator('.lf-toast-viewport').count(),0)})
  await check('preview has no unrelated shipping copy, API calls or runtime errors',async()=>{await page.goto(origin+'/ui-preview');await page.locator('.item-preview').waitFor();assert(!/送料無料/.test(await page.textContent('body')));assert.deepEqual(calls,[]);assert.deepEqual(errors,[])})
  await context.close()
} finally {
  await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify({results,metrics,calls,errors},null,2))
  await browser.close();console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,evidence}))
}
