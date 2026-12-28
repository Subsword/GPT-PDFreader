// Synthetic local entry-point regression; no ChatGPT transcript or real account is used.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {database} from './database.mjs'
import {locator} from '../source.js'
import {savePlan,reconcile} from '../recent-save.js'
const db=database()
try{
 const tool=async(name,args)=>{const res=await worker.fetch(new Request('https://example.invalid/mcp',{method:'POST',
   headers:{'oai-authenticated-user-id':'release-test'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),{DB:db})
   const {result}=await res.json();if(result.isError)throw Error(result.content[0].text);return result}
 const docs=(await tool('list_documents',{})).structuredContent.documents,book=docs[0]
 assert.equal(book.toc,undefined) // use the actual shelf summary, not a full catalog record
 const r={id:locator(book,1,{x:.1,y:.1,w:.4,h:.2}),question:'Synthetic question',page:1}
 assert.match(savePlan(r,false,docs).text,/仅保存这一轮/)
 r.pending=savePlan(r,true,docs);assert.match(r.pending.text,/followups/);assert.equal(r.pending.append,false)
 // A UI request is not a save: remain pending until the Worker confirms it.
 await reconcile(r,tool);assert(r.pending);assert(!r.note)
 const save=async(a)=>(await tool('save_knowledge',{confirmed:true,...a})).structuredContent
 const first=await save({question_id:r.id,question:r.question,answer:'Synthetic first answer.'})
 await reconcile(r,tool);assert.equal(r.note.id,first.id);assert.match(r.reason,/仅确认保存一轮/)
 const add=r.pending=savePlan(r,true,docs);assert.equal(add.target,first.id);assert(add.append);assert.notEqual(add.key,r.id)
 const append={id:first.id,version:first.version,question_id:add.key,question:'Synthetic follow-up A',answer:'Answer A',
   followups:[{question:'Synthetic follow-up B',answer:'Answer B'}]}
 const updated=await save(append);await reconcile(r,tool);assert.equal(r.state,'已补存追问');assert.equal(r.note.id,first.id)
 assert.equal((await save(append)).version,updated.version) // duplicate delivery returns receipt
 const read=async()=>(await tool('get_knowledge',{id:first.id})).structuredContent.turns.map(x=>[x.question,x.answer])
 const expected=[[r.question,'Synthetic first answer.'],[append.question,append.answer],['Synthetic follow-up B','Answer B']]
 assert.deepEqual(await read(),expected)
 const fresh=savePlan(r,true,docs)
 await assert.rejects(save({...append,question_id:fresh.key,version:updated.version}),/重复问答/)
 await assert.rejects(save({...append,question_id:fresh.key,version:updated.version,question:'C',answer:'c',followups:[{question:'C',answer:'c'}]}),/重复问答/)
 assert.deepEqual(await read(),expected)
 console.log('PASS v2.1: single and multi-turn plans, no premature receipt, partial receipt, append to same note, retry, duplicate rejection and preserved originals.')
}finally{db.close()}
