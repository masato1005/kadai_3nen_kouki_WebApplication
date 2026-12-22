import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
const source = await fs.readFile(new URL('../src/api/bookmarks.ts',import.meta.url),'utf8')
const js = ts.transpileModule(source
 .replace(/^import .* from '\.\/studentAuth'$/m,'class AuthApiError extends Error {}\nconst request=async()=>({});')
 .replace("import { photoUrl } from './studentItems'", "const photoUrl = value => typeof value === 'string' && value.startsWith('https://')"),
 {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText
const {bookmarkQuery,parseBookmarkPage}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const empty=()=>({itemNo:'',categoryId:'',subcategoryIds:[],colorIds:[]})
const publicItem={itemId:51,itemNo:123,academicYear:2026,displayState:'PUBLIC_HELD',available:true,category:'電子機器',subcategory:'マウス',colors:['黒'],thumbnailImageId:9,thumbnailUrl:'https://images.example.invalid/9'}
const restricted=displayState=>({...publicItem,displayState,available:false,category:null,subcategory:null,colors:null,thumbnailImageId:null,thumbnailUrl:null})
const page=items=>({items,page:0,size:20,totalElements:items.length,totalPages:items.length?1:0})
test('分類なしではpageだけを送信、所有者IDやsizeを追加しない',()=>assert.equal(bookmarkQuery(empty(),0),'page=0'))
test('同名パラメータを繰り返し、カテゴリなしの色検索にも対応する',()=>assert.equal(bookmarkQuery({...empty(),subcategoryIds:['2','3'],colorIds:['4','5']},1),'subcategoryIds=2&subcategoryIds=3&colorIds=4&colorIds=5&page=1'))
test('個別カテゴリのリクエスト',()=>assert.equal(bookmarkQuery({...empty(),categoryId:'7'},0),'categoryId=7&page=0'))
for(const id of ['0','-1','1.5','x',' 1','Infinity'])test('不正なカテゴリIDを送らない:'+id,()=>assert.throws(()=>bookmarkQuery({...empty(),categoryId:id},0)))
for(const p of [-1,0.5,NaN])test('不正ページ拒否:'+p,()=>assert.throws(()=>bookmarkQuery(empty(),p)))
for(const state of ['PUBLIC_HELD','PRIVATE_HELD','NOT_HELD'])test('displayStateを正しく復元:'+state,()=>{
 const item=state==='PUBLIC_HELD'?publicItem:restricted(state)
 assert.deepEqual(parseBookmarkPage(page([item]),false).items,[item])
})
for(const state of ['PRIVATE_HELD','NOT_HELD'])test('分類検索で制限カードを受け入れない:'+state,()=>assert.throws(()=>parseBookmarkPage(page([restricted(state)]),true)))
for(const field of ['category','subcategory','colors','thumbnailImageId','thumbnailUrl'])test('制限レスポンスの禁止値を拒否:'+field,()=>{
 const item=restricted('PRIVATE_HELD');item[field]=publicItem[field];assert.throws(()=>parseBookmarkPage(page([item]),false))
})
test('未知の追加情報をモデルに保持しない',()=>{
 const item={...publicItem,studentId:'OTHER_STUDENT',foundPlace:'SECRET'}
 assert.deepEqual(parseBookmarkPage(page([item]),false).items,[publicItem])
})
test('API順序を維持しNoや年度で再ソートしない',()=>{
 const items=[{...publicItem,itemId:8,itemNo:1,academicYear:2025},{...publicItem,itemId:2,itemNo:999,academicYear:2026}]
 assert.deepEqual(parseBookmarkPage(page(items),false).items,items)
})
test('0件を受理',()=>assert.equal(parseBookmarkPage(page([]),false).totalPages,0))
for(const bad of [null,{},page([{}]),{...page([]),size:10},{...page([]),page:-1},{...page([]),totalElements:-1}])test('不正レスポンスを拒否:'+JSON.stringify(bad),()=>assert.throws(()=>parseBookmarkPage(bad,false)))
