import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {database} from './tests/database.mjs'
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
assert.equal((await rpc('server/discover')).serverInfo.version,'15.1.0')
const tools=(await rpc('tools/list')).tools
assert.equal(tools.length,15)
for(const uri of [tools[0]._meta.ui.resourceUri,'ui://widget/probability-reader-v14.html']){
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
env.DB.close()
console.log('PASS: empty Site, migrations in memory, MCP resources, auth, first category, account isolation')
