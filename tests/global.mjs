import assert from 'node:assert/strict'
import {database} from './database.mjs'
import {locator} from '../source.js'
import worker from '../dist/server/index.js'
export const DB=database()
export async function call(name,args={},owner='one'){
 const result=await (await worker.fetch(new Request('https://test.invalid/mcp',{method:'POST',
 headers:{'oai-authenticated-user-id':owner},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),{DB})).json()
 if(result.result.isError)throw Error(result.result.content[0].text)
 return result.result.structuredContent
}
const docs=(await call('list_documents')).documents
export const token=(i=0,p=1)=>locator(docs[i],p,{x:.12,y:.15,w:.45,h:.2})
const k=docs.findIndex(d=>d.subject!==docs[0].subject)
const list=async a=>(await call('list_knowledge',a)).items
const ids=[]
for(const i of [0,1,k]){
 const r=await call('save_knowledge',{confirmed:true,separate:true,question_id:token(i),question:'为什么',topic:'同名',answer:'普通资料',
 followups:[{question_id:token(i,2),question:'第二问',answer:'代入公式 P(A|B)'}]})
 ids.push(r.id)
}
const [id]=ids
const snapshot=()=>DB.prepare('select * from turns where owner=? order by request').bind('one').all().results
const before=snapshot()
const tree=()=>call('read_directory')
const d=await tree()
assert.deepEqual(d,await tree())
assert.equal(d.rows.filter(t=>t.name==='同名').length,2)
const matched=await list({query:'P(A|B)'})
assert.equal(matched.length,3)
assert(matched.every(x=>x.page===2&&x.sequence===11&&x.snippet.includes('P(A|B)')))
assert.equal((await list({subject:docs[0].subject})).length,2)
assert.equal((await list({book:docs[1].key})).length,1)
assert.equal((await list({page:1,book:docs[0].key,query:'P(A|B)'})).length,0)
assert.equal((await list({page:2,book:docs[1].key})).length,1)
const add=async(name,parent='',rest={})=>(await call('edit_directory',{name,parent,locked:false,revision:(await tree()).revision,...rest})).id
const a=await add('总览'),b=await add('分支',a),c=await add('同名',b)
await assert.rejects(add('总览',c,{id:a}))
await call('update_knowledge',{id,version:1,folders:[c,b]})
assert.equal((await list({folder:a})).length,1)
assert.equal((await list({query:'总览'})).length,1)
await add('新名','',{id:b,locked:true})
assert.equal((await list({query:'新名'})).length,1)
await assert.rejects(call('update_knowledge',{id,version:2,folders:[a]}))
await assert.rejects(call('get_knowledge',{id},'two'))
assert.equal((await call('list_knowledge',{},'two')).items.length,0)
assert.deepEqual(before,snapshot())
await call('change_shelf',{kind:'book',target:docs[0].key,action:'remove'})
assert((await list({book:docs[0].key}))[0].unavailable)
assert.equal((await call('get_knowledge',{id})).turns[1].answer,'代入公式 P(A|B)')
await call('change_shelf',{kind:'book',target:docs[0].key,action:'restore'})
await call('delete_knowledge',{id,version:2})
assert.equal((await list({folder:b})).length,0)
console.log('PASS V16 · 3 books / 2 subjects / 4 scopes, multi-page answer hit, legacy mapping, hierarchy, locks, dedup, original turns, owner and trash')

