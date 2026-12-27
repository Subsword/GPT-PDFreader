import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {PDFDocument,degrees} from 'pdf-lib'
import worker from '../dist/server/index.js'
import {database} from './database.mjs'
import {syncInk} from '../ink-sync.js'
import {trace} from '../ink-geometry.js'
import {annotate} from '../ink-pdf.mjs'
const hash=v=>createHash('sha256').update(v).digest('hex')
const catalog=JSON.parse(readFileSync('dist/client/books/catalog.json','utf8'))
const objects=new Map(),storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
let writes=0,offline=false,version=0
const env={DB:database(),ASSETS:{fetch:r=>new Response(readFileSync('dist/client'+new URL(r.url).pathname))},BUCKET:{
 async get(k){
   const o=objects.get(k)
   if(!o)return null
   return {etag:o.etag,json:async()=>JSON.parse(o.body),text:async()=>o.body,body:o.body,arrayBuffer:async()=>new Response(o.body).arrayBuffer()}
 },
 async put(k,body,{onlyIf}={}){
   if(offline)throw Error()
   if(onlyIf?.etagMatches&&objects.get(k)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch&&objects.has(k))return null
   const obj={etag:String(++version),body}
   if(k.endsWith('.pdf'))writes++
   objects.set(k,obj)
   return obj
 },
 async delete(keys){for(const key of [keys].flat())objects.delete(key)}
}}
const req=(path,user,opts={})=>worker.fetch(new Request('https://test.invalid/'+path,{...opts,headers:user?{'oai-authenticated-user-id':user}:{}}),env)
const invoke=async(name,args,user='A')=>{
 const res=await req('mcp',user,{method:'POST',body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name,arguments:args}})})
 return (await res.json()).result
}
const tool=async(...args)=>{
 const r=await invoke(...args)
 if(r.isError)throw Error(r.content[0].text)
 return r
}
const line=(tool,y,color,width=1)=>({tool,width,color,points:Array.from({length:41},(_,i)=>[.15+i*.0175,y,i/40])})
const strokes=[line(0,.23,'#e44242'),line(1,.41,'#245de6'),line(2,.6,'#182238'),line(3,.8,'#ffc331',6)]
const widths=s=>{let a=[];trace(s,(x,y,z,w)=>a.push(w));return a}
assert.equal(new Set(widths(strokes[0])).size,1)
assert(widths(strokes[1]).at(-1)>widths(strokes[1])[0]*5)
const sample=await PDFDocument.create()
for(const angle of [0,90,180,270]){
 const page=sample.addPage([460,600])
 page.setCropBox(30,40,400,520);page.setRotation(degrees(angle))
 page.drawText('V15.5  /  '+angle,{x:62,y:520,size:14})
}
const fixture=await sample.save()
mkdirSync('outputs/v15.5',{recursive:true})
const out='outputs/v15.5/'
writeFileSync(out+'geometry.pdf',await annotate(fixture,{1:strokes,2:strokes,3:strokes,4:strokes}))
const sync=()=>syncInk(tool,hash,()=>{})
const book=catalog.find(b=>b.key==='prob1')
const second=catalog.find(b=>b.key==='logic1')
const path='annotated/prob1.pdf'
const before=hash(readFileSync('dist/client/notes.pdf'))
const api=sync(),a=api.open(book),b=api.open(second)
await a.load();await b.load()
assert(a.loaded&&b.loaded)
assert.equal(a.href,"https://test.invalid/"+path)
assert.equal((await req(path,'A')).status,404)
assert.equal((await req(path,null)).status,403)
assert((await invoke('read_reader_ink',{book:book.key,fingerprint:book.fingerprint,index:0},null)).isError)
assert((await invoke('read_reader_ink',{book:book.key,fingerprint:'wrong',index:0})).isError)
a.pages={1:strokes,7:[line(0,.365,'#e44242',.6)]};a.checkpoint()
assert.equal(writes,0)
await Promise.all([a.save(),api.flush(),a.save()])
assert(!a.dirty&&a.version)
assert.equal(writes,1)
await api.flush()
assert.equal(writes,1)
const response=await req(path,'A')
assert.equal(response.status,200)
assert(decodeURIComponent(response.headers.get('Content-Disposition')).includes(book.title.replace(/[\\/\x00-\x1f]/g,'_')+'-笔记.pdf'))
writeFileSync(out+'synthetic-notes.pdf',new Uint8Array(await response.arrayBuffer()))
assert.equal((await req(path,'B')).status,404)
const copy=sync().open(book)
await copy.load()
assert.deepEqual(copy.pages,a.pages)
assert.deepEqual(b.pages,{})
b.pages={2:[strokes[1]]};b.checkpoint()
await api.flush()
assert.equal(writes,2)
assert.equal((await req('annotated/'+second.key+'.pdf','A')).status,200)
a.pages[7]=[strokes[1]];a.checkpoint()
offline=true;await a.save()
assert(a.dirty&&storage.has(a.key))
offline=false;await a.retry()
assert(!a.dirty&&!storage.has(a.key))
assert.equal(writes,3)
copy.pages[2]=[strokes[2]];copy.checkpoint();await copy.save()
assert(copy.dirty&&copy.conflict)
await copy.retry()
assert(!copy.conflict&&!copy.dirty&&copy.pages[2]&&copy.pages[7].some(x=>x.tool===1))
assert.equal(writes,4)
copy.pages[5]=Array.from({length:110},()=>strokes[0]);copy.checkpoint()
assert(JSON.stringify(copy.pages).length>64000)
await copy.save()
assert.equal(writes,5)
const fresh=sync().open(book)
await fresh.load()
assert.deepEqual(fresh.pages,copy.pages)
fresh.pages={};fresh.checkpoint()
await fresh.save()
assert.equal(writes,6)
const recovered=sync().open(book)
fresh.pages={1:[strokes[0]]};fresh.checkpoint()
await recovered.load()
assert.deepEqual(recovered.pages,fresh.pages)
assert(recovered.dirty)
const firstSave=recovered.save()
recovered.pages[7]=strokes;recovered.checkpoint()
const nextSave=recovered.save()
await Promise.all([firstSave,nextSave])
assert(!recovered.dirty)
assert.equal(writes,8)
const resume=sync().open(book)
await resume.load()
assert.deepEqual(resume.pages,recovered.pages)
resume.pages={};resume.checkpoint();await resume.save()
console.log('PASS draft recovery and edits queued while saving')
assert.equal(hash(readFileSync('dist/client/notes.pdf')),before)
assert.equal(hash(new Uint8Array(await (await req(path,'A')).arrayBuffer())),before)
// Exercise the existing upload path using only the in-memory rotation fixture.
const call=async args=>(await tool('pdf_import',args)).structuredContent
const {id}=await call({action:'start',subject:book.subject,title:'Rename',filename:'原名.pdf',
  bytes:fixture.length,pages:4,fingerprint:hash(fixture)})
await call({action:'part',id,index:0,data:Buffer.from(fixture).toString('base64')})
for(let page=1;page<=4;page++){
 const data=Buffer.from(JSON.stringify({page,width:1440,height:1200,image:'UklGR',spans:[]})).toString('base64')
 await call({action:'part',id,index:page,data})
}
await call({action:'finish',id})
const uploaded=sync().open({key:id,fingerprint:hash(fixture)})
await uploaded.load()
assert.deepEqual(uploaded.widths,[400,520,400,520])
uploaded.pages={3:strokes};uploaded.checkpoint()
await uploaded.save()
const file=await req('annotated/'+id+'.pdf','A')
assert.equal(file.status,200)
assert(decodeURIComponent(file.headers.get('Content-Disposition')).includes('原名-笔记.pdf'))
assert.equal((await req('annotated/'+id+'.pdf','B')).status,403)
assert.equal(hash(new Uint8Array(await (await req('original/'+id+'.pdf','A')).arrayBuffer())),hash(fixture))
assert.equal((await PDFDocument.load(await file.arrayBuffer())).getPageCount(),4)
console.log('PASS imported: original filename, physical sizes, private retrieval, original bytes')
env.DB.close()
console.log('PASS ink: pressure, 4 rotations generated, owner and book isolation, 2 source PDFs, resume, unchanged, retry, conflict, multiple chunks, erase-all, original unchanged')
