// Entirely synthetic fixtures; no OS stylus hardware or account required.
import assert from 'node:assert/strict'
import {database} from './database.mjs'
import {recentReading,saveReading} from '../reading.mjs'
import {penSurface,prefs} from '../pen-input.js'
const db=database();let assertions=0
const same=(a,b)=>{assert.deepEqual(a,b);assertions++}
const reject=async(p)=>{await assert.rejects(p);assertions++}
const docs=Array.from({length:6},(_,i)=>({key:'audit-book'+i,subject:'demo'+Math.min(i,4),fingerprint:'demo-fingerprint'+i,pages:3}))
const mark=(i,page,at,owner='a',additional={})=>saveReading(db,owner,docs,{revision:at,value:JSON.stringify({book:docs[i].key,fingerprint:docs[i].fingerprint,page,zoom:1.2,x:.4,y:.5,...additional})})
const list=(owner='a',d=docs)=>recentReading(db,owner,d)
same(await list(),[])
for(let i=0;i<5;i++)await mark(i,2,100+i)
same((await list()).map(x=>x.book),[4,3,2,1].map(i=>docs[i].key))
await mark(5,3,109);same((await list()).map(x=>x.book),[5,3,2,1].map(i=>docs[i].key))
await mark(4,1,108);same((await list())[0].book,docs[5].key)
same((await list())[0].page,3);same((await list())[0].zoom,1.2)
same(await list('b'),[]);await mark(5,1,110,'b');same((await list('b'))[0].page,1);same((await list())[0].page,3)
same((await list('a',docs.filter((d,i)=>i!==5))).length,3)
same((await list('a',docs.map(d=>({...d,fingerprint:d.fingerprint+'-new'})))).length,0)
same((await list('a',docs.map(d=>({...d,pages:1})))).length,0)
for(const [page,at,d] of [[0,119,{}],[4,119,{}],[1,119,{zoom:4}],[1,119,{x:-.1}],[1,119,{y:6}],[1,0,{}],[1,119,{fingerprint:'stale'}]])await reject(mark(0,page,at,'a',d))
await Promise.all([mark(1,2,200),mark(2,3,201),mark(3,2,202)]);same((await list()).map(x=>x.book),[3,2,1,5].map(i=>docs[i].key));db.close()
console.log('PASS recent reading assertions',assertions)
const before=assertions
globalThis.window=new EventTarget;globalThis.document=new EventTarget
const cap=new Set;const c={setPointerCapture:i=>cap.add(i),hasPointerCapture:i=>cap.has(i),releasePointerCapture:i=>cap.delete(i)}
let enabled=true,seq=[]
const stop=penSurface(c,()=>enabled,(e,p)=>seq.push(p?'pen':'finger'),()=>seq.push('move'),()=>seq.push('end'),()=>seq.push('discard'))
const p=(kind,type,id,extras)=>c['onpointer'+kind]({clientX:5,clientY:6,width:2,height:2,button:0,pointerType:type,pointerId:id,pressure:.5,timeStamp:15,preventDefault(){},...extras})
const take=()=>seq.splice(0)
p('down','pen',1);p('move','pen',1);p('up','pen',1);same(take(),['pen','move','end']);same(cap.size,0)
for(const type of ['stylus','eraser',3]){p('down',type,2);p('up',type,2);same(take(),['pen','end'])}
p('down','touch',2,{tiltX:17});p('up','touch',2);same(take(),['pen','end'])
p('down','touch',3,{pressure:.3});p('move','touch',3,{pressure:.45});p('up','touch',3);same(take(),['pen','move','end'])
p('down','touch',7,{width:58});p('move','touch',7,{clientX:28});p('up','touch',7);same(take(),[])
p('down','touch',8);p('move','touch',8,{clientX:10});p('up','touch',8);same(take(),[])
prefs.penOnly=false;p('down','touch',9,{width:9});p('move','touch',9,{width:9,clientX:10});p('down','pen',10);p('up','touch',9);p('up','pen',10);same(take(),['finger','move','discard','pen','end'])
p('down','pen',11);p('down','pen',12);p('up','pen',12);same(take(),['pen','end','pen','end'])
p('down','pen',15);p('cancel','pen',15);p('down','pen',16);p('up','pen',16);same(take(),['pen','end','pen','end'])
p('down','touch',17,{width:8});p('move','touch',17,{width:8,clientX:10});p('move','touch',17,{width:56});same(take(),['finger','move','discard'])
prefs.penOnly=true;p('down','pen',18);window.dispatchEvent(new Event('blur'));same(take(),['pen','end']);same(cap.size,0)
for(const event of ['touchstart','touchmove','touchend']){
 const e=new Event(event,{cancelable:true})
 Object.defineProperty(e,'changedTouches',{value:[{target:c,touchType:'stylus',identifier:21,force:.4,clientX:22,clientY:24}]})
 window.dispatchEvent(e)
}same(take(),['pen','move','end'])
enabled=false;p('down','pen',22);p('up','pen',22);same(take(),[]);stop()
console.log('PASS synthetic stylus/palm event assertions',assertions-before,'total',assertions)
