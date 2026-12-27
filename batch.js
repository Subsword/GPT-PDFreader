import {studyText} from './study.js'
export function markdown(r,include){
 const text=['# '+r.title,'标签　'+r.tags.join('、')]
 if(include&&r.study?.sources)text.push('## 整理笔记',studyText(r.study))
 r.turns.forEach((t,i)=>text.push('## 第 '+(i+1)+' 轮 · '+t.source.title+' · 第 '+t.source.page+' 页',t.question,t.answer))
 return text.join('\n\n')+'\n'
}
export function batchUI({$,el,button,tool,options,show,revision}){
 const selected=new Map(),box=$('batchBox'),op=$('operation'),tag=$('batchTag'),dest=$('batchFolder')
 const ok=$('confirmBatch'),info=$('batchInfo'),output=$('batchOutput'),bar=$('selection')
 let last,link,working=false
 function count(){
   $('selectedCount').textContent='已选 '+selected.size
   $('operate').disabled=!selected.size
   for(const b of $('kbList').children){
     if(!bar.hidden)b.setAttribute('aria-pressed',selected.has(b.dataset.id))
     else b.removeAttribute('aria-pressed')
   }
 }
 function toggle(r){
   if(bar.hidden)return false
   if(selected.has(r.id))selected.delete(r.id)
   else if(selected.size<150)selected.set(r.id,r.version)
   else $('kbStatus').textContent='每批最多 150 条'
   count();return true
 }
 function mode(active){
   bar.hidden=!active;selected.clear();count()
   $('kbTrash').disabled=active
 }
 $('batch').onclick=()=>mode(true)
 $('finish').onclick=()=>mode(false)
 $('selectPage').onclick=()=>{
   for(const b of $('kbList').children)if(!selected.has(b.dataset.id)&&selected.size<150)selected.set(b.dataset.id,Number(b.dataset.version))
   count()
 }
 function reset(){
   output.replaceChildren();info.textContent=''
   tag.hidden=!['remove','add'].includes(op.value);dest.hidden=op.value!=='move'
   $('includeStudy').hidden=op.value!=='export'
   ok.hidden=false;ok.textContent=op.value==='export'?'生成 Markdown':'预览变更'
   ok.onclick=()=>run(preview)
 }
 op.onchange=dest.onchange=tag.oninput=$('withStudy').onchange=reset
 box.onclose=()=>{if(link)URL.revokeObjectURL(link);output.replaceChildren()}
 $('cancelBatch').onclick=()=>box.close()
 $('operate').onclick=()=>{
   $('batchTitle').textContent='已选 '+selected.size+' 条收藏'
   $('batchOptions').hidden=false;op.value='export';options(dest,'','选择目标分类')
   tag.value='';$('withStudy').checked=false;reset();box.showModal()
 }
 async function run(fn){
   if(working)return
   working=true
   for(const b of box.querySelectorAll('button,select,input'))b.disabled=true
   try{await fn()}catch(e){info.textContent=e.message}
   finally{working=false;for(const b of box.querySelectorAll('button,select,input'))b.disabled=false}
 }
 function summary(r){
   output.replaceChildren(...r.skipped.map(t=>el('div',t.reason+' · '+t.title)))
   return r.count+' 条，跳过 '+r.skipped.length+' 条'
 }
 async function preview(){
   const items=Array.from(selected,([id,version])=>({id,version}))
   const target=op.value==='move'?dest.value:tag.value.trim()
   if(op.value==='export'){
     const parts=[]
     for(const t of items){
       info.textContent='正在读取 '+(parts.length+1)+' / '+items.length
       const r=(await tool('get_knowledge',{id:t.id})).structuredContent
       if(t.version!==r.version)throw Error('收藏有变化，请重新选择。')
       parts.push(markdown(r,$('withStudy').checked))
     }
     if(!box.open)return
     const value=parts.join('\n---\n\n')
     const a=el('a','下载 .md'),area=el('textarea')
     a.href=link=URL.createObjectURL(new Blob([value],{type:'text/markdown;charset=utf-8'}))
     a.download='收藏笔记.md';area.value=value;area.readOnly=true;area.rows=10
     output.replaceChildren(area,a,button('复制全文',async()=>{
       try{await navigator.clipboard.writeText(value);info.textContent='已复制'}
       catch{area.focus();area.select();info.textContent='请使用系统复制'}}
     ))
     info.textContent='已生成 '+items.length+' 条 · 宿主限制下载时可复制全文'
     ok.hidden=true;return
   }
   const args={items,action:op.value,target,revision:revision()}
   const r=(await tool('preview_batch',args)).structuredContent
   info.textContent=op.selectedOptions[0].textContent+' '+(op.value==='move'?dest.selectedOptions[0].textContent:tag.hidden?'':target)+' · 将修改 '+summary(r)
   ok.hidden=!r.count;ok.textContent='确认修改'
   const request=crypto.randomUUID()
   ok.onclick=()=>run(()=>apply({...args,request}))
 }
 async function apply(args){
   const r=(await tool('edit_batch',args)).structuredContent
   info.textContent='已处理 '+summary(r)
   ok.hidden=$('batchOptions').hidden=true;mode(false);await show(true)
 }
 $('undoBatch').onclick=()=>{
   const request=last
   reset();$('batchOptions').hidden=true;$('batchTitle').textContent='撤销最近一次批量修改？'
   info.textContent='后续修改过或已锁定的条目将跳过。'
   ok.textContent='确认撤销';ok.onclick=()=>run(()=>apply({action:'undo',request}));box.showModal()
 }
 return {toggle,count,mode,last(id){last=id;$('undoBatch').hidden=!id}}
}
