import {catalog,original} from './library.mjs'
import {annotate,frame} from './ink-pdf.mjs'
import {PDFDocument} from 'pdf-lib'

const str={type:'string'},int={type:'integer',minimum:0}
function descriptor(name,description,write){
 return {name,description,inputSchema:{type:'object',additionalProperties:false,
  properties:{book:str,fingerprint:str,index:int,version:str,...(write?{data:str,parts:int,upload:str}:{})},
  required:['book','fingerprint','index',...(write?['version','data','parts','upload']:[])]},
  annotations:{readOnlyHint:!write,destructiveHint:false,idempotentHint:true,openWorldHint:false},
  _meta:{ui:{visibility:['app']},'openai/widgetAccessible':true}}
}
export const inkTools=[
 descriptor('read_reader_ink','为当前阅读器恢复本人本书的可编辑手写笔迹。',false),
 descriptor('save_reader_ink','收起或离开书写时更新本人的笔迹与独立笔记 PDF，保留原件。',true)
]
const check=value=>{if(!value)throw Error('invalid')}
const result=(structuredContent,_meta)=>({structuredContent,_meta,content:[{type:'text',text:'笔记同步完成'}]})
const fail=text=>({isError:true,content:[{type:'text',text}]})
const conflict=()=>fail('笔记版本冲突，已保留本机草稿')
const size=64000,limit=64
const prefix=(user,b)=>'ink/v1/'+encodeURIComponent(user)+'/'+b.key+'/'+b.fingerprint+'/'
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('')
function validate(data,book){
 const pages=JSON.parse(data)
 check(pages&&Object.getPrototypeOf(pages)===Object.prototype)
 let count=0
 for(const [n,list] of Object.entries(pages)){
   check(/^[1-9]\d*$/.test(n)&&+n<=book.pages&&Array.isArray(list))
   for(const s of list){
     check([0,1,2,3].includes(s.tool)&&/^#[a-f0-9]{6}$/i.test(s.color)&&typeof s.width==='number'&&s.width>=.1&&s.width<=12)
     check(Array.isArray(s.points)&&s.points.length>0&&(count+=s.points.length)<=160000)
     for(const p of s.points)check(Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
   }
 }
 return pages
}
async function source(env,url,user,book){
 const res=await original(env,url,user,book)
 check(res.ok)
 return res.arrayBuffer()
}
export async function inkCall(name,a,env,user,url){
 try{
   const bucket=env.BUCKET
   check(user&&bucket&&Number.isInteger(a.index)&&a.index>=0&&a.index<limit)
   const book=(await catalog(env,user)).items.find(b=>b.key===a.book&&b.fingerprint===a.fingerprint)
   check(book)
   const root=prefix(user,book),key=root+'current.json'
   const obj=await bucket.get(key)
   const state=obj?await obj.json():{version:'',data:'{}'}
   if(name==='read_reader_ink'){
     if(a.index&&a.version!==state.version)return conflict()
     let widths=state.widths
     if(!a.index&&book.uploaded&&!widths){
       const pdf=await PDFDocument.load(await source(env,url,user,book),{updateMetadata:false})
       widths=pdf.getPages().map(p=>frame(p).width)
     }
     return result({version:state.version,parts:Math.ceil(state.data.length/size),updated:state.updated},
       {href:new URL("/annotated/"+encodeURIComponent(book.key)+".pdf",url.origin).href,data:state.data.slice(a.index*size,(a.index+1)*size),widths})
   }
   check(name==='save_reader_ink'&&Number.isInteger(a.parts)&&a.parts>a.index&&a.parts<=limit&&
     /^[a-f0-9]{64}$/.test(a.upload)&&typeof a.data==='string'&&a.data.length<=size)
   if(a.upload===state.digest)return result({version:state.version,unchanged:true})
   if(a.version!==state.version)return conflict()
   const part=i=>root+'pending/'+a.upload+'/'+i
   if(a.index<a.parts-1){
     await bucket.put(part(a.index),a.data)
     return result({received:a.index})
   }
   let data=''
   for(let i=0;i<a.index;i++)data+=await (await bucket.get(part(i))).text()
   data+=a.data
   check(await hash(data)===a.upload)
   const pages=validate(data,book)
   const bytes=await source(env,url,user,book)
   const output=await annotate(bytes,pages)
   const version=crypto.randomUUID(),updated=Date.now()
   let title=book.title
   if(book.uploaded){
     const info=await bucket.get('reader/'+encodeURIComponent(user)+'/'+book.key+'/filename')
     if(info)title=await info.text()
   }
   const filename=title.replace(/\.pdf$/i,'').replace(/[\\/\x00-\x1f]/g,'_')+'-笔记.pdf'
   await bucket.put(root+version+'.pdf',output,{httpMetadata:{contentType:'application/pdf'}})
   // Commit both references at once. A stale device cannot replace the winner.
   const committed=await bucket.put(key,JSON.stringify({data,digest:a.upload,version,updated,filename}),
     {onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}})
   if(!committed){
     await bucket.delete(root+version+'.pdf')
     const current=await (await bucket.get(key)).json()
     return current.digest===a.upload?result({version:current.version,unchanged:true}):conflict()
   }
   const stale=Array.from({length:a.index},(_,i)=>part(i))
   if(state.version)stale.push(root+state.version+'.pdf')
   if(stale.length)try{await bucket.delete(stale)}catch{}
   return result({version,updated})
 }catch{return fail('手写笔记同步失败，请重试')}
}
export async function notesResponse(env,user,book,head){
 if(!user||!book)return new Response(null,{status:403})
 const root=prefix(user,book)
 const obj=await env.BUCKET.get(root+'current.json')
 if(obj){
   const {version,filename}=await obj.json()
   const pdf=await env.BUCKET.get(root+version+'.pdf')
   if(pdf)return new Response(head?null:pdf.body,{headers:{'Content-Type':'application/pdf',
     'Content-Disposition':"inline; filename*=UTF-8''"+encodeURIComponent(filename).replace(/'/g,'%27'),
     'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }
 return new Response('尚未生成笔记 PDF',{status:404})
}
