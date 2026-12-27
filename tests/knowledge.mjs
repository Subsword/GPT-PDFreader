import assert from 'node:assert/strict'
import {database} from './database.mjs'
import {locator,resolveSource} from '../source.js'
import {knowledge} from '../knowledge.mjs'
import worker from '../dist/server/index.js'
const DB=database()
async function request(name,args={},user='reader',env={DB}){
 const response=await worker.fetch(new Request('https://test.invalid/mcp',{method:'POST',
  headers:user?{'oai-authenticated-user-id':user}:{},body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name,arguments:args}})}),env)
 return (await response.json()).result
}
const call=async(...params)=>{
 const result=await request(...params)
 assert(!result.isError,result.content[0].text)
 return result.structuredContent
}
const fails=async(...params)=>assert.equal((await request(...params)).isError,true)
const book=(await call('list_documents')).documents[0]
const rect={x:.11,y:.22,w:.45,h:.19},token=()=>locator(book,7,rect)
const first={question_id:token(),confirmed:true,question:'为什么分母是 P(B)？',answer:'只看 **B** 内的结果。\n\n$$P(A\\mid B)=\\frac{P(AB)}{P(B)}$$\n\n|条件|分母|\n|---|---|\n|B|P(B)|\n\n<img src=x onerror=alert(1)> ![图](https://test.invalid/)',tags:['分母']}
const save='save_knowledge',list='list_knowledge',get='get_knowledge'
await fails(save,first,'')
await fails(save,{...first,owner:'someone'})
await fails(save,{...first,confirmed:false})
await fails(save,{...first,question_id:first.question_id.replace('-7-','-19-')})
await fails(save,{...first,question_id:first.question_id.replace('-5600-','-10001-')})
assert.equal((await call(list)).items.length,0)
const initial=await Promise.all([call(save,first),call(save,first)])
assert.deepEqual(initial[0],initial[1])
const {id,topic,version,source}=initial[0]
assert.equal(topic,'条件概率')
assert.equal(version,1);assert.equal(source.page,7);assert.deepEqual(source.rect,rect)
assert.equal((await call(list,{question_id:first.question_id})).items.length,1)
assert.equal((await call(list,{},'other')).items.length,0)
await fails(get,{id},'other')
const review=await request(get,{id,render:true})
assert.equal(review.structuredContent.turns[0].answer,first.answer)
const html=review._meta.formatted[0]
assert.match(html,/<math/);assert.match(html,/<mfrac/);assert.match(html,/<table>/)
assert.doesNotMatch(html,/<img|<script|<a /)
await fails(save,{...first,question_id:token()})
const second=await call(save,{...first,question_id:token(),question:'交换条件后呢？',topic:'条件概率公式'})
assert.equal(second.topic,topic);assert.notEqual(second.id,id)
const append={id,version,question_id:first.question_id,confirmed:true,question:'换一种方法？',answer:'第二种解法',followups:[{question:'为什么？',answer:'只取选中的后续解释'}]}
assert.equal((await call(save,append)).version,2)
assert.equal((await call(save,append)).version,2)
assert.deepEqual((await call(get,{id})).turns.map(t=>t.answer),[first.answer,'第二种解法','只取选中的后续解释'])
const update='update_knowledge'
await fails(update,{id,version:1,pinned:true})
await fails(update,{id,version:2,pinned:true},'other')
await call(update,{id,version:2,topic:'手动整理',title:'分母的意义',tags:['复习'],pinned:true})
assert.equal((await call(list,{query:'分母',tag:'复习',page:7})).items[0].pinned,true)
await call('delete_knowledge',{id,version:3})
await fails(get,{id});await fails(save,first)
assert.equal((await call(list,{deleted:true})).items[0].id,id)
await call('restore_knowledge',{id,version:4})
assert.equal((await call(get,{id})).topic,'手动整理')
assert.deepEqual((await call(get,{id})).tags,['复习'])
const physics={...book,subject:'物理',key:'phys1',title:'测试书',toc:[['实验',7]]}
const result=await knowledge(save,{...first,question_id:locator(physics,7,rect)},DB,'reader',[book,physics])
assert.equal(result.structuredContent.source.subject,'物理')
assert.equal((await call(list,{book:book.key})).items.length,2)
assert.equal((await call(list,{subject:'物理'})).items.length,1)
assert(!resolveSource([{...book,fingerprint:'0'.repeat(64)}],first.question_id))
await fails(list,{},'reader',{})
DB.close()
console.log('PASS: p7 save/read, auth, isolation, replay, topics, selective append, MathML, edit, recycle, version, second subject, offline DB')
