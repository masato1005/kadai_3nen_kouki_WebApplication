import test from 'node:test'
import assert from 'node:assert/strict'
import { foundImageSelectionError, foundImagePreviewError, FOUND_IMAGE_MAX_BYTES, IMAGE_COUNT_ERROR, IMAGE_FORMAT_ERROR, IMAGE_SIZE_ERROR } from '../src/pages/admin/foundItemImagePolicy.ts'
import { popupPosition } from '../src/components/ui/popupPosition.ts'
const file = (name, type, size = 10) => ({name,type,size})
for (const [name,type] of [['photo.jpg','image/jpeg'],['photo.jpeg','image/jpeg'],['photo.png','image/png'],['photo.heic','image/heic'],['photo.heif','image/heif'],['PHOTO.HEIC',''],['photo.heif','application/octet-stream']]) test(`D-07 accepts ${name}/${type || 'empty MIME'}`,()=>assert.equal(foundImageSelectionError([file(name,type)]),undefined))
for (const [name,type] of [['photo.gif','image/gif'],['photo.svg','image/svg+xml'],['photo.jpg','image/gif'],['not.txt','text/plain']]) test(`D-07 rejects ${name}/${type}`,()=>assert.equal(foundImageSelectionError([file(name,type)]),IMAGE_FORMAT_ERROR))
test('D-07 count: total3 valid, batch overflow rejected as a whole; replacement has one slot',()=>{
 const p=file('photo.png','image/png');assert.equal(foundImageSelectionError([p],2),undefined);assert.equal(foundImageSelectionError([p,p],2),IMAGE_COUNT_ERROR);assert.equal(foundImageSelectionError([p,p,p,p]),IMAGE_COUNT_ERROR)
})
test('D-07 inclusive byte boundary checks each file',()=>{
 const p=file('photo.png','image/png',FOUND_IMAGE_MAX_BYTES);assert.equal(foundImageSelectionError([p,p,p]),undefined);assert.equal(foundImageSelectionError([p,{...p,size:p.size+1}]),IMAGE_SIZE_ERROR)
})
test('HEIF preview fallback does not label the file corrupt or perform conversion',()=>{
 assert.match(foundImagePreviewError(file('p.heic','')),/ブラウザ/);assert.equal(foundImagePreviewError(file('p.jpg','image/jpeg')),undefined)
})
for(const[w,h]of[[390,400],[768,600],[1024,768],[1920,1080]])test(`popup stays inside ${w}x${h} near bottom/right`,()=>{
 const a={left:w-150,right:w-10,top:h-60,bottom:h-12,width:140},v={left:0,top:0,width:w,height:h};const p=popupPosition(a,v,516,424,{align:'auto'});assert.equal(p.align,'end');assert(p.top>=8);assert(p.left>=8);assert(p.left+p.width<=w-8);assert(p.top+Math.min(424,p.maxHeight)<=h-8);assert(p.top<a.top)
})
