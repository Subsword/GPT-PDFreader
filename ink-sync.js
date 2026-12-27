// Keep local recovery independent of the PDF write. No network writes while drawing.
export const store=(k,v)=>{
 try{
   if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null')
   if(v===null)localStorage.removeItem(k)
   else localStorage.setItem(k,JSON.stringify(v))
   return true
 }catch{return false}
}
export function syncInk(tool,digest,status){
 const books=new Map()
 function open(doc){
   const key='readerInk:'+doc.key+':'+doc.fingerprint
   if(books.has(key))return books.get(key)
   const book={book:doc.key,fingerprint:doc.fingerprint}
   const s={key,book:doc.key,pages:{},base:'{}',version:'',loaded:false,widths:null}
   books.set(key,s)
   s.load=async(merging=false)=>{
     if(s.loading||s.busy||s.dirty)return
     s.loading=true
     try{
       let data='',version='',parts=1,widths
       for(let index=0;index<parts;index++){
         const r=await tool('read_reader_ink',{...book,index,version})
         version=r.structuredContent.version
         parts=r.structuredContent.parts
         if(!index){widths=r._meta?.widths;s.href=r._meta?.href}
         if(typeof r._meta?.data!=='string')throw Error('Missing ink')
         data+=r._meta.data
       }
       if(s.dirty||s.busy)return
       if(s.loaded&&s.version===version&&!merging)return
       const draft=merging?null:store(key)
       const recover=draft?.data&&draft.data!==data
       s.pages=JSON.parse(recover?draft.data:data)
       s.base=data;s.version=version;s.widths=widths;s.loaded=true
       s.dirty=!!recover
       s.conflict=recover&&draft.version!==version
       if(!recover&&draft)store(key,null)
       if(recover)status(s,s.conflict?'版本冲突，点此合并草稿':'已恢复草稿，点此保存',true)
       s.update?.(true)
     }catch{if(!s.loaded)status(s,'笔迹未载入，点此重试',true)}
     finally{s.loading=false}
   }
   s.checkpoint=()=>{
     const data=JSON.stringify(s.pages)
     s.dirty=data!==s.base||!!s.busy
     if(!store(key,s.dirty?{data,version:s.version}:null)&&s.dirty)status(s,'本机草稿不可用，请收起保存')
     return data
   }
   s.save=()=>{
     if(s.busy){s.queued=true;return s.busy}
     if(!s.dirty)return
     if(s.conflict){status(s,'版本冲突，点此合并草稿',true);return}
     const data=JSON.stringify(s.pages)
     if(data===s.base){s.dirty=false;store(key,null);return}
     status(s,'正在保存到 PDF…')
     s.busy=(async()=>{
       try{
         const upload=await digest(new TextEncoder().encode(data))
         const parts=Math.ceil(data.length/64000)
         if(parts>64)throw Error('笔迹超出容量')
         for(let index=0;index<parts;index++){
           const r=await tool('save_reader_ink',{...book,version:s.version,upload,index,parts,
             data:data.slice(index*64000,(index+1)*64000)})
           if(index===parts-1){
             if(!r.structuredContent.version)throw Error()
             s.version=r.structuredContent.version;s.base=data
           }
         }
         s.dirty=JSON.stringify(s.pages)!==data
         if(s.dirty)store(key,{version:s.version,data:JSON.stringify(s.pages)})
         else store(key,null)
         s.update?.()
         status(s,s.dirty?'上次修改已保存，仍有新笔迹':'已保存到 PDF')
       }catch(e){
         s.conflict=String(e.message).includes('版本冲突')
         if(e.message==='笔迹超出容量'){status(s,'笔迹超出容量，请减少笔迹后重试',true);return}
         status(s,s.conflict?'版本冲突，点此合并草稿':'未保存，点此重试',true)
       }finally{
         s.busy=null
         if(s.queued){s.queued=false;if(s.dirty&&!s.conflict)await s.save()}
       }
     })()
     return s.busy
   }
   s.retry=async()=>{
     if(!s.loaded)return s.load()
     if(s.conflict){
       if(s.loading)return
       // Explicit merge retains remote strokes and adds unique local strokes.
       const local=s.pages
       s.dirty=false;s.loaded=false
       await s.load(true)
       if(!s.loaded){s.pages=local;s.loaded=true;s.dirty=true;return status(s,'合并失败，点此重试',true)}
       for(const [n,strokes] of Object.entries(local)){
         const remote=s.pages[n]??=[]
         const seen=new Set(remote.map(x=>JSON.stringify(x)))
         for(const stroke of strokes)if(!seen.has(JSON.stringify(stroke)))remote.push(stroke)
       }
       s.conflict=false;s.checkpoint();s.update?.(true)
     }
     return s.save()
   }
   return s
 }
 return {open,flush:()=>Promise.allSettled([...books.values()].map(b=>b.save()))}
}
