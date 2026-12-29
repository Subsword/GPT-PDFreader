// End-to-end synthetic data only: Python preparation -> MCP upload/manage -> web sync.
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {PDFDocument} from 'pdf-lib'
import worker from '../dist/server/index.js'
import {database} from './database.mjs'

const root=await mkdtemp(join(tmpdir(),'reader-import-check-')),DB=database(),objects=new Map()
const env={DB,BUCKET:{
 async put(k,v,o={}){if(o.onlyIf?.etagDoesNotMatch==='*'&&objects.has(k))return null;objects.set(k,v);return {etag:'ok'}},
 async get(k){return objects.has(k)?new Response(objects.get(k)):null}
}}
const origin='https://sample.invalid',web='/api/reader',mcp='/mcp',owner='sample-a',other='sample-b'
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const send=(name,args={},user=owner,path=mcp,site=origin,method='tools/call')=>worker.fetch(new Request(origin+path,{
 method:'POST',headers:{'Content-Type':'application/json',Origin:site,...(user?{'oai-authenticated-user-id':user}:{})},
 body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{name,arguments:args}})
}),env)
const call=async(...args)=>(await (await send(...args)).json()).result
const ok=async(...args)=>{const x=await call(...args);assert(x&&!x.isError,JSON.stringify(x?.content));return x}
const fail=async(...args)=>assert((await call(...args))?.isError)
const list=async(user=owner)=>(await ok('list_documents',{},user,web)).structuredContent.documents
async function upload(n,title,subject){
 const pdf=await PDFDocument.create()
 for(let page=1;page<=2;page++)pdf.addPage([320,500]).drawText('Synthetic '+n+' / '+page)
 const path=join(root,'sample-'+n+'.pdf'),out=join(root,'parts-'+n)
 await writeFile(path,await pdf.save())
 execFileSync(process.env.PYTHON||'python',['prepare_pdf.py',path,subject,title,out],{stdio:'pipe',env:{...process.env,PYTHONIOENCODING:'utf-8'}})
 const start=JSON.parse(await readFile(join(out,'start.json'),'utf8'))
 const imp=a=>ok('import_pdf',a)
 await fail('import_pdf',start,'')
 const {id,parts}= (await imp(start)).structuredContent
 assert.equal((await list()).some(b=>b.key===id),false)
 await fail('import_pdf',{action:'finish',id})
 for(let index=0;index<parts+start.pages;index++){
  const part={action:'part',id,index,data:await readFile(join(out,index+'.part'),'ascii')}
  if(index===0)await fail('import_pdf',part,other)
  if(n===3&&index===parts){
   // Two renderers may submit different previews of the same PDF.
   const alternate=JSON.parse(Buffer.from(part.data,'base64'));alternate.spans=[]
   const alt={...part,data:Buffer.from(JSON.stringify(alternate)).toString('base64')}
   const [a,b]=await Promise.all([call('import_pdf',part),call('import_pdf',alt)])
   assert(!a.isError&&b.isError,'conflicting retry must keep the first preview')
  }else await imp(part)
  if(index===0){await imp(part);assert.equal((await imp(start)).structuredContent.progress,1)}
 }
 if(n===2){
  // Simulate storage returning damaged bytes before finish, not a live service.
  const key='reader/'+owner+'/'+id+'/0',old=objects.get(key)
  const damaged=new Uint8Array(old);damaged[damaged.length-1]^=1;objects.set(key,damaged)
  await fail('import_pdf',{action:'finish',id})
  assert.equal((await imp(start)).structuredContent.progress,0)
  for(let index=0;index<parts+start.pages;index++)await imp({action:'part',id,index,data:await readFile(join(out,index+'.part'),'ascii')})
  assert(objects.has('reader/'+owner+'/'+id+'/retry-1/0'))
 }
 await imp({action:'finish',id});assert((await imp(start)).structuredContent.complete)
 const book=(await list()).find(b=>b.key===id);assert(book&&book.fingerprint===start.fingerprint)
 const original=await worker.fetch(new Request(origin+'/original/'+id+'.pdf',{headers:{'oai-authenticated-user-id':owner}}),env)
 assert.equal(digest(new Uint8Array(await original.arrayBuffer())),digest(await readFile(path)))
 for(let page=1;page<=2;page++){
  const data=(await ok('read_probability_page',{book:id,page},owner,web))._meta.preview
  assert.equal(data.page,page);assert(data.image.startsWith('UklGR'));assert(data.spans.length>0)
 }
 return book
}
try{
 assert.equal((await send('list_documents',{},'',web)).status,401)
 assert.equal((await send('list_documents',{},owner,web,'https://elsewhere.invalid')).status,403)
 assert.equal((await (await send('',{},owner,web,origin,'tools/list')).json()).error.code,-32601)
 const subject='Synthetic library',otherSubject='Synthetic alternate',baseline=await list(other)
 await ok('add_category',{name:subject},owner,web);await ok('add_category',{name:otherSubject},owner,web)
 const old=await upload(1,'模块10 A',subject),b2=await upload(2,'模块02 B',subject),guide=await upload(3,'阅读指引',subject),next=await upload(4,'模块10 C',subject),foreign=await upload(5,'模块10 D',otherSubject)
 const rows=(await list()).filter(b=>b.subject===subject)
 assert.equal(rows[0].key,guide.key);assert(guide.guide);assert.equal(rows[1].key,b2.key);assert.deepEqual(rows.slice(2).map(b=>b.module),[10,10])
 const fields={target:old.key,fingerprint:old.fingerprint},replace={action:'replace',...fields,replacement:next.key,newFingerprint:next.fingerprint}
 await fail('manage_pdf',replace,other);await fail('manage_pdf',{...replace,newFingerprint:old.fingerprint})
 for(const b of [b2,foreign])await fail('manage_pdf',{...replace,replacement:b.key,newFingerprint:b.fingerprint})
 assert((await list()).some(b=>b.key===old.key))
 await ok('manage_pdf',replace);await ok('manage_pdf',replace)
 assert(!(await list()).some(b=>b.key===old.key));assert((await list()).some(b=>b.key===next.key))
 await ok('manage_pdf',{action:'restore',...fields});assert((await list()).some(b=>b.key===old.key))
 await ok('manage_pdf',{action:'remove',...fields});assert(!(await list()).some(b=>b.key===old.key))
 assert.deepEqual(await list(other),baseline)
 console.log('PASS: 5 synthetic PDFs / 10 pages prepared, imported via MCP, refreshed via web, sorted, replaced, restored and owner-isolated.')
}finally{DB.close();await rm(root,{force:true,recursive:true})}
