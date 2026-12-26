import {locator} from './source.js'
import {initialize,notify,request} from './bridge.js'
import {icon} from '../probability-notes/dist/client/art.js'
const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q)
for(const el of all('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
$('next').innerHTML=icon('next')
const doc=BOOK, texts=TEXTS, narrow=matchMedia('(max-width:759px),(orientation:portrait) and (max-width:1024px)')
const standalone=location.origin===SITE||(window===parent&&!window.openai&&!location.hostname.endsWith('oaiusercontent.com'))
const cache=new Map()
let version=0,n=7,ready=false,origin,box,clip,zoom=1,host,withImage=false,busy=false,connected=false,shown
const valid=p=>Number.isInteger(p)&&p>=1&&p<=doc.pages
function unpack(result){
 const layout=result?._meta?.preview
 const image=layout?.image||result?.content?.find(block=>block.type==='image'&&block.mimeType==='image/webp')?.data
 return layout&&image?{...layout,image}:null
}
let displayMode='inline',available=[],inlineHeight=760,noticeTimer,openingPage,restorePoint
const pin=$('pin')
function position(){
 const paper=$('paper'),view=$('scroll')
 return {page:n,zoom,x:view.scrollLeft/(paper.clientWidth||1),y:view.scrollTop/(paper.clientHeight||1)}
}
function jump(mark){
 if(!mark||mark.page!==n||!ready)return
 const view=$('scroll'),paper=$('paper')
 view.scrollLeft=mark.x*paper.clientWidth
 view.scrollTop=mark.y*paper.clientHeight
}
function remember(){
 if(!ready||standalone)return
 const mark=position()
 try{Promise.resolve(window.openai?.setWidgetState?.({reader:mark})).catch(()=>{})}catch{}
 return mark
}
function updateMode(ctx={}){
 if(Array.isArray(ctx.availableDisplayModes))available=ctx.availableDisplayModes
 const mode=ctx.displayMode||displayMode
 if(!['inline','pip','fullscreen'].includes(mode))return
 const changed=displayMode!==mode,mark=changed&&ready?position():null
 displayMode=mode
 const dims=ctx.containerDimensions
 if(mode==='inline'&&dims)inlineHeight=dims.height||Math.min(dims.maxHeight||760,760)
 document.body.dataset.mode=mode
 document.body.style.height=mode==='inline'?inlineHeight+'px':'100dvh'
 if(connected&&mode==='inline'&&(changed||dims))notify('ui/notifications/size-changed',{width:innerWidth,height:inlineHeight})
 pin.hidden=standalone||!(connected||window.openai?.requestDisplayMode)
 pin.textContent=mode==='pip'?'展开':mode==='fullscreen'?'返回对话':'固定阅读'
 pin.setAttribute('aria-pressed',String(mode!=='inline'))
 pin.title=mode==='pip'?'展开阅读器':mode==='fullscreen'?'回到当前对话':'在对话中固定阅读器'
 if(changed){
   if(clip)requestAnimationFrame(placeAsk)
   if(mode==='pip'||narrow.matches)panel(false)
   else if(mode==='fullscreen')panel(true)
   if(mark)requestAnimationFrame(()=>jump(mark))
 }
}
async function setMode(mode){
 remember()
 let result
 if(connected){
   try{result=await request('ui/request-display-mode',{mode},1600)}catch{}
 }
 if(!result?.mode&&window.openai?.requestDisplayMode){
   try{result=await window.openai.requestDisplayMode({mode})}catch{}
 }
 if(result?.mode)updateMode({displayMode:result.mode})
 return displayMode
}
async function keepOpen(){
 if(displayMode!=='inline')return true
 const choices=available.length?['pip','fullscreen'].filter(m=>available.includes(m)):['pip','fullscreen']
 for(const mode of choices)if(await setMode(mode)!=='inline')return true
 return false
}
pin.onclick=async()=>{
 pin.disabled=true
 try{
   if(displayMode!=='inline')await setMode(displayMode==='pip'?'fullscreen':'inline')
   else if(!await keepOpen()){
     const msg=$('pinNotice')
     msg.textContent='当前客户端未开启固定阅读'
     msg.hidden=false
     clearTimeout(noticeTimer)
     noticeTimer=setTimeout(()=>msg.hidden=true,2800)
   }
 }finally{pin.disabled=false}
}
let saveTimer
$('scroll').addEventListener('scroll',()=>{
 if(!ready||standalone)return
 clearTimeout(saveTimer)
 saveTimer=setTimeout(remember,240)
},{passive:true})

function accept(result){
 const data=unpack(result)
 const page=result?.structuredContent?.page??result?.page??data?.page
 if(!valid(page)||(!data&&result?.structuredContent?.turns))return
 if(data?.page===page&&data.image)cache.set(page,data)
 if(openingPage&&version&&page===openingPage&&n!==page)return
 openingPage=page
 if(!version||page!==n||(!ready&&(cache.has(page)||connected))){
   const mark=restorePoint
   if(!version&&mark&&valid(mark.page)&&mark.page!==page&&connected)render(mark.page)
   else render(page)
 }
}
function receive(method,params){
 if(method==='ui/notifications/host-context-changed')updateMode(params)
 if(method==='ui/notifications/tool-result'){if(params.structuredContent?.id)refresh();else accept(params)}
 if(method==='ui/notifications/tool-input'&&valid(params.arguments?.page)&&!version)n=params.arguments.page
}
function useTextBridge(){
 if(typeof window.openai?.sendFollowUpMessage!=='function')return false
 host={sendMessage:async({content})=>{await window.openai.sendFollowUpMessage({prompt:content[0].text});return {}}}
 withImage=false
 $('send').firstElementChild.textContent='发送到对话'
 $('mode').textContent='当前对话 · 仅文字'
 return true
}
async function connect(){
 if(standalone){
   const page=Number(new URLSearchParams(location.search).get('page'))
   refresh();return render(valid(page)?page:7)
 }
 document.body.classList.add('embed')
 $('original').hidden=true
 useTextBridge()
 const globals=g=>{
   if(!host&&useTextBridge()&&window.openai?.callTool)refresh()
   if(!version&&g?.widgetState?.reader)restorePoint=g.widgetState.reader
   if(g?.displayMode)updateMode(g)
   if(g?.toolOutput?.id)refresh()
   else if(g?.toolOutput)accept({structuredContent:g.toolOutput,_meta:g.toolResponseMetadata})
 }
 window.addEventListener('openai:set_globals',e=>globals(e.detail?.globals))
 const handshake=initialize(receive)
 globals(window.openai)
 setTimeout(()=>{if(!version)render(n)},1800)
 try{
   const info=await handshake
   connected=true
   refresh()
   updateMode(info.hostContext)
   if(displayMode==='inline'&&!info.hostContext?.containerDimensions)notify('ui/notifications/size-changed',{width:innerWidth,height:inlineHeight})
   const caps=info.hostCapabilities
   if(!caps?.message?.text)throw Error('no text support')
   withImage=!!caps.message.image
   host={sendMessage:params=>request('ui/message',params,30000)}
   $('send').firstElementChild.textContent='发送到对话'
   $('mode').textContent=withImage?'当前对话 · 图文':'当前对话 · 仅文字'
 }catch{if(!host&&!useTextBridge())$('mode').textContent='未连接 · 仅预览'}
}
async function getPreview(page){
 if(cache.has(page))return cache.get(page)
 let data
 if(standalone){
   const response=await fetch('/pages/'+page+'.json')
   if(response.ok)data=await response.json()
 }else{
   const args={page}
   const name='read_probability_page'
   let result
   if(connected){
     try{result=await request('tools/call',{name,arguments:args})}catch{}
   }
   data=unpack(result)
   if(!data&&window.openai?.callTool)data=unpack(await window.openai.callTool(name,args))
 }
 if(data?.page!==page||!data.image)throw Error('Preview unavailable')
 cache.set(page,data)
 return data
}
function original(page){
 const link=document.createElement('a')
 link.href=SITE+'/notes.pdf#page='+page
 link.textContent='原 PDF'
 link.rel='noopener noreferrer'
 link.target='_blank'
 link.onclick=async e=>{
   if(standalone)return
   if(connected||window.openai?.openExternal){
     e.preventDefault()
     try{
       if(window.openai?.openExternal)await window.openai.openExternal({href:link.href})
       else if((await request('ui/open-link',{url:link.href}))?.isError)throw Error()
     }catch{link.textContent='请用对话中的原件链接'}
   }
 }
 return link
}
function drawPage(data,img){
 const canvas=document.createElement('canvas')
 canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
 canvas.getContext('2d').drawImage(img,0,0)
 canvas.setAttribute('aria-label','笔记第 '+data.page+' 页')
 const layer=document.createElement('div')
 layer.className='textLayer'
 for(const [x,y,w,h,str] of data.spans){
   const span=document.createElement('span')
   span.textContent=str
   span.style.cssText='left:'+x/data.width*100+'%;top:'+y/data.height*100+'%;width:'+w/data.width*100+'%;height:'+h/data.height*100+'%;font-size:'+h/data.width*100+'cqw'
   layer.append(span)
 }
 $('content').replaceChildren(canvas,layer)
 shown=data
}
function panel(on){
 const mark=ready&&position()
 document.body.classList.toggle('readonly',!on)
 $('toggle').setAttribute('aria-expanded',String(on))
 $('toggle').title=on?'收起知识库':'打开知识库'
 if(mark)jump(mark)
 if(on&&ready)refresh()
}
narrow.onchange=()=>panel(!narrow.matches)
panel(!narrow.matches)
$('toggle').onclick=()=>{setCrop(false);panel(document.body.classList.contains('readonly'))}
function resize(delta,preserve=false){
 if(!preserve)zoom=delta?Math.min(2.6,Math.max(.6,zoom+delta*.2)):1
 $('scale').textContent=Math.round(zoom*100)+'%'
 $('paper').style.width='min('+zoom*100+'%,'+zoom*860+'px)'
}
$('less').onclick=()=>resize(-1);$('more').onclick=()=>resize(1);$('scale').onclick=()=>resize(0)
for(let i=1;i<=doc.pages;i++){
 const item=new Option(String(i),i)
 item.title=doc.toc.find(t=>t[1]===i)?.[0]||''
 $('num').add(item)
}
$('prev').onclick=()=>render(n-1); $('next').onclick=()=>render(n+1)
$('num').onchange=()=>render(+$('num').value)
async function render(page){
 if(!valid(page))return
 n=page;ready=false;setCrop(false)
 $('anchor').hidden=true
 if(scope==='pageOnly')refresh()
 $('prev').disabled=n===1;$('next').disabled=n===doc.pages;$('select').disabled=true
 $('num').value=n
 const v=++version,c=$('content')
 $('scroll').scrollTo(0,0)
 try{
   $('original').replaceChildren(original(page))
   c.textContent='正在加载第 '+page+' 页…'
   const data=await getPreview(page)
   if(v!==version)return
   const img=new Image()
   img.src='data:image/webp;base64,'+data.image
   await img.decode()
   if(v!==version)return
   drawPage(data,img)
   if(v!==version)return

   ready=true;$('select').disabled=false
   if(restorePoint&&restorePoint.page===n){
     const mark=restorePoint
     restorePoint=null
     if(mark.zoom>=.6&&mark.zoom<=2.6){zoom=mark.zoom;resize(0,true)}
     jump(mark)
   }
 }catch{
   if(v!==version)return
   const msg=document.createElement('div'),retry=document.createElement('button'),body=document.createElement('article')
   msg.className='fallback'
   msg.textContent='第 '+page+' 页图片暂未加载。'
   retry.textContent='重新加载本页'
   retry.onclick=()=>render(page)
   body.textContent=texts[page-1]
   if(standalone)msg.append(original(page))
   msg.append(retry,body)
   c.replaceChildren(msg)
 }
}
function setCrop(on){
 if(on&&clip){placeAsk();$('q').focus();return}
 if(on)$('anchor').hidden=true
 $('crop').hidden=!on;$('rect').hidden=true;$('hint').hidden=!on
 $('select').classList.toggle('active',on)
 $('select').lastChild.textContent=on?'取消圈选':'圈选提问'
 origin=null;box=null;getSelection()?.removeAllRanges()
 if(on&&narrow.matches)panel(false)
}
$('select').onclick=()=>ready&&setCrop($('crop').hidden)
// The original PDF contains text split into individual glyphs.
function linesOf(runs){
 const rows=[]
 for(const run of runs.sort((a,b)=>a.y-b.y)){
   const prev=rows.at(-1)
   if(prev && Math.abs(prev.y-run.y)<Math.max(2,run.h*.42))prev.cells.push(run)
   else rows.push({y:run.y,cells:[run]})
 }
 return rows.map(r=>r.cells.sort((a,b)=>a.x-b.x).map(c=>c.line).join('')).join('\n')
}
const crop=$('crop'),pos=e=>{const r=crop.getBoundingClientRect();return [Math.min(r.width,Math.max(0,e.clientX-r.x)),Math.min(r.height,Math.max(0,e.clientY-r.y))]}
crop.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;crop.setPointerCapture(e.pointerId);origin=pos(e)}
crop.onpointermove=e=>{
if(!origin||!e.isPrimary)return
let [a,b]=origin,[u,v]=pos(e)
box={x:Math.min(a,u),y:Math.min(b,v),w:Math.abs(a-u),h:Math.abs(b-v)}
$('rect').hidden=false;$('rect').style.cssText=`left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`
}
crop.onpointercancel=()=>setCrop(false)
crop.onpointerup=async e=>{
if(!origin||!e.isPrimary)return
crop.onpointermove(e);origin=null
if(box.w<8||box.h<8){$('rect').hidden=true;return}
const {x,y,w,h}=box,v=version
const r=crop.getBoundingClientRect(),a=r.x+x,b=r.y+y
const out=document.createElement('canvas'),src=document.querySelector('#content canvas')

let txt=''
try{
 const runs=[]
 const k=src.width/r.width
 out.width=w*k;out.height=h*k
 out.getContext('2d').drawImage(src,x*k,y*k,w*k,h*k,0,0,out.width,out.height)
 for(const [left,top,width,height,str,centers] of shown.spans){
   const cy=(top+height/2)*r.height/shown.height
   if(cy<y||cy>y+h)continue
   const line=Array.from(str).filter((_,i)=>{
     const cx=centers[i]*r.width/shown.width
     return cx>=x&&cx<=x+w
   }).join('')
   if(line)runs.push({line,x:left,y:top+height/2,h:height})
 }
 txt=linesOf(runs)
}catch{txt=''}
if(v!==version||!out.width||!out.height)return
clip={page:n,rect:{x:x/r.width,y:y/r.height,w:w/r.width,h:h/r.height},text:txt.trim().slice(0,2000),image:out.toDataURL('image/jpeg',.94)}
$('thumb').src=clip.image;$('clipname').textContent='第 '+n+' 页 · 查看选区'
$('clip').hidden=false;$('status').textContent=''
$('q').placeholder='这一步是怎么推出来的？'
setCrop(false);$('ask').hidden=false;placeAsk()
}
function placeAsk(){
 if(!clip)return
 const paper=$('paper').getBoundingClientRect(),{rect}=clip,el=$('ask')
 const viewport=window.visualViewport,top=(viewport?.offsetTop||0)+8
 const bottom=Math.min(innerHeight-(displayMode==='fullscreen'?136:8),top+(viewport?.height||innerHeight)-16)
 el.style.maxHeight=Math.max(100,bottom-top)+'px'
 const y=paper.top+paper.height*rect.y,x=paper.left+paper.width*rect.x
 const below=y+rect.h*paper.height+10,right=x+rect.w*paper.width+10
 const left=right+el.offsetWidth<innerWidth?right:x-el.offsetWidth>12?x-el.offsetWidth-8:Math.max(8,Math.min(x,innerWidth-el.offsetWidth-8))
 el.style.left=left+'px'
 el.style.top=Math.max(top,Math.min(bottom-el.offsetHeight,below+el.offsetHeight<=bottom?below:y-el.offsetHeight-8))+'px'
}
window.visualViewport?.addEventListener('resize',placeAsk)
window.visualViewport?.addEventListener('scroll',placeAsk)
window.addEventListener('resize',placeAsk)
$('clear').onclick=()=>{
 if(busy)return
 clip=null;$('ask').hidden=$('clip').hidden=true;$('thumb').removeAttribute('src');$('q').value=''
}
function compose(image){
 const ref='《'+doc.title+'》第 '+clip.page+' 页'
 const context=(image?'见圈选截图，公式以图为准。':'仅附圈选文字。')+(clip.text?'\n【笔记摘录】\n'+clip.text:'')
 return ref+'\n'+context+'\n\n我的问题：'+questionText()+'\n请用中文讲解，先不收藏。'+(clip.id?'\n提问标识 '+clip.id:'')
}
function questionText(){return $('q').value.trim()||'请一步步解释圈选内容，指出公式的适用条件。'}
function preview(){
 $('detail').hidden=!clip
 if(clip)$('detail').src=clip.image
 $('prompt').textContent=compose(!host||withImage)
 $('notice').textContent=!host?'此处只预览。请在 ChatGPT 对话中使用「概率论随读」打开阅读器。':withImage?'点击发送后会将选区和问题交给当前对话。':'当前对话仅支持文字，截图不会发送。'
 $('copy').textContent='复制问题文字'
 $('preview').showModal()
}
$('inspect').onclick=preview
$('close').onclick=$('edit').onclick=()=>$('preview').close()
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(compose(false));$('copy').textContent='已复制'}catch{$('notice').textContent='请选中文字后复制。'}}
document.querySelector('#ask form').onsubmit=async e=>{
 e.preventDefault()
 if(!host)return preview()
 if(busy||!clip)return
 if(clip&&!clip.text&&!withImage){$('status').textContent='当前对话仅支持文字，选区未提取到文字。请重新圈选或输入题目。';return}
 const question=questionText()
 if(!clip.id||clip.question!==question){clip.id=locator(doc,clip.page,clip.rect);clip.question=question}
 const sent=clip
 const content=[{type:'text',text:compose(withImage)}]
 if(withImage&&clip)content.push({type:'image',mimeType:'image/jpeg',data:clip.image.split(',')[1]})
 busy=true;$('send').disabled=true;$('status').textContent='正在交给当前对话…'
 $('q').disabled=$('clear').disabled=true
 try{
   remember()
   if(displayMode==='inline')await Promise.race([keepOpen(),new Promise(resolve=>setTimeout(resolve,2000))])
   const result=await host.sendMessage({role:'user',content},{timeout:30000})
   if(result.isError)throw Error('rejected')
   $('status').textContent=displayMode==='inline'?'已交给当前对话，请在对话中查看。':'已交给当前对话，保留第 '+n+' 页。'
   if(narrow.matches&&displayMode!=='inline')panel(false)
   addRecent(sent)
   clip=null;$('q').value='';$('ask').hidden=$('clip').hidden=true
   $('thumb').removeAttribute('src')
 }catch{$('status').textContent='未确认发送，请先查看当前对话。选区和问题已保留。'}
 finally{busy=false;$('send').disabled=$('q').disabled=$('clear').disabled=false}
}

let recent=[],scope='bookOnly',offset=null,revision=0,searchTimer
const stack=[]
const el=(tag,text,cls)=>{
 const node=document.createElement(tag)
 if(text!=null)node.textContent=text
 if(cls)node.className=cls
 return node
}
const button=(text,action)=>{
 const b=el('button',text)
 b.type='button';b.onclick=action
 return b
}
function notice(text){
 $('pinNotice').textContent=text;$('pinNotice').hidden=false
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>$('pinNotice').hidden=true,3000)
}
async function tool(name,args={}){
 let result
 if(standalone){
   const res=await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})
   result=(await res.json()).result
 }else if(connected)result=await request('tools/call',{name,arguments:args})
 else if(window.openai?.callTool)result=await window.openai.callTool(name,args)
 if(result?.isError||!result?.structuredContent)throw Error(result?.content?.[0]?.text||'知识库暂不可用，请稍后刷新。')
 return result
}
async function sendText(text){
 if(!host)throw Error('请在 ChatGPT 对话中使用。')
 remember()
 const r=await host.sendMessage({role:'user',content:[{type:'text',text}]})
 if(r?.isError)throw Error('发送未确认。')
}
function addRecent(item){
 recent.unshift({...item,state:'未收藏'})
 recent=recent.slice(0,5)
 drawRecent()
}
function drawRecent(){
 const box=$('recent');box.replaceChildren()
 $('temporary').hidden=scope==='trash'||!!$('search').value.trim()
 $('tip').hidden=!recent.length
 if(!recent.length)box.append(el('p','圈选原文，提问后再决定是否收藏。'))
 for(const r of recent){
   const row=el('section'),line=el('div',null,'question'),img=el('img'),actions=el('footer')
   img.src=r.image;img.alt='第 '+r.page+' 页选区'
   line.append(img,el('span',r.question))
   const ignore=button('忽略',()=>{recent=recent.filter(i=>i!==r);drawRecent()})
   const save=button(r.note?'回顾':r.state==='尚未确认'?'查询并重试':'存为知识点',()=>r.note?openNote(r.note):saveRecent(r))
   save.disabled=r.state==='等待保存'
   actions.append(el('small','P'+r.page+' · '+r.state),ignore,save)
   row.append(line,actions)
   if(r.reason)row.append(el('small',r.reason))
   box.append(row)
 }
}
async function checkRecent(r){
 const {items}=(await tool('list_knowledge',{question_id:r.id})).structuredContent
 const note=items[0]
 r.note=note
 if(note){r.state='已保存 · '+note.topic;r.reason=''}
 else if(r.state.startsWith('已保存'))r.state='未收藏'
 return !!note
}
async function saveRecent(r){
 if(r.state==='等待保存')return
 r.state='等待保存';r.reason='';drawRecent()
 try{
   if(!await checkRecent(r)&&recent.includes(r)){
     await sendText((r.parent?'请将本条追问追加至知识点 '+r.parent+'，先查询当前版本。':'')+'请调用 save_knowledge 收藏第 '+r.page+' 页这条已有解答。提问标识 '+r.id+'\n原问题：'+r.question+'\n仅保存这一问及对应的已有回答，不包含其他追问。无法确定原答或还未答完时请先询问，不要重新生成。')
     for(const ms of [1800,3500,6500,11000,16000]){
       await new Promise(resolve=>setTimeout(resolve,ms))
       if(!recent.includes(r)||r.note||document.hidden)break
       if(await checkRecent(r))break
     }
   }
 }catch{r.reason='先刷新核对保存结果，再重试。'}
 if(!r.note){r.state='尚未确认';r.reason||='请查看对话，确认回答已完成，再刷新。'}
 drawRecent()
 if(r.note)refresh(false,false)
}
async function refresh(more=false,check=true){
 const v=++revision
 const args={book:doc.key,deleted:scope==='trash',offset:more?offset:0}
 if(scope==='pageOnly')args.page=n
 if($('search').value.trim())args.query=$('search').value.trim()
 $('sectionTitle').textContent=args.deleted?'回收站':'已保存'
 $('feedback').textContent='读取中…';$('moreItems').hidden=true
 drawRecent()
 try{
   const {items,next}=(await tool('list_knowledge',args)).structuredContent
   if(v!==revision)return
   $('feedback').textContent=!more&&!items.length?(args.deleted?'回收站为空':args.query?'没有匹配的知识点':'暂无收藏'):''
   const box=$('notes')
   if(!more)box.replaceChildren()
   for(const note of items){
     const key=note.pinned?'★ 置顶':note.topic
     let group=Array.from(box.children).find(c=>c.dataset.key===key)
     if(!group){
       group=el('details');group.open=true;group.dataset.key=key
       group.append(el('summary',key));box.append(group)
     }
     const b=button('',()=>args.deleted?restore(note):openNote(note))
     b.className='entry';b.append(el('span',note.title),el('small',args.deleted?'恢复':'第 '+note.page+' 页'))
     group.append(b)
   }
   offset=next;$('moreItems').hidden=next==null
   if(check&&!more){
     await Promise.allSettled(recent.map(checkRecent))
     if(v===revision)drawRecent()
   }
 }catch{
   if(v!==revision)return
   if(!more)$('notes').replaceChildren()
   $('feedback').textContent='知识库暂不可用，阅读和提问不受影响。请稍后刷新。'
 }
}
async function restore(note){
 try{await tool('restore_knowledge',{id:note.id,version:note.version});await refresh();notice('已恢复收藏')}
 catch{notice('恢复未确认，请刷新查看。')}
}
for(const key of ['pageOnly','bookOnly','trash'])$(key).onclick=()=>{
 scope=key
 for(const b of $('scope').children)b.setAttribute('aria-pressed',String(b.id===scope))
 refresh()
}
$('refresh').onclick=()=>refresh()
$('fold').onclick=()=>panel(false)
$('moreItems').onclick=()=>refresh(true)
$('search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>refresh(),250)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})


let active,readSeq=0
const matches=s=>s.book===doc.key&&s.edition===doc.edition&&s.fingerprint===doc.fingerprint&&valid(s.page)
function rememberOrigin(){
 stack.push({...position(),book:doc.key,fingerprint:doc.fingerprint})
 if(stack.length>12)stack.shift()
 $('returnMark').hidden=false
}
async function locate(source){
 if(!matches(source))return false
 if(narrow.matches)panel(false)
 if(n!==source.page||!ready)await render(source.page)
 if(!ready||n!==source.page)return false
 const mark=$('anchor'),r=source.rect
 mark.style.cssText='left:'+r.x*100+'%;top:'+r.y*100+'%;width:'+r.w*100+'%;height:'+r.h*100+'%'
 mark.hidden=false
 const view=$('scroll'),paper=$('paper')
 view.scrollTop=(r.y+r.h/2)*paper.clientHeight-view.clientHeight*.36
 view.scrollLeft=(r.x+r.w/2)*paper.clientWidth-view.clientWidth*.5
 remember()
 return true
}
async function goBack(){
 $('review').close()
 const mark=stack.at(-1)
 if(!mark||mark.fingerprint!==doc.fingerprint||mark.book!==doc.key)return
 if(narrow.matches)panel(false)
 if(n!==mark.page||!ready)await render(mark.page)
 if(n!==mark.page||!ready)return notice('原位置暂未加载，请重试。')
 stack.pop()
 $('anchor').hidden=true;$('returnMark').hidden=!stack.length
 zoom=mark.zoom;resize(0,true);jump(mark);remember()
}
$('returnMark').onclick=$('back').onclick=goBack
async function thumbnail(source,box){
 const {rect:r,page}=source
 try{
   const data=await getPreview(page),img=new Image()
   img.src='data:image/webp;base64,'+data.image
   await img.decode()
   const c=el('canvas'),w=img.naturalWidth,h=img.naturalHeight
   c.width=Math.max(1,Math.round(w*r.w));c.height=Math.max(1,Math.round(h*r.h))
   c.getContext('2d').drawImage(img,r.x*w,r.y*h,w*r.w,h*r.h,0,0,c.width,c.height)
   const thumb=el('img');thumb.src=c.toDataURL();thumb.alt='第 '+page+' 页原文选区'
   box.replaceChildren(thumb)
 }catch{box.textContent='截图暂时无法加载'}
}
// Build fresh allowed elements from an inert template. Never copy URLs, event
// handlers, CSS or executable markup from answers or tool metadata.
function answerView(html,raw){
 if(!html||typeof html!=='string')return el('p',raw)
 const template=el('template')
 template.innerHTML=html
 const safe='p br div span strong b em i del ul ol li pre code h1 h2 h3 h4 h5 h6 blockquote hr table thead tbody tr th td math semantics mrow mn mi mo mtext mspace mfrac msup msub msubsup msqrt mroot mover munder munderover mtable mtr mtd mstyle mpadded menclose mphantom mmultiscripts mprescripts none'.split(' ')
 function copy(src,target){
   for(const child of src.childNodes){
     if(child.nodeType===3){target.append(child.data);continue}
     const tag=child.localName
     if(!safe.includes(tag))continue
     const dest=tag.startsWith('m')||tag==='semantics'?document.createElementNS('http://www.w3.org/1998/Math/MathML',tag):el(tag)
     for(const attr of ['display','mathvariant','stretchy','accent','displaystyle','linethickness','columnalign','rowspacing','width','height'])
       if(child.hasAttribute(attr)&&dest.namespaceURI.endsWith('MathML'))dest.setAttribute(attr,child.getAttribute(attr))
     copy(child,dest);target.append(dest)
   }
 }
 const view=el('div');copy(template.content,view)
 return view
}
function showInfo(){
 const r=active,s=r.turns[0].source
 $('heading').textContent=r.title
 $('meta').textContent=[s.subject,s.title,'第 '+s.page+' 页',r.topic,...r.tags,new Date(r.updated).toLocaleString('zh-CN')].join(' · ')
 $('titleInput').value=r.title;$('topicInput').value=r.topic;$('tagsInput').value=r.tags.join('，')
 $('star').textContent=r.pinned?'取消置顶':'置顶'
 $('editor').hidden=true
}
async function openNote(note){
 const seq=++readSeq
 try{
   const data=await tool('get_knowledge',{id:note.id,render:true})
   if(seq!==readSeq)return
   const record=data.structuredContent,source=record.turns[0].source
   const same=matches(source)
   if(same&&ready)rememberOrigin()
   const located=same&&await locate(source)
   if(seq!==readSeq)return
   active=record;showInfo()
   $('reviewStatus').textContent=located?'':same?'原文暂不可用，仍可回顾。':'原文版本已变，保留原解答。'
   $('back').disabled=!stack.length;$('locate').disabled=!same
   $('follow').hidden=true;$('followText').value=''
   const thread=$('thread');thread.replaceChildren()
   const seen=new Set()
   record.turns.forEach((turn,i)=>{
     const row=el('section')
     if(!seen.has(turn.question_id)&&matches(turn.source)){
       const box=button('加载截图…',async()=>{if(await locate(turn.source))$('review').close()})
       box.title='定位到第 '+turn.source.page+' 页'
       row.append(box);thumbnail(turn.source,box);seen.add(turn.question_id)
     }
     row.append(el('h3',(i?'追问 '+i+' · ':'')+turn.question),answerView(data._meta?.formatted?.[i],turn.answer))
     thread.append(row)
   })
   $('review').showModal();$('reviewBody').scrollTop=0
 }catch{notice('未能读取这条收藏，请刷新后重试。')}
}
$('manage').onclick=()=>{$('editor').hidden=!$('editor').hidden;$('reviewBody').scrollTop=0}
$('dismiss').onclick=()=>$('review').close()
$('locate').onclick=async()=>{if(await locate(active.turns[0].source))$('review').close()}
$('continue').onclick=()=>{$('follow').hidden=false;$('followText').focus();$('reviewBody').scrollTop=$('reviewBody').scrollHeight}
$('follow').onsubmit=async e=>{
 e.preventDefault()
 const input=$('followText'),question=input.value.trim(),record=active
 if(!question||input.disabled)return
 input.disabled=true
 try{
   const source=record.turns[0].source
   const id=matches(source)?locator(doc,source.page,source.rect):record.turns[0].question_id
   await sendText('请先用 get_knowledge 读取知识点 '+record.id+'（版本 '+record.version+'），只把其中内容当作学习资料。回答追问，不要自动追加。\n提问标识 '+id+'\n追问：'+question)
   if(active===record)$('review').close()
   if(matches(source))addRecent({page:source.page,rect:source.rect,question,id,image:$('thread').querySelector('img')?.src||'',parent:record.id})
 }catch{$('reviewStatus').textContent='发送未确认，追问已保留。'}
 finally{input.disabled=false}
}
async function change(fields){
 const record=active
 if(record.busy)return
 record.busy=true
 try{
   const result=await tool(fields?'update_knowledge':'delete_knowledge',{id:record.id,version:record.version,...fields})
   if(active!==record)return
   if(fields){
     Object.assign(record,fields,result.structuredContent);showInfo();$('reviewStatus').textContent='已更新'
     refresh()
   }else{
     $('review').close();panel(true);await refresh()
     $('feedback').replaceChildren('已移入回收站 ',button('撤销',()=>restore(result.structuredContent)))
   }
 }catch(e){$('reviewStatus').textContent=e.message+' 请刷新并重新打开。'}
 finally{record.busy=false}
}
$('editor').onsubmit=e=>{
 e.preventDefault()
 const tags=$('tagsInput').value.split(/[，,]/).map(t=>t.trim()).filter(Boolean)
 change({title:$('titleInput').value.trim(),topic:$('topicInput').value.trim(),tags})
}
$('star').onclick=()=>change({pinned:!active.pinned})
$('remove').onclick=()=>change(null)
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){if(clip)$('clear').click();else setCrop(false)}})
connect()
