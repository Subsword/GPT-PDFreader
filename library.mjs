// Private document catalog. Only completed uploads are visible to readers.
const builtin=CATALOG
export const briefs=builtin.map(({toc,...book})=>book)
const str={type:'string'},number={type:'integer'}
const make=(name,description,properties,required,write)=>({
 name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
 annotations:{readOnlyHint:!write,destructiveHint:name==='change_shelf',idempotentHint:true,openWorldHint:false},
 _meta:{ui:{visibility:['app']},'openai/widgetAccessible':true}
})
export const libraryTools=[
 make('change_shelf','用户确认后将本人书架中的大类或 PDF 移到回收站，或从中恢复。保留源文件和知识点。',{
   kind:{type:'string',enum:['category','book']},target:str,action:{type:'string',enum:['remove','restore']}
 },['kind','target','action'],true),
 make('add_category','仅当用户提交书架分类表单时新增个人大类。',{name:str},['name'],true),
 make('pdf_import','处理用户通过书架选择的私人 PDF，按顺序上传原件和逐页预览。',{
   action:{type:'string',enum:['start','part','finish']},subject:str,title:str,filename:str,pages:number,bytes:number,fingerprint:str,id:str,index:number,data:str
 },['action'],true),
 make('pdf_component','按需加载内置 PDF 导入组件。',{part:number},['part'],false)
]
const plain=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[\x00-\x1f]/.test(s)
const ensure=(value,msg='资料不完整，请重新选择文件。')=>{if(!value)throw Error(msg)}
const query=(env,user,sql,...args)=>env.DB.prepare(sql).bind(user,...args)
const result=(value,meta)=>({structuredContent:value,content:[{type:'text',text:'书架操作完成'}],_meta:meta})
const dataKey=(user,id,i)=>'reader/'+encodeURIComponent(user)+'/'+id+'/'+i
const subjects=[...new Set(builtin.map(d=>d.subject))]
export async function catalog(env,user){
 if(!user||!env.DB)return {items:builtin,subjects,offline:true}
 try{
   const [extra,docs,trash]=await Promise.all([
    query(env,user,'SELECT name FROM categories WHERE owner=? ORDER BY created').all(),
    query(env,user,'SELECT id,subject,title,fingerprint,pages,parts FROM library WHERE owner=? AND completed IS NOT NULL ORDER BY completed DESC').all(),
    query(env,user,'SELECT target,kind FROM shelf_trash WHERE owner=? ORDER BY deleted DESC').all()
   ])
   const allSubjects=[...new Set([...subjects,...extra.results.map(c=>c.name)])]
   const allBooks=[...builtin,...docs.results.map(({id,...row})=>({...row,key:id,edition:'v1',uploaded:true,toc:[]}))]
   const hidden=(kind,key)=>trash.results.some(row=>row.kind===kind&&row.target===key)
   const deleted=trash.results.map(({kind,target})=>{
     const book=kind==='book'&&allBooks.find(b=>b.key===target)
     return {kind,target,title:book?book.title:target,subject:book?book.subject:undefined}
   })
   return {deleted,allBooks,allSubjects,subjects:allSubjects.filter(s=>!hidden('category',s)),
     items:allBooks.filter(b=>!hidden('category',b.subject)&&!hidden('book',b.key))}
 }catch{return {items:builtin,subjects,offline:true}}
}
const encode=bytes=>{
 let s=''
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(s)
}
export async function libraryCall(name,a,env,user,url){
 try{
   ensure(user,'需要当前账号的身份验证。')
   if(name==='pdf_component'){
     ensure(Number.isInteger(a.part)&&a.part>=0&&a.part<COMPONENT_PARTS)
     const asset=await env.ASSETS.fetch(new Request(new URL('/import/'+a.part+'.bin',url)))
     ensure(asset.ok)
     return result({part:a.part},{data:encode(new Uint8Array(await asset.arrayBuffer()))})
   }
   ensure(env.DB,'书架暂不可用。')
   const q=(sql,...args)=>query(env,user,sql,...args)
   if(name==='change_shelf'){
     const {kind,target,action}=a
     ensure(['category','book'].includes(kind)&&['remove','restore'].includes(action)&&plain(target,64))
     const current=await catalog(env,user)
     ensure(!current.offline,'书架暂不可用。')
     const b=kind==='book'&&current.allBooks.find(item=>item.key===target)
     ensure(kind==='book'?b:current.allSubjects.includes(target),'书目不存在，请刷新。')
     if(action==='restore'){
       ensure(!b||current.subjects.includes(b.subject),'请先恢复所属大类。')
       await q('DELETE FROM shelf_trash WHERE owner=? AND kind=? AND target=?',kind,target).run()
     }else{
       await q('INSERT OR IGNORE INTO shelf_trash(owner,kind,target,deleted) VALUES(?,?,?,?)',kind,target,Date.now()).run()
     }
     return result({target,kind,removed:action==='remove'})
   }
   if(name==='add_category'){
     ensure(plain(a.name,32),'大类名称须为 1 至 32 个字。')
     const label=a.name.trim()
     ensure(!await q("SELECT target FROM shelf_trash WHERE owner=? AND kind='category' AND target=?",label).first(),'同名大类在回收站，请先恢复。')
     if(!subjects.includes(label))await q('INSERT OR IGNORE INTO categories(owner,name,created) VALUES(?,?,?)',label,Date.now()).run()
     return result({name:label})
   }
   ensure(env.BUCKET,'文件存储暂不可用。')
   const row=id=>q('SELECT * FROM library WHERE owner=? AND id=?',id).first()
   if(a.action==='start'){
     ensure(plain(a.title,100)&&plain(a.subject,32)&&/^[a-f0-9]{64}$/.test(a.fingerprint))
     ensure(Number.isInteger(a.pages)&&a.pages>0&&a.pages<=300&&Number.isInteger(a.bytes)&&a.bytes>4&&a.bytes<=24*1024*1024)
     const shelf=await catalog(env,user)
     ensure(shelf.subjects.includes(a.subject),'没有找到这个大类，请刷新书架。')
     ensure(!shelf.offline,'书架暂不可用。')
     const same=shelf.allBooks.find(d=>d.fingerprint===a.fingerprint&&d.subject===a.subject)
     ensure(!same||shelf.items.includes(same),'此 PDF 在回收站，请先恢复。')
     if(same)return result({id:same.key,complete:true})
     const code=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(a.subject+'\n'+a.fingerprint))
     const id='u'+Array.from(new Uint8Array(code).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('')
     const parts=Math.ceil(a.bytes/98304)
     await q('INSERT OR IGNORE INTO library(owner,id,subject,title,fingerprint,pages,parts,bytes,created) VALUES(?,?,?,?,?,?,?,?,?)',
       id,a.subject,a.title.trim(),a.fingerprint,a.pages,parts,a.bytes,Date.now()).run()
     if(plain(a.filename,255))await env.BUCKET.put(dataKey(user,id,'filename'),a.filename,{onlyIf:{etagDoesNotMatch:'*'}})
     const r=await row(id)
     ensure(r.fingerprint===a.fingerprint&&r.pages===a.pages&&r.bytes===a.bytes)
     return result({id,progress:r.progress,parts,complete:!!r.completed})
   }
   ensure(/^u[a-f0-9]{24}$/.test(a.id))
   const r=await row(a.id)
   ensure(r,'找不到上传记录。')
   if(r.completed)return result({id:r.id,complete:true})
   if(a.action==='part'){
     ensure(Number.isInteger(a.index)&&a.index>=0&&a.index<=r.progress&&a.index<r.parts+r.pages)
     if(a.index<r.progress)return result({progress:r.progress})
     ensure(typeof a.data==='string'&&a.data.length<=240000)
     const raw=atob(a.data)
     if(a.index<r.parts){
       ensure(raw.length===Math.min(98304,r.bytes-a.index*98304))
       if(!a.index)ensure(raw.slice(0,1024).includes('%PDF-'),'未识别出有效 PDF。')
     }else{
       const p=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))))
       ensure(p.page===a.index-r.parts+1&&p.image?.startsWith('UklGR')&&p.width>0&&p.height>0&&Array.isArray(p.spans))
     }
     await env.BUCKET.put(dataKey(user,a.id,a.index),Uint8Array.from(raw,c=>c.charCodeAt(0)))
     await q('UPDATE library SET progress=progress+1 WHERE owner=? AND id=? AND progress=? AND completed IS NULL',a.id,a.index).run()
     return result({progress:a.index+1})
   }
   ensure(a.action==='finish'&&r.progress===r.pages+r.parts,'文件还没有传完。')
   await env.DB.prepare('UPDATE library SET completed=? WHERE owner=? AND id=? AND completed IS NULL').bind(Date.now(),user,a.id).run()
   ensure((await row(a.id))?.completed,'未确认导入，请重新选择同一文件。')
   return result({id:a.id,complete:true})
 }catch(e){return {isError:true,content:[{type:'text',text:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'书架暂不可用，请稍后重试。'}]}}
}
export async function loadPage(env,url,user,book,page){
 if(book.uploaded){
   const object=await env.BUCKET.get(dataKey(user,book.key,book.parts+page-1))
   return object.json()
 }
 const legacy=book.key==='prob1'
 const asset=await env.ASSETS.fetch(new Request(new URL(legacy?'/pages/'+page+'.json':'/books/'+book.key+'/'+page+'.bin',url)))
 if(!asset.ok)throw Error('asset')
 if(legacy)return asset.json()
 const bytes=new Uint8Array(await asset.arrayBuffer())
 const end=new DataView(bytes.buffer).getUint32(0,true)+4
 const content=new Response(bytes.slice(4,end)).body.pipeThrough(new DecompressionStream('gzip'))
 return {...await new Response(content).json(),image:encode(bytes.subarray(end))}
}
export async function original(env,url,user,book){
 if(!book.uploaded)return env.ASSETS.fetch(new Request(new URL(book.key==='prob1'?'/notes.pdf':'/books/'+book.key+'/original.pdf',url)))
 let i=0
 return new Response(new ReadableStream({async pull(controller){
   const part=await env.BUCKET.get(dataKey(user,book.key,i++))
   controller.enqueue(new Uint8Array(await part.arrayBuffer()))
   if(i===book.parts)controller.close()
 }}),{headers:{'Content-Type':'application/pdf','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
