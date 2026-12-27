import {context,tree,ids,descriptor,ensure,revisionSQL} from './directory.mjs'
const str={type:'string'},num={type:'integer',minimum:0}
const args={action:str,target:str,revision:num,items:{type:'array',maxItems:150,items:{type:'object',properties:{id:str,version:num},required:['id','version'],additionalProperties:false}}}
export const bulkTools=[
 descriptor('preview_batch','本人批量编辑前核对目标、版本和锁定条目',args,['action','items','revision']),
 descriptor('edit_batch','本人在界面确认后执行或撤销批量管理',{...args,request:str},['action','request'],true)
]
const encode=JSON.stringify
function change(r,action,target){
 const tags=JSON.parse(r.tags),folders=ids(r),manual=new Set(JSON.parse(r.manual))
 if(action==='move'){
   if(folders[0]===target)return
   manual.add('folders')
   return {folders:encode([target,...folders.slice(1).filter(t=>t!==target)]),manual:encode([...manual])}
 }
 if(action==='add'||action==='remove'){
   if(tags.includes(target)===(action==='add'))return
   if(action==='add'&&tags.length>=8)return '标签已满'
   manual.add('tags')
   return {tags:encode(action==='add'?[...tags,target]:tags.filter(t=>t!==target)),manual:encode([...manual])}
 }
 if(action==='trash')return {deleted:Date.now()}
 const pinned=+(action==='pin')
 if(r.pinned!==pinned)return {pinned}
}
export async function bulk(name,a,db,owner,catalog){
 const ctx=context(db,owner),{q,all}=ctx,d=await tree(ctx,catalog)
 const write=name==='edit_batch',undo=a.action==='undo'
 const {action,target,request,revision}=a
 const read=async()=>q('SELECT * FROM edit_receipts WHERE owner=? AND request=?',request).first()
 let receipt
 if(write){
   ensure(typeof request==='string'&&/^[a-f0-9-]{36}$/.test(request))
   receipt=await read()
   if(receipt&&(!undo||receipt.undo))return JSON.parse(undo?receipt.undo:receipt.result)
 }
 let items=a.items
 if(undo){
   ensure(write&&receipt)
   items=JSON.parse(receipt.prior)
 }else{
   ensure(['move','pin','unpin','trash','add','remove'].includes(action)&&revision===d.revision)
   if(action==='move')ensure(d.get(target)&&!d.get(target).blocked,'请选择未锁定的目标分类。')
   if(['add','remove'].includes(action))ensure(typeof target==='string'&&target.trim()&&target.length<=32,'请输入 1–32 字的标签。')
 }
 ensure(Array.isArray(items)&&items.length&&items.length<=150&&new Set(items.map(t=>t.id)).size===items.length,'请选择 1–150 条收藏。')
 const rows=new Map((await all('SELECT id,title,version,subject,topic,manual,tags,folders,pinned,deleted FROM notes WHERE owner=? AND id IN (SELECT value FROM json_each(?))',encode(items.map(t=>t.id)))).map(t=>[t.id,t]))
 const changes=[],skipped=[],prior=[]
 for(const t of items){
   const r=rows.get(t.id)
   const skip=reason=>skipped.push({title:r?.title||'不可用',reason})
   if(!r||r.version!==t.version||(!undo&&r.deleted)){skip('版本冲突');continue}
   const patch=undo?t.patch:change(r,action,target)
   if([...ids(r),...(patch?.folders?ids({...r,...patch}):[])].some(id=>!d.get(id)||d.get(id).blocked)){skip('分类锁定');continue}
   if(!patch||typeof patch==='string'){skip(patch||'没有变化');continue}
   prior.push({id:t.id,version:t.version+1,patch:Object.fromEntries(Object.keys(patch).map(k=>[k,r[k]]))})
   changes.push({id:t.id,version:t.version,patch})
 }
 const result={request,count:changes.length,skipped}
 if(!write||!changes.length&&!undo)return result
 // All edits and the receipt share one D1 transaction. A concurrent version
 // change forces the receipt's NOT NULL constraint to roll back the batch.
 const token=crypto.randomUUID(),commands=[]
 for(let i=0;i<changes.length;i+=30){
   const block=changes.slice(i,i+30)
   const keys=Object.keys(block[0].patch)
   ensure(keys.every(k=>['tags','folders','manual','pinned','deleted'].includes(k)))
   const fields=keys.map(k=>k+"=json_extract(p.value,'$.patch."+k+"')").join(',')
   commands.push(db.prepare("UPDATE notes AS n SET "+fields+",updated=?,mutation=?,version=version+1 FROM json_each(?) p WHERE n.owner=? AND n.id=json_extract(p.value,'$.id') AND n.version=json_extract(p.value,'$.version')").bind(Date.now(),token,encode(block),owner))
 }
 const check="CASE WHEN (SELECT count(*) FROM notes WHERE owner=? AND mutation=?)=? AND "+revisionSQL+"=? THEN ? END"
 const params=[owner,token,changes.length,owner,d.revision,encode(result)]
 if(undo)commands.push(db.prepare("UPDATE edit_receipts SET undo="+check+" WHERE owner=? AND request=? AND undo=''").bind(...params,owner,request))
 else commands.push(q("INSERT INTO edit_receipts(owner,request,created,prior,result) VALUES(?,?,?,?,"+check+")",request,Date.now(),encode(prior),...params))
 try{await db.batch(commands)}catch{
   const row=await read()
   ensure(undo?row?.undo:row,'有内容发生变化，本次未写入，请刷新。')
   return JSON.parse(undo?row.undo:row.result)
 }
 const row=await read()
 ensure(undo?row?.undo:row?.result)
 return JSON.parse(undo?row.undo:row.result)
}
