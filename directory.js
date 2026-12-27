export function directoryUI({$,button,el,tool,openNote,restore,notice}){
 let directory=[],revision=0,folder='',trash=false,seq=0,next,timer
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
   directory=data.rows;revision=data.revision
 }
 function draw(){
   const tree=$('kbTree')
   tree.replaceChildren()
   function item(id,title,depth=0){
     const b=button(title,()=>{folder=id;trash=false;global.classList.remove('drawer');draw();search()})
     b.style.paddingLeft=10+Math.min(6,depth)*14+'px'
     b.setAttribute('aria-pressed',!trash&&folder===id)
     tree.append(b)
   }
   item('','全部收藏')
   for(const t of directory)item(t.id,(t.blocked?'🔒 ':'')+t.name,t.depth-1)
   $('kbTitle').textContent=trash?'知识库回收站':get(folder)?.path||'全部收藏'
   $('editDir').disabled=!folder||trash
   $('addDir').disabled=trash||!!get(folder)?.blocked
 }
 async function search(more=false){
   const v=++seq,query=$('kbSearch').value.trim()
   if(!more)list.replaceChildren()
   $('kbMore').hidden=true;status.textContent='正在查找…'
   try{
     const data=(await tool('list_knowledge',{deleted:trash,...(query?{query}:{}),...(folder?{folder}:{}),offset:more?next:0})).structuredContent
     if(v!==seq)return
     for(const r of data.items){
       const b=button('',async()=>{if(trash){await restore(r);await show(true)}else openNote(r)})
       b.append(el('small',[r.subject,r.bookTitle,'第 '+r.page+' 页',r.unavailable].filter(Boolean).join(' · ')),
         el('strong',(trash?'恢复 · ':r.pinned?'★ ':'')+r.title),el('span',r.snippet),el('small',[r.path,...r.tags].join('   ')))
       list.append(b)
     }
     next=data.next;$('kbMore').hidden=next==null
     status.textContent=list.childElementCount?(next?'已显示 ':'共 ')+list.childElementCount+' 条':query?'没有匹配结果':'这里还没有收藏'
   }catch(e){if(v===seq)status.textContent=e.message}
 }
 async function show(keep=false){
   global.hidden=false
   if(!keep){trash=false;folder='';$('kbSearch').value='';global.classList.remove('drawer')}
   try{await load();if(!get(folder))folder='';draw();await search()}catch(e){status.textContent=e.message}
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
       folder=r.structuredContent.id;$('dirDialog').close();await show(true)
     }catch(e){$('dirError').textContent=e.message}
   }
   $('dirDialog').showModal()
 }
 $('dirCancel').onclick=()=>$('dirDialog').close()
 $('addDir').onclick=()=>edit()
 $('editDir').onclick=()=>edit(get(folder))
 $('openGlobal').onclick=()=>show()
 $('kbHome').onclick=()=>{global.hidden=true}
 $('kbDrawer').onclick=()=>global.classList.toggle('drawer')
 $('kbRefresh').onclick=()=>show(true)
 $('kbTrash').onclick=()=>{trash=!trash;folder='';draw();search()}
 $('kbSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>search(),250)}
 $('kbMore').onclick=()=>search(true)
 $('assign').onclick=async()=>{
   const r=current
   try{
     await load()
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
         const res=await tool('update_knowledge',{id:r.id,version:r.version,folders})
         Object.assign(r,{folders,version:res.structuredContent.version})
         $('assignDialog').close();current=r;display(r);changed()
       }catch(e){$('assignError').textContent=e.message}
     }
     $('assignDialog').showModal()
   }catch(e){$('reviewStatus').textContent=e.message}
 }
 $('assignCancel').onclick=()=>$('assignDialog').close()
 let current
 function display(r){current=r;$('assign').textContent='分类 · '+(get(r.folders[0])?.path||r.topic)+(r.folders.length>1?' +'+(r.folders.length-1):'')}
 function changed(){if(!global.hidden)show(true);else $('refresh').click()}
 return {show,display,changed,options,load,get,visible:()=>!global.hidden,hide(){global.hidden=true}}
}
