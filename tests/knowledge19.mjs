import {DB,call,token} from './global.mjs'
import {localIndex,related,pair} from '../lookup.js'
import {markdown} from '../batch.js'
import assert from 'node:assert/strict'
const run=(name,args)=>call(name,args,'reader19'),uuid=()=>crypto.randomUUID()
const catalog=(await run('list_documents')).documents
const doc=name=>catalog.findIndex(t=>t.subject.includes(name))
const save=(subject,question,answer,extra={})=>run('save_knowledge',{confirmed:true,question_id:token(doc(subject)),question,answer,separate:true,...extra})
const math='概率论',logic='数字电路',physics='大学物理'
const A=await save(math,'条件概率如何算','先缩小样本空间',{topic:'概率基础',tags:['条件概率'],followups:[{question_id:token(doc(math),7),question:'为什么要除以分母',answer:'分母改变了样本空间，$P(A\\mid B)$，$x_{1}$'}]})
const B=await save(math,'条件概率的方向','P(B|A) 不是前式，x^1',{tags:['条件概率']})
const C=await save(math,'互斥事件和独立事件','不相同')
const D=await save(logic,'区分同步与异步','依赖原图，不猜波形')
const E=await save(physics,'电荷分布','条件概率仅为同名',{tags:['条件概率']})
const qa=()=>DB.prepare('SELECT * FROM turns WHERE owner=? ORDER BY request').bind('reader19').all().results
const before=qa()
const pref=(key,value,revision=0)=>run('save_preference',{key,value,revision})
await pref('rule:','简洁')
await pref('rule:'+math,'保留下标')
await assert.rejects(pref('rule:','覆盖'))
assert.equal((await call('read_directory',{},'other')).settings.length,0)
const info=id=>run('get_knowledge',{id})
const create=async(scope='all',target)=> (await run('create_organize_job',{scope,target,temporary:'仅本次',request:uuid(),actions:['study','folder','title','tags','duplicate']})).job
const next=job=>run('get_organize_batch',{job})
const submit=(job,batch,items)=>run('propose_organize_batch',{job,batch,items})
const job=await create()
await pref('rule:'+math,'以后新要求',1)
let batches=0
while(true){
 const b=await next(job)
 if(b.done)break
 batches++
 const subject=b.items[0].subject
 assert(b.items.every(r=>r.subject===subject))
 assert(b.requirements.includes('保留下标')===(subject===math))
 assert(b.requirements.includes('仅本次')&&b.requirements.includes('简洁'))
 const items=b.items.map(({id,version})=>({id,version,reason:'原文',...(id===A.id?{study:{summary:'缩小范围',formula:'$P(A\\mid B)$',sources:[11]},evidence:{sequence:11,quote:'分母改变了样本空间'}}:{title:'新名',evidence:{sequence:10,quote:'不存在的原文'}})}))
 if(subject===math){
   const forged=structuredClone(items);forged.find(r=>r.id===A.id).study.sources=[999]
   await assert.rejects(submit(job,b.batch,forged))
   await assert.rejects(submit(job,b.batch,items.map(t=>({...t,duplicate:E.id}))))
 }
 await submit(job,b.batch,items)
}
assert.equal(batches,3)
const status=job=>run('get_organize_status',{job})
const draft=(await status(job)).rows
assert.equal(draft.find(r=>r.id===A.id).draft.evidence.page,7)
assert.match(draft.find(r=>r.id===A.id).formatted,/<math/)
assert.equal(draft.find(r=>r.id===A.id).sources[0].round,2)
assert.equal(draft.find(r=>r.id===A.id).sources[0].page,7)
assert(draft.filter(r=>r.id!==A.id).every(r=>r.draft.uncertain))
await run('apply_organize_job',{job,action:'confirm',revision:0,selected:[A.id]})
assert.equal((await info(A.id)).study.summary,'缩小范围')
const reject=await create('subject',math),batch=await next(reject)
await submit(reject,batch.batch,batch.items.map(({id,version})=>({id,version,title:'新名',reason:'重复'})))
assert(!(await status(reject)).rows.find(t=>t.id===B.id).draft.title)
await run('apply_organize_job',{job:reject,action:'cancel'})
const text=markdown(await info(A.id),true)
assert(text.includes('第 7 页')&&text.includes('缩小范围')&&text.includes('P(A\\mid B)')&&!text.includes('电荷分布'))
assert(!markdown(await info(A.id),false).includes('缩小范围'))
let reads=0
const sync=localIndex(async(name,args)=>{if(args?.ids)reads+=args.ids.length;return {structuredContent:await run(name,args)}})
const idx=await sync()
await sync();assert.equal(reads,5)
const expected=[['P(A｜B)',A],['P(B|A)',B],['分母 样本空间',A],['同步异步',D],['第 7 页',A],['x_1',A],['x^1',B],['缩小范围',A],['不存在的词',null]]
for(const [query,want] of expected){
 const t=performance.now(),old=(await run('list_knowledge',{query})).items.slice(0,5),m=performance.now()
 const hits=idx.find(query,()=>true).sort((x,y)=>y.score-x.score).slice(0,5)
 console.log(query,'V17',old.length,(m-t).toFixed(2),'ms V19',hits.length,(performance.now()-m).toFixed(2),'ms')
 assert.equal(hits[0]?.id,want?.id)
 if(query==='P(A｜B)'){assert.equal(hits[0].sequence,11);assert.equal(hits[0].marks[0],'P(A\\mid B)')}
 if(query==='x_1')assert.equal(hits[0].marks[0],'x_{1}')
 if(query!=='分母 样本空间')assert(hits.length<=1)
}
assert.deepEqual(related(idx,A.id,new Set()).map(t=>t.id),[B.id])
assert(!related(idx,A.id,new Set([pair(A.id,B.id)])).length)
await run('undo_organize_job',{job})
assert.deepEqual((await info(A.id)).study,{})
await sync();assert.equal(reads,6)
const edit=(id,version,title)=>run('update_knowledge',{id,version,title})
const action=async(action,ids,target='')=>{
 const revision=(await run('read_directory')).revision
 const items=await Promise.all(ids.map(async id=>({id,version:(await info(id)).version})))
 const args={request:uuid(),action,items,target,revision}
 const preview=await run('preview_batch',args)
 const result=await run('edit_batch',args)
 assert.equal(preview.count,result.count)
 assert.deepEqual(await run('edit_batch',args),result)
 return result
}
const undo=request=>run('edit_batch',{action:'undo',request})
const pin=await action('pin',[A.id,B.id])
await edit(B.id,(await info(B.id)).version,'手工改过')
assert.equal((await undo(pin.request)).skipped.length,1)
assert.equal((await info(B.id)).title,'手工改过')
assert(!(await info(A.id)).pinned)
assert((await info(B.id)).pinned)
await assert.rejects(call('edit_batch',{action:'undo',request:pin.request},'other'))
for(const [op,arg] of [['add','新标签'],['remove','条件概率'],['move',(await info(C.id)).folders[0]],['trash','']]){
 const r=await action(op,[A.id],arg)
 assert.equal(r.count,1)
 if(op==='trash'){await sync();assert(!idx.rows.has(A.id));assert(!related(idx,B.id,new Set()).length)}
 if(op==='move')assert.equal((await info(A.id)).folders[0],arg)
 assert.equal((await undo(r.request)).count,1)
 assert.equal((await undo(r.request)).count,1)
 assert.deepEqual((await info(A.id)).tags,['条件概率'])
}
await sync();assert(idx.rows.has(A.id))
assert.deepEqual(before,qa())
const dest=(await info(A.id)).folders[0]
await run('edit_directory',{id:dest,name:'概率基础',parent:JSON.stringify([math]),locked:true,revision:0})
assert.equal((await action('pin',[A.id])).skipped[0].reason,'分类锁定')
for(let i=0;i<33;i++)await save(logic,'批量'+i,'原答'+i)
const ids=(await run('list_knowledge',{order:'created'})).items.map(t=>t.id)
ids.push(...(await run('list_knowledge',{order:'created',offset:30})).items.slice(0,3).map(t=>t.id))
const big=await action('add',ids,'分页')
assert.equal(big.count,33)
assert.equal((await undo(big.request)).count,33)
console.log('PASS V18–V19.2 · frozen rules, evidence, sources, skip/reject, formula direction, incremental index, links, locks, 33-row batch, undo conflict, Markdown, Q&A invariant')
DB.close()
