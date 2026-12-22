import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

const source = await fs.readFile(new URL('../src/api/studentItems.ts', import.meta.url), 'utf8')
let sequence = 0
async function client(response) {
  const isolated = source.replace(/^import .* from '\.\/studentAuth'$/m,
    `class AuthApiError extends Error {}\nconst request=async()=>(${JSON.stringify(response)}); const getCsrfToken=async()=>({});`)
  const js = ts.transpileModule(isolated, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(js + `\n//${sequence++}`).toString('base64')}`)
}
const item = { itemId:1,itemNo:101,academicYear:2026,category:'傘',subcategory:null,colors:['黒'],
  thumbnailImageId:1,thumbnailUrl:'https://images.example.invalid/1',imageIds:[1],images:[{imageId:1,url:'https://images.example.invalid/1'}] }
for (const audience of ['student','adminPreview']) {
  for (const bookmark of [true,false,null]) {
    test(`${audience} accepts only its API bookmark contract: ${bookmark}`, async()=>{
      const value={...item,isBookmarked:bookmark}
      const accepted=audience==='student'?typeof bookmark==='boolean':bookmark===null
      const list=await client({items:[value],page:0,size:20,totalElements:1,totalPages:1})
      const detail=await client(value)
      const query={itemNo:'',categoryId:'',subcategoryIds:[],colorIds:[]}
      if(accepted){
        assert.equal((await list.searchStudentItems(query,0,audience)).items[0].isBookmarked,bookmark)
        assert.equal((await detail.getPublicItem(1,audience)).isBookmarked,bookmark)
      } else {
        await assert.rejects(list.searchStudentItems(query,0,audience))
        await assert.rejects(detail.getPublicItem(1,audience))
      }
    })
  }
}
test('shared No search excludes classification and preserves page',async()=>{
  const api=await client({})
  assert.equal(api.studentSearchQuery({itemNo:'101',categoryId:'2',subcategoryIds:['10'],colorIds:['1']},1),'itemNo=101&page=1')
})
