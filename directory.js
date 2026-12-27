import {batchUI} from './batch.js'
import {localIndex,related,pair} from './lookup.js'
export function directoryUI({$,button,el,tool,openNote,restore,notice}){
 const index=localIndex(tool),subject=$('subjectFilter'),book=$('bookFilter')
 let books=[]
 function fillBooks(){
   const value=book.value
   book.replaceChildren(new Option('全部 PDF',''),...books.filter(b=>!subject.value||b.subject===subject.value).map(b=>new Option(b.title,b.key)))
   book.value=value
   if(book.selectedIndex<0)book.selectedIndex=0
 }
 $('filter').onclick=()=>{$('filters').hidden=!$('filters').hidden}
 subject.onchange=()=>{fillBooks();search()}
 book.onchange=()=>search()
 $('resetFilters').onclick=()=>{subject.value='';book.value='';fillBooks();select('')}
 const batch=batchUI({$,el,button,tool,options,show,revision:()=>revision})
 let sorting=false
 $('reorder').onclick=()=>{
   sorting=!sorting;$('reorder').textContent=sorting?'完成排序':'目录排序'
   global.classList.toggle('drawer',sorting)
   draw()
 }
 let settings=[]
 const pref=k=>settings.find(t=>t.key===k)
 async function savePref(key,value){
   const r=await tool('save_preference',{key,value,revision:pref(key)?.revision||0})
   settings=settings.filter(t=>t.key!==key).concat({key,value,revision:r.structuredContent.revision})
 }
 let directory=[],revision=0,folder='',trash=false,seq=0,next,timer
 let tab='',memory={}
 try{memory=JSON.parse(localStorage.getItem('kb-layout'))||{}}catch{}
 const closed=new Set(memory.closed)
 const pane=globalThis.document.querySelector('.kbResults')
 function save(){
   try{localStorage.setItem('kb-layout',JSON.stringify({closed:[...closed],folder,tab,order:$('kbSort').value,y:pane.scrollTop,tree:$('kbFolders').scrollTop}))}catch{}
 }
 function select(id,t=''){
   folder=id;tab=t;trash=false;global.classList.remove('drawer')
   $('kbSort').value=t==='recent'?'created':$('kbSort').value
   draw();save();search()
 }
 const get=id=>directory.find(t=>t.id===id)
 const global=$('globalKB'),list=$('kbList'),status=$('kbStatus')
 function options(select,current,root){
   select.replaceChildren()
   if(root)select.add(new Option(root,''))
   for(const t of directory)select.add(new Option((t.blocked?'🔒 ':'')+t.path,t.id))
   select.value=current||''
 }
 async function load(){
   const data=(await tool('read_directory')).structuredContent
   batch.last(data.lastEdit)
   books=data.books||[]
   const value=subject.value
   subject.replaceChildren(new Option('全部学科',''),...[...new Set(books.map(b=>b.subject))].map(t=>new Option(t,t)))
   subject.value=value;fillBooks()
   settings=data.settings||[];directory=data.rows;revision=data.revision
 }
 function draw(){
   const tree=$('kbTree')
   const top=$('kbFolders').scrollTop
   tree.replaceChildren()
   function item(id,title,depth=0,t=''){
     const b=button(title,()=>select(id,t))
     b.style.paddingLeft=10+Math.min(6,depth)*14+'px'
     b.setAttribute('aria-pressed',!trash&&folder===id&&tab===t)
     const row=el('div');row.append(b);tree.append(row)
     if(id&&directory.some(x=>x.parent===id)){
       const toggle=button(closed.has(id)?'▸':'▾',()=>{closed.has(id)?closed.delete(id):closed.add(id);draw();save()})
       toggle.setAttribute('aria-label','展开或折叠'+title);row.append(toggle)
     }
     return row
   }
   item('','全部收藏')
   item('','最近收藏',0,'recent');item('','置顶收藏',0,'pin')
   tree.append(el('small','学科目录'))
   function branch(parent){
     const key='sort:'+parent,order=JSON.parse(pref(key)?.value||'[]')
     const pos=t=>order.includes(t.id)?order.indexOf(t.id):Infinity
     const siblings=directory.filter(x=>x.parent===parent).sort((a,b)=>pos(a)-pos(b))
     async function move(from,to){
       if(from<0||to<0||from===to||to>=siblings.length)return
       const next=siblings.map(t=>t.id)
       next.splice(to,0,next.splice(from,1)[0])
       try{await savePref(key,JSON.stringify(next));draw()}catch(e){status.textContent=e.message}
     }
     for(const [i,t] of siblings.entries()){
       const row=item(t.id,(t.blocked?'🔒 ':'')+t.name,t.depth-1)
       if(sorting){
         row.dataset.key=t.id
         const grip=button('⠿',()=>{});grip.className='grip'
         grip.setAttribute('aria-label','拖动排序')
         grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);row.className='dragging'}
         grip.onpointercancel=()=>row.className=''
         grip.onpointerup=e=>{
           row.className=''
           const id=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-key]')?.dataset.key
           move(i,siblings.findIndex(t=>t.id===id))
         }
         row.append(button('↑',()=>move(i,i-1)),button('↓',()=>move(i,i+1)),grip)
       }
       if(!closed.has(t.id))branch(t.id)
     }
   }
   branch('');$('kbFolders').scrollTop=top
   $('kbSort').disabled=tab==='recent'
   $('batch').disabled=trash
   $('kbTrash').textContent=trash?'返回收藏':'回收站'
   $('kbTitle').textContent=trash?'知识库回收站':tab==='recent'?'最近收藏 · 最新 30 条':tab==='pin'?'置顶收藏':get(folder)?.path||'全部收藏'
   $('editDir').disabled=!folder||trash
   $('addDir').disabled=trash||!!get(folder)?.blocked
 }
 function highlight(text,marks){
   const node=el('span',text)
   if(marks?.length){
     const tokens=marks.filter(Boolean).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
     if(tokens.length)node.replaceChildren(...text.split(new RegExp('('+tokens.join('|')+')','ig')).map((s,i)=>i%2?el('mark',s):s))
   }
   return node
 }
 async function results(query,offset){
   const order=$('kbSort').value
   if(query&&!trash)try{
     const idx=await index()
     const inside=id=>id===folder||!!get(id)?.parent&&inside(get(id).parent)
     const hits=idx.find(query,r=>(tab!=='pin'||r.pinned)&&(!subject.value||subject.value===r.subject)&&(!book.value||book.value===r.book)&&(!folder||r.folders.some(inside)))
     hits.sort((a,b)=>b.score-a.score||(order==='page'?a.bookTitle.localeCompare(b.bookTitle)||a.book.localeCompare(b.book)||a.page-b.page:b[order]-a[order])||a.id.localeCompare(b.id))
     return {items:hits.slice(offset,offset+30),next:hits.length>offset+30?offset+30:null}
   }catch{}
   return (await tool('list_knowledge',{deleted:trash,order,pinned:tab==='pin',...(subject.value?{subject:subject.value}:{}),...(book.value?{book:book.value}:{}),...(query?{query}:{}),...(folder?{folder}:{}),offset})).structuredContent
 }
 async function search(more=false){
   const v=++seq,query=$('kbSearch').value.trim()
   if(!more){pane.scrollTop=0;list.replaceChildren()}
   $('kbMore').hidden=true;status.textContent='正在查找…'
   try{
     const data=await results(query,more?next:0)
     if(v!==seq)return
     for(const r of data.items){
       const b=button('',async()=>{if(batch.toggle(r))return;if(trash){await restore(r);await show(true)}else openNote(r)})
       b.append(el('strong',(trash?'恢复 · ':r.pinned?'★ ':'')+r.title),el('small',[r.subject,r.bookTitle,'第 '+r.page+' 页',r.unavailable].filter(Boolean).join(' · ')))
       if(query)b.append(highlight(r.snippet,r.marks||[query]))
       b.dataset.id=r.id;b.dataset.version=r.version;list.append(b)
     }
     batch.count();$('batch').disabled=trash
     next=tab==='recent'?null:data.next;$('kbMore').hidden=next==null
     status.textContent=list.childElementCount?(next?'已显示 ':'共 ')+list.childElementCount+' 条':query?'没有匹配结果':'这里还没有收藏'
   }catch(e){if(v===seq)status.textContent=e.message}
 }
 async function show(keep=false){
   const y=keep?pane.scrollTop:memory.y,dy=keep?$('kbFolders').scrollTop:memory.tree
   global.hidden=false
   if(!keep){trash=false;folder=memory.folder||'';tab=memory.tab||'';$('kbSort').value=memory.order||'created';$('kbSearch').value='';global.classList.remove('drawer')}
   try{
     await load();if(!get(folder))folder='';draw();await search()
     while(y>pane.scrollHeight-pane.clientHeight&&next!=null&&!$('kbMore').hidden)await search(true)
     pane.scrollTop=y||0;$('kbFolders').scrollTop=dy||0
   }catch(e){status.textContent=e.message}
 }
 function edit(old){
   $('dirHeading').textContent=old?'管理分类':'新建分类'
   $('dirName').value=old?.name||''
   $('dirLock').checked=!!old?.locked
   options($('dirParent'),old?old.parent:folder,'顶层目录')
   $('dirError').textContent=''
   $('dirForm').onsubmit=async e=>{
     e.preventDefault()
     try{
       const r=await tool('edit_directory',{...(old?{id:old.id}:{}),revision,name:$('dirName').value.trim(),parent:$('dirParent').value,locked:$('dirLock').checked})
       tab='';folder=r.structuredContent.id;$('dirDialog').close();await show(true)
     }catch(e){$('dirError').textContent=e.message}
   }
   $('dirDialog').showModal()
 }
 $('dirCancel').onclick=()=>$('dirDialog').close()
 $('addDir').onclick=()=>edit()
 $('editDir').onclick=()=>edit(get(folder))
 $('openGlobal').onclick=()=>show()
  $('kbSort').onchange=()=>search()
 pane.addEventListener('scroll',()=>{if(!global.hidden&&!trash)save()},{passive:true})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!global.hidden&&!trash)save()})
 $('kbMenu').onclick=e=>{if(e.target.tagName==='BUTTON')$('kbMenu').open=false}
 $('kbHome').onclick=()=>{batch.mode(false);if(!trash)save();memory={folder,tab,order:$('kbSort').value,y:pane.scrollTop,tree:$('kbFolders').scrollTop};global.hidden=true}
 $('kbDrawer').onclick=()=>global.classList.toggle('drawer')
 $('kbRefresh').onclick=()=>show(true)
 $('kbTrash').onclick=()=>{trash=!trash;tab='';folder='';draw();search()}
 $('kbSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>search(),250)}
 $('kbMore').onclick=()=>search(true)
 $('assign').onclick=async()=>{
   const r=current
   try{
     await load()
     $('correction').value='one'
     options($('dirMain'),r.folders[0])
     const related=$('dirOther');related.replaceChildren()
     for(const t of directory){
       const label=el('label'),input=el('input')
       input.type='checkbox';input.value=t.id;input.checked=r.folders.slice(1).includes(t.id)
       label.append(input,t.path);related.append(label)
     }
     $('assignError').textContent=''
     $('assignForm').onsubmit=async e=>{
       e.preventDefault()
       try{
         const folders=[...new Set([$('dirMain').value,...Array.from(related.querySelectorAll(':checked'),c=>c.value)])]
         const res=await tool('update_knowledge',{id:r.id,version:r.version,folders,protect:true})
         Object.assign(r,{folders,version:res.structuredContent.version})
         $('assignDialog').close();current=r;display(r)
         const t=get(folders[0]),choice=$('correction').value
         try{
           if(choice==='prefer')await savePref('prefer:'+JSON.stringify([r.subject,r.topic]),t.id)
           if(choice==='lock'&&!t.blocked)await tool('edit_directory',{id:t.id,parent:t.parent,name:t.name,revision,locked:true})
           $('reviewStatus').textContent='已保存分类'
         }catch(e){$('reviewStatus').textContent='本条分类已保存，附加设置未保存 · '+e.message}
         changed()
       }catch(e){$('assignError').textContent=e.message}
     }
     $('assignDialog').showModal()
   }catch(e){$('reviewStatus').textContent=e.message}
 }
 $('assignCancel').onclick=()=>$('assignDialog').close()
 let current
 function display(r){current=r;$('assign').textContent='分类 · '+(get(r.folders[0])?.path||r.topic)+(r.folders.length>1?' +'+(r.folders.length-1):'')}
 function changed(){if(!global.hidden)show(true);else $('refresh').click()}
 const trail=[],box=$('related'),back=$('relatedBack')
 async function links(r,note){
   if(!note.link)trail.length=0
   back.hidden=!trail.length;box.hidden=true;box.open=false
   if(global.hidden)return
   try{
     const rows=related(await index(),r.id,new Set(settings.filter(t=>t.value==='1').map(t=>t.key)))
     if(current!==r||!rows.length)return
     box.replaceChildren();box.hidden=false
     const summary=el('summary');box.append(summary)
     const count=()=>{summary.textContent='相关收藏（'+(box.childElementCount-1)+'）';box.hidden=box.childElementCount===1}
     for(const item of rows){
       const row=el('div')
       const jump=button(item.title,()=>{
         trail.push({id:r.id,sequence:r.turns[r.hit].sequence,link:true,y:$('reviewBody').scrollTop})
         openNote({id:item.id,link:true})
       })
       jump.append(el('small',item.subject+' · '+item.bookTitle+' · 第 '+item.turns[0].page+' 页'))
       row.append(jump,button('隐藏',async()=>{
         try{await savePref(pair(item.id,r.id),'1');row.remove();count()}catch(e){$('reviewStatus').textContent=e.message}
       }));box.append(row)
     }
     count()
     if(note.y){box.open=true;$('reviewBody').scrollTop=note.y}
   }catch{}
 }
 back.onclick=()=>{if(trail.length)openNote(trail.pop())}
 return {links,settings:()=>settings,savePref,show,display,changed,options,load,get,visible:()=>!global.hidden,hide(){global.hidden=true}}
}
