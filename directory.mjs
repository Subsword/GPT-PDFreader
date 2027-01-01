import {formulaPreview} from './format.mjs'
const str={type:'string'},num={type:'integer',minimum:0}
export function descriptor(name,description,properties,required=[],write=false,model=false){
 return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
 annotations:{readOnlyHint:!write,destructiveHint:write&&!model,openWorldHint:false,idempotentHint:true},
 _meta:{ui:{visibility:model?['model']:['app']},'openai/widgetAccessible':!model}}
}
export const directoryTools=[
 descriptor('read_search_index','按版本读取本人收藏索引资料',{formulas:{type:'array',items:str,maxItems:30},ids:{type:'array',items:str,maxItems:8}}),
 descriptor('save_preference','保存当前账号的知识库设置或阅读进度',{key:str,value:str,revision:num},['key','value','revision'],true),
 descriptor('read_directory','查看本人知识目录',{stampOnly:{type:'boolean'}}),
 descriptor('edit_directory','本人在目录中确认后新建、调整或锁定分类',{id:str,name:str,parent:str,revision:num,locked:{type:'boolean'}},['name','parent','revision','locked'],true)
]
export function ensure(ok,msg='参数无效或记录已变化，请刷新。'){if(!ok)throw Error(msg)}
export function context(db,owner){
 ensure(owner?.trim()&&db,'无法读取当前账号。')
 const q=(sql,...args)=>db.prepare(sql).bind(owner,...args)
 return {q,db,all:async(...args)=>(await q(...args).all()).results}
}
export const revisionSQL='(SELECT COALESCE(MAX(revision),0) FROM topics WHERE owner=?)'
export const folderSQL="CASE WHEN n.folders='[]' THEN json_array(json_array(n.subject,coalesce(nullif(n.topic,''),'待整理'))||'') ELSE n.folders END"
export function ids(n){
 const ids=JSON.parse(n.folders)
 return ids.length?ids:[JSON.stringify([n.subject,n.topic||'待整理'])]
}
// Stable virtual IDs let old cards keep writing notes.topic. Renaming a directory
// persists an override keyed by the original tuple, never a copy of the Q&A.
export async function tree({all},catalog){
 const nodes=new Map()
 const seed=(subject,topic)=>{
   const root=JSON.stringify([subject])
   nodes.set(root,{id:root,name:subject,parent:'',locked:false})
   if(topic){const id=JSON.stringify([subject,topic]);nodes.set(id,{id,parent:root,name:topic,locked:false})}
 }
 for(const d of catalog)seed(d.subject)
 for(const r of await all('SELECT DISTINCT subject,topic FROM notes WHERE owner=?'))seed(r.subject,r.topic||'待整理')
 let revision=0
 const overrides=await all('SELECT id,name,parent,locked,revision FROM topics WHERE owner=?')
 for(const r of overrides){
   revision=Math.max(revision,r.revision)
   if(r.parent.startsWith('['))seed(...JSON.parse(r.parent))
   if(r.id.startsWith('['))seed(...JSON.parse(r.id))
 }
 for(const r of overrides)nodes.set(r.id,{...r,locked:!!r.locked})
 function lineage(id){
   const path=[]
   while(id){const t=nodes.get(id);ensure(t&&!path.includes(t),'目录不能循环引用。');path.unshift(t);id=t.parent}
   return path
 }
 const rows=Array.from(nodes.values(),r=>{
   const path=lineage(r.id)
   return {...r,path:path.map(t=>t.name).join(' / '),depth:path.length,blocked:path.some(t=>t.locked)}
 }).sort((a,b)=>a.path.localeCompare(b.path,'zh-CN'))
 const get=id=>rows.find(t=>t.id===id)
 const below=id=>rows.filter(t=>lineage(t.id).some(x=>x.id===id)).map(t=>t.id)
 return {rows,revision,get,below}
}
export const prefs=ctx=>ctx.all("SELECT key,value,revision FROM reader_prefs WHERE owner=? AND key!='reading'")
export async function directory(name,a,db,owner,catalog){
 const ctx=context(db,owner)
 // Every note update increments version (including deletes and undo). Folder and
 // preference revisions are monotonic. Compute without reading any answer text.
 let stamp
 if(name==='read_directory'){
   const counts=await ctx.q(`SELECT COALESCE(SUM(version),0) AS notes,
     (SELECT COALESCE(MAX(revision),0) FROM topics WHERE owner=?) AS folders,
     (SELECT COALESCE(SUM(revision),0) FROM reader_prefs WHERE owner=? AND key!='reading') AS prefs
     FROM notes WHERE owner=?`,owner,owner).first()
   stamp=[counts.notes,counts.folders,counts.prefs].join('/')
   if(a.stampOnly===true)return {stamp}
 }
 const d=await tree(ctx,catalog)
 if(name==='read_search_index'){
   if(a.formulas){
     ensure(Array.isArray(a.formulas)&&a.formulas.length<=30&&a.formulas.every(t=>typeof t==='string'&&t.length<=1200))
     let budget=100000
     return {html:a.formulas.map(t=>{
       if(budget<=0)return null
       const s=formulaPreview(t)
       if(!s||s.length>budget)return null
       budget-=s.length
       return s
     })}
   }
   if(!a.ids)return {manifest:await ctx.all('SELECT id,version FROM notes WHERE owner=? AND deleted IS NULL'),revision:d.revision}
   ensure(Array.isArray(a.ids)&&a.ids.length<=8&&a.ids.every(s=>typeof s==='string'))
   const rows=new Map()
   for(const r of await ctx.all(`SELECT n.id,n.version,n.subject,n.book,n.title,n.topic,n.tags,n.folders,n.pinned,n.created,n.updated,n.study,
     t.sequence,t.question,t.answer,t.page,t.source FROM notes n JOIN turns t ON t.owner=n.owner AND t.note=n.id
     WHERE n.owner=? AND n.deleted IS NULL AND n.id IN (SELECT value FROM json_each(?)) ORDER BY t.sequence`,JSON.stringify(a.ids))){
     const {sequence,question,answer,page,source,...n}=r,s=JSON.parse(source)
     if(!rows.has(n.id)){
       const folders=ids(n),b=catalog.find(t=>t.key===n.book)
       rows.set(n.id,{...n,bookTitle:s.title,unavailable:!b||b.fingerprint!==s.fingerprint||b.edition!==s.edition?'来源暂不可用':'',
         study:JSON.parse(n.study),tags:JSON.parse(n.tags),folders,paths:folders.map(k=>d.get(k)?.path),turns:[]})
     }
     rows.get(n.id).turns.push({sequence,question,answer,page,chapter:s.chapter})
   }
   return {rows:[...rows.values()]}
 }
 if(name==='read_directory')return {stamp,lastEdit:(await ctx.q("SELECT request FROM edit_receipts WHERE owner=? AND undo='' ORDER BY created DESC LIMIT 1").first())?.request,books:catalog.map(({subject,key,title})=>({subject,key,title})),rows:d.rows,revision:d.revision,settings:await prefs(ctx)}
 if(name==='save_preference'){
   ensure(typeof a.value==='string'&&typeof a.key==='string'&&((a.key.startsWith('sort:')&&a.value.length<16000&&Array.isArray(JSON.parse(a.value))&&JSON.parse(a.value).every(id=>d.get(id)?.parent===a.key.slice(5)))||
     (a.key.startsWith('hide:')&&a.value==='1')||
     (a.key==='organize:auto'&&['1','0'].includes(a.value))||
     (a.key.startsWith('rule:')&&a.value.length<=1600)||
     (a.key.startsWith('prefer:')&&(!a.value||d.get(a.value))))&&a.key.length<=400)
   ensure(Number.isSafeInteger(a.revision)&&a.revision>=0)
   const r=await ctx.q('INSERT INTO reader_prefs(owner,key,value,revision) SELECT ?,?,?,? WHERE coalesce((SELECT revision FROM reader_prefs WHERE owner=? AND key=?),0)=? ON CONFLICT(owner,key) DO UPDATE SET value=excluded.value,revision=excluded.revision',a.key,a.value,a.revision+1,owner,a.key,a.revision).run()
   ensure(r.meta.changes,'设置已在其他设备更改，请刷新。')
   return {revision:a.revision+1}
 }
 ensure(a.revision===d.revision&&typeof a.locked==='boolean'&&typeof a.name==='string'&&a.name.trim()&&a.name.length<=48&&(!a.parent||d.get(a.parent)))
 const old=d.get(a.id),label=a.name.trim()
 ensure(!a.id||old)
 ensure(!d.get(a.parent)?.blocked,'上级分类已锁定。')
 if(old){
   ensure(!d.below(old.id).includes(a.parent),'不能移入自己或子分类。')
   if(old.blocked)ensure(old.locked&&!a.locked&&label===old.name&&old.parent===a.parent,'请先解锁。')
   if(label!==old.name||a.parent!==old.parent)ensure(!d.below(old.id).some(k=>d.get(k).locked),'下级分类已锁定。')
 }
 ensure(!d.rows.some(t=>t.parent===a.parent&&t.name===label&&t.id!==a.id),'同一层已有该名称。')
 const id=old?.id||crypto.randomUUID()
 const result=await ctx.q('INSERT INTO topics(owner,id,name,parent,locked,revision) SELECT ?,?,?,?,?,? WHERE '+revisionSQL+'=? ON CONFLICT(owner,id) DO UPDATE SET name=excluded.name,parent=excluded.parent,locked=excluded.locked,revision=excluded.revision',id,label,a.parent,+a.locked,d.revision+1,owner,d.revision).run()
 ensure(result.meta.changes)
 return {id}
}
export async function search(a,ctx,catalog){
 const d=await tree(ctx,catalog)
 const where=['n.deleted IS '+(a.deleted?'NOT ':'')+'NULL'],args=[]
 for(const key of ['book','subject','topic'])if(a[key]){where.push('n.'+key+'=?');args.push(a[key])}
 for(const key of ['question_id','page'])if(a[key]){where.push('t.'+key+'=?');args.push(a[key])}
 if(a.tag){where.push('EXISTS(SELECT 1 FROM json_each(n.tags) WHERE value=?)');args.push(a.tag)}
 const membership='EXISTS(SELECT 1 FROM json_each('+folderSQL+') WHERE value IN (SELECT value FROM json_each(?)))'
 if(a.folder){where.push(membership);args.push(JSON.stringify(d.below(a.folder)))}
 const query=a.query||''
 if(query){
   where.push("(instr(lower(n.title||char(10)||n.topic||char(10)||n.tags),lower(f.term)) OR instr(lower(t.question),lower(f.term)) OR instr(lower(t.answer),lower(f.term)) OR "+membership+")")
   args.push(JSON.stringify(d.rows.filter(t=>t.path.toLowerCase().includes(query.toLowerCase())).map(t=>t.id)))
 }
 if(a.pinned)where.push('n.pinned=1')
 const order=a.order==='page'?'subject,bookTitle,book,page':a.order==='created'?'created DESC':a.order==='updated'?'updated DESC':'pinned DESC,updated DESC'
 const offset=a.offset||0
 const rows=await ctx.all(`WITH f AS (SELECT ? AS who, ? AS term), hits AS (
 SELECT n.id,n.title,n.topic,n.tags,n.pinned,n.version,n.created,n.updated,n.deleted,n.book,n.subject,n.folders,
 t.page,t.sequence,t.question_id,json_extract(t.source,'$.title') AS bookTitle,
 json_extract(t.source,'$.fingerprint') AS fingerprint,json_extract(t.source,'$.edition') AS edition,
 CASE WHEN f.term<>'' AND instr(lower(t.answer),lower(f.term)) THEN substr(t.answer,max(1,instr(lower(t.answer),lower(f.term))-24),115)
 ELSE substr(t.question,max(1,instr(lower(t.question),lower(f.term))-24),115) END AS snippet,
 row_number() OVER (PARTITION BY n.id ORDER BY (instr(lower(t.question),lower(f.term))>0 OR instr(lower(t.answer),lower(f.term))>0) DESC,t.sequence) AS rn
 FROM f JOIN notes n ON n.owner=f.who JOIN turns t ON t.note=n.id AND t.owner=n.owner WHERE ${where.join(' AND ')})
 SELECT * FROM hits WHERE rn=1 ORDER BY ${order},id LIMIT 31 OFFSET ?`,query,...args,offset)
 const items=rows.slice(0,30).map(({rn,...r})=>{
   const b=catalog.find(b=>b.key===r.book)
   const folders=ids(r)
   return {...r,pinned:!!r.pinned,tags:JSON.parse(r.tags),folders,path:d.get(folders[0])?.path,
   unavailable:!b?'请从书架回收站恢复来源':b.fingerprint!==r.fingerprint||b.edition!==r.edition?'来源版本不符':''}
 })
 return {items,next:rows.length>30?offset+30:null}
}
