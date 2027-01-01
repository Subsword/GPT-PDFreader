import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {database} from './tests/database.mjs'
import {createHash} from 'node:crypto'
import {PDFDocument} from 'pdf-lib'
import worker from './dist/server/index.js'
const load=f=>readFileSync('dist/client/'+f)
const template=JSON.parse(readFileSync('hosting.template.json','utf8'))
assert.deepEqual(template,{d1:'DB',r2:'BUCKET',capabilities:['mcp']})
if(existsSync('.openai/hosting.json')){
 const config=JSON.parse(readFileSync('.openai/hosting.json','utf8'))
 assert(config.project_id)
 assert.deepEqual(config,{project_id:config.project_id,...template})
}
assert(!readdirSync('dist',{recursive:true}).some(f=>/\.pdf$|demo-fixture|\bbooks\b|\bpages\b/i.test(f)))
const env={DB:database(),ASSETS:{fetch:req=>new Response(load(new URL(req.url).pathname.slice(1)))}}
async function rpc(method,params={},user='unit'){
 const headers=user?{'oai-authenticated-user-id':user}:{}
 const r=await worker.fetch(new Request('https://example.invalid/mcp',{method:'POST',headers,
 body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env)
 const {result}=await r.json()
 assert.equal(result.resultType,'complete')
 return result
}
const call=(name,args={},user)=>rpc('tools/call',{name,arguments:args},user)
assert.equal((await rpc('server/discover')).serverInfo.version,'19.9.2')
const tools=(await rpc('tools/list')).tools
assert.equal(tools.length,31)
for(const [n,ro] of [['read_reader_ink',true],['save_reader_ink',false],['read_directory',true],['edit_directory',false],['create_organize_job',false],['get_organize_batch',true],['propose_organize_batch',false],['get_organize_status',true],['apply_organize_job',false],['undo_organize_job',false]])assert.equal(tools.find(t=>t.name===n)?.annotations.readOnlyHint,ro)
assert.equal(tools[0]._meta.ui.resourceUri,'ui://widget/probability-reader-v19-9-2.html')
for(const uri of [tools[0]._meta.ui.resourceUri,...['19-9-1','19-9','19-8','19-7'].map(v=>'ui://widget/probability-reader-v'+v+'.html'),'ui://widget/probability-reader-v19-6-1-r5.html','ui://widget/probability-reader-v19-6-1-r4.html','ui://widget/probability-reader-v19-6-1-r3.html','ui://widget/probability-reader-v17-1.html','ui://widget/probability-reader-v15-5.html','ui://widget/probability-reader-v16.html','ui://widget/probability-reader-v17.html','ui://widget/probability-reader-v15-1.html','ui://widget/probability-reader-v15.html','ui://widget/probability-reader-v14.html']){
 const r=await rpc('resources/read',{uri})
 assert.equal(r.cacheScope,'private')
 assert.equal(r.contents[0].text,load('index.html').toString())
}
assert((await call('open_probability_reader')).structuredContent.shelf)
assert.deepEqual((await call('list_documents')).structuredContent,{documents:[],subjects:[],offline:false})
assert.deepEqual((await call('list_topics')).structuredContent.topics,[])
assert((await call('read_probability_page',{page:1})).isError)
assert((await call('list_documents',{},'')).isError)
assert((await call('add_category',{name:'sample'},'')).isError)
assert.equal((await call('add_category',{name:'sample'})).structuredContent.name,'sample')
assert.deepEqual((await call('list_documents',{},'other')).structuredContent.subjects,[])
assert((await call('pdf_component',{part:0}))._meta.data)
for(const path of ['/notes.pdf','/pages/1.json','/page/1.webp'])
 assert.equal((await worker.fetch(new Request('https://example.invalid'+path),env)).status,404)
// Import a newly generated blank page through the same interface as the empty shelf.
const memory=new Map();let sequence=0
env.BUCKET={
 async get(k){const item=memory.get(k);if(!item)return null
  return {etag:item.etag,body:item.data,json:()=>new Response(item.data).json(),text:()=>new Response(item.data).text(),arrayBuffer:()=>new Response(item.data).arrayBuffer()}},
 async put(k,data,{onlyIf}={}){if(onlyIf?.etagMatches&&memory.get(k)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch&&memory.has(k))return null
  const item={etag:String(++sequence),data};memory.set(k,item);return item},
 async delete(keys){for(const k of [keys].flat())memory.delete(k)}
}
const sha=b=>createHash('sha256').update(b).digest('hex')
const sample=await PDFDocument.create();sample.addPage([320,500])
const bytes=await sample.save(),fingerprint=sha(bytes)
const use=async (name,args)=>{const r=await call(name,args);assert(!r.isError,JSON.stringify(r.content));return r}
const imp=async a=>(await use('pdf_import',a)).structuredContent
const {id}=await imp({action:'start',subject:'sample',title:'Fixture',filename:'Fixture.pdf',bytes:bytes.length,pages:1,fingerprint})
await imp({action:'part',id,index:0,data:Buffer.from(bytes).toString('base64')})
await imp({action:'part',id,index:1,data:Buffer.from(JSON.stringify({page:1,width:320,height:500,image:'UklGR',spans:[]})).toString('base64')})
await imp({action:'finish',id})
// A fresh call from the same account sees progress for the imported edition.
const stamp=Date.now(),mark={book:id,fingerprint,page:1,zoom:1.2,x:0,y:.4}
const pref={key:'reading',value:JSON.stringify(mark),revision:stamp}
await use('save_preference',pref)
assert.deepEqual((await call('list_documents'))._meta.recent,[{...mark,subject:'sample',at:stamp}])
assert.deepEqual((await call('list_documents',{},'other'))._meta.recent,[])
assert((await call('save_preference',pref,'other')).isError)
assert((await call('save_preference',{...pref,value:JSON.stringify({...mark,page:2})})).isError)
await use('save_preference',{...pref,revision:stamp-1,value:JSON.stringify({...mark,zoom:2})})
assert.equal((await call('list_documents'))._meta.recent[0].zoom,1.2)
const args={book:id,fingerprint,index:0}
const r=await use('read_reader_ink',args)
assert.deepEqual(r._meta.widths,[320]);assert.equal(r._meta.href,'https://example.invalid/annotated/'+id+'.pdf')
assert.equal((await use('open_probability_reader',{book:id,page:1})).structuredContent.page,1)
const data=JSON.stringify({1:[{tool:0,width:1,color:'#e44242',points:[[.1,.1,.5],[.8,.8,.5]]}]})
const saved=await use('save_reader_ink',{...args,version:'',parts:1,upload:sha(data),data})
assert(saved.structuredContent.version)
const get=(route,owner)=>worker.fetch(new Request('https://example.invalid/'+route+'/'+id+'.pdf',
 {headers:owner?{'oai-authenticated-user-id':owner}:{}}),env)
const notes=await get('annotated','unit')
assert.equal(notes.status,200);const annotated=new Uint8Array(await notes.arrayBuffer())
assert.equal((await PDFDocument.load(annotated)).getPageCount(),1)
assert.notEqual(sha(annotated),fingerprint)
assert.equal(sha(new Uint8Array(await (await get('original','unit')).arrayBuffer())),fingerprint)
assert.equal((await get('annotated','other')).status,403);assert.equal((await get('annotated','')).status,403)
console.log('PASS: starter imports synthetic first PDF, opens, saves ink, retrieves separate annotated PDF; original unchanged, owner-only.')
env.DB.close()
console.log('PASS: empty Site, migrations in memory, MCP resources, auth, first category, account isolation')
