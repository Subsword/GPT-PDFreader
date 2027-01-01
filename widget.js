import {savePlan,reconcile} from './recent-save.js'
import {studyText} from './study.js'
import {organizer} from './organize.js'
import {directoryUI} from './directory.js'
import {inkReader} from './ink.js'
import {scratchpad} from './scratchpad.js'
import {settings,prefs} from './pen-input.js'
import {locator} from './source.js'
import {initialize,notify,request} from './bridge.js'
import {icon} from '../probability-notes/dist/client/art.js'
document.body.insertAdjacentHTML('beforeend',PANEL_HTML)
// Synchronous, inline CSS: no remote request, eval, or async host startup race.
document.getElementById('readerStyle').textContent=PANEL_CSS
const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q)
for(const el of all('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
$('next').innerHTML=icon('next')
let doc=BOOK
const books=BOOKS,positions=new Map()
let documents=books,categories=[...new Set(books.map(d=>d.subject))],category='',shelfVersion=0,opened=false
const narrow=matchMedia('(max-width:759px),(orientation:portrait) and (max-width:1024px)')
// The host can give a desktop or tablet a very narrow iframe. Use the
// device's short screen edge, independent of iframe size and orientation.
function phoneToolbar(){
 const ua=navigator.userAgent,short=Math.min(screen.width,screen.height)
 const phone=/iPhone|iPod/i.test(ua)||(
   short>0&&short<600&&!/iPad|Tablet|Macintosh|Windows NT/i.test(ua)&&
   (navigator.userAgentData?.mobile||/Android|HarmonyOS|Mobile/i.test(ua)))
 document.body.classList.toggle('phone',!!phone)
}
phoneToolbar()
window.addEventListener('resize',phoneToolbar)
const standalone=location.origin===SITE||(window===parent&&!window.openai&&!location.hostname.endsWith('oaiusercontent.com'))
const cache=new Map(),inflight=new Map()
let prefetchTimer,trashEntries=[],shelfAction,deleting=false
let version=0,n=7,ready=false,origin,box,clip,zoom=1,host,withImage=false,busy=false,connected=false,shown
const valid=p=>Number.isInteger(p)&&p>=1&&p<=doc?.pages
function unpack(result){
 const layout=result?._meta?.preview
 const image=layout?.image||result?.content?.find(block=>block.type==='image'&&block.mimeType==='image/webp')?.data
 return layout&&image?{...layout,image}:null
}
let linking=Promise.resolve()
let displayMode='inline',available=[],inlineHeight=760,noticeTimer,openingPage,restorePoint
const pin=$('pin')
function position(){
 const paper=$('paper'),view=$('scroll')
 return {book:doc.key,fingerprint:doc.fingerprint,page:n,zoom,x:view.scrollLeft/(paper.clientWidth||1),y:view.scrollTop/(paper.clientHeight||1)}
}
function jump(mark){
 if(!mark||mark.page!==n||!ready)return
 const view=$('scroll'),paper=$('paper')
 view.scrollLeft=mark.x*paper.clientWidth
 view.scrollTop=mark.y*paper.clientHeight
}
let savedMark,readingWrite,clock=0
function mergeReading(marks){
 const seen=new Set()
 const sorted=[...positions.values(),...marks].sort((a,b)=>b.at-a.at)
 positions.clear()
 for(const m of sorted){
   if(seen.has(m.subject)||!documents.some(b=>b.key===m.book&&b.fingerprint===m.fingerprint&&b.subject===m.subject))continue
   seen.add(m.subject)
   positions.set(m.book,m)
   if(positions.size===4)break
 }
}
function remember(){
 if(!ready||document.body.classList.contains('onShelf'))return
 const mark=position()
 const value=JSON.stringify(mark)
 if(value!==savedMark){
   savedMark=value
   clock=Math.max(clock+1,Date.now())
   mergeReading([{...mark,subject:doc.subject,at:clock}])
   readingWrite=tool('save_preference',{key:'reading',value,revision:clock}).catch(()=>{
     if(savedMark===value)savedMark=null
   })
 }
 if(standalone)return mark
 try{Promise.resolve(window.openai?.setWidgetState?.({reader:mark})).catch(()=>{})}catch{}
 return mark
}
function updateMode(ctx={}){
 if(Array.isArray(ctx.availableDisplayModes))available=ctx.availableDisplayModes
 const mode=ctx.displayMode||displayMode
 if(!['inline','pip','fullscreen'].includes(mode))return
 if(displayMode!==mode&&displayMode!=='inline')ink.close()
 const changed=displayMode!==mode,mark=changed&&ready?position():null
 displayMode=mode
 const dims=ctx.containerDimensions
 if(mode==='inline'&&dims)inlineHeight=dims.height||Math.min(dims.maxHeight||760,760)
 document.body.dataset.mode=mode
 document.body.style.height=mode==='inline'?inlineHeight+'px':'100dvh'
 if(connected&&mode==='inline'&&(changed||dims))notify('ui/notifications/size-changed',{width:innerWidth,height:inlineHeight})
 pin.hidden=standalone||!(connected||window.openai?.requestDisplayMode)
 $('wideShelf').hidden=pin.hidden
 $('wideShelf').textContent=mode==='fullscreen'?'返回对话':'展开'
 pin.textContent=mode==='pip'?'展开':mode==='fullscreen'?'返回对话':'固定阅读'
 pin.setAttribute('aria-pressed',String(mode!=='inline'))
 pin.title=mode==='pip'?'展开阅读器':mode==='fullscreen'?'回到当前对话':'在对话中固定阅读器'
 if(changed){
   if(mode!=='pip'&&ready)prefetch(version)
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
   if(displayMode==='fullscreen')ink.close()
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
function schedulePosition(){
 if(!ready)return
 clearTimeout(saveTimer)
 saveTimer=setTimeout(remember,240)
}
$('scroll').addEventListener('scroll',schedulePosition,{passive:true})
function flushReading(){
 remember()
 return Promise.allSettled([readingWrite,ink.flush()])
}
window.addEventListener('pagehide',remember)
document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()})

function accept(result){
 const state=result?.structuredContent||result
 if(opened||state?.turns||!state)return
 if(state.shelf){
   if(restorePoint?.book&&documents.some(b=>b.key===restorePoint.book&&b.fingerprint===restorePoint.fingerprint)){
     opened=true;openBook(restorePoint.book,restorePoint.page)
   }else showShelf()
   return
 }
 const data=unpack(result)
 const key=state.book||data?.book||books[0]?.key,page=state.page??data?.page
 const target=result?._meta?.book||documents.find(b=>b.key===key)
 if(!target||!Number.isInteger(page)||page<1||page>target.pages)return
 if(!documents.some(d=>d.key===key))documents=[...documents,target]
 opened=true
 if(data?.page===page&&data.image)cache.set(key+':'+page,data)
 if(restorePoint?.book&&restorePoint.book!==key){
   const prior=documents.find(d=>d.key===restorePoint.book&&d.fingerprint===restorePoint.fingerprint)
   if(prior)return openBook(prior.key,restorePoint.page)
   restorePoint=null
 }
 openBook(key,restorePoint?.page||page)
}
function receive(method,params){
 if(method==='ui/notifications/host-context-changed')updateMode(params)
 if(method==='ui/notifications/tool-result'){if(params.structuredContent?.id)refresh();else accept(params)}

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
   const query=new URLSearchParams(location.search),page=Number(query.get('page'))
   if(page||query.has('book')){
     if(!books.length||(query.has('book')&&!documents.some(b=>b.key===query.get('book'))))await syncShelf()
     const key=query.get('book')||books[0]?.key||(documents.length===1?documents[0].key:null)
     if(key&&documents.some(d=>d.key===key))return openBook(key,page||1)
   }
   return showShelf()
 }
 document.body.classList.add('embed')
 $('original').hidden=true
 useTextBridge()
 const globals=g=>{
   if(!host)useTextBridge()
   if(!version&&g?.widgetState?.reader)restorePoint=g.widgetState.reader
   if(g?.displayMode)updateMode(g)
   if(g?.toolOutput?.id)refresh()
   else if(g?.toolOutput)accept({structuredContent:g.toolOutput,_meta:g.toolResponseMetadata})
 }
 window.addEventListener('openai:set_globals',e=>globals(e.detail?.globals))
 const handshake=initialize(receive,flushReading)
 linking=handshake.then(()=>{connected=true},()=>{})
 globals(window.openai)
 setTimeout(()=>{if(!opened)syncShelf()},1800)
 try{
   const info=await handshake
   connected=true
   if(opened){if(document.body.classList.contains('onShelf'))syncShelf();else refresh()}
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
function getPreview(page){
 const key=doc.key+':'+page
 if(cache.has(key)){
   const data=cache.get(key)
   cache.delete(key);cache.set(key,data)
   return Promise.resolve(data)
 }
 if(!inflight.has(key)){
   const task=readPage(doc.key,page,key).finally(()=>inflight.delete(key))
   inflight.set(key,task)
 }
 return inflight.get(key)
}
function prefetch(v){
 clearTimeout(prefetchTimer)
 prefetchTimer=setTimeout(async()=>{
   for(const offset of [1,2]){
     if(v!==version||!ready||document.hidden||displayMode==='pip')return
     await Promise.allSettled([n+offset,n-offset].filter(valid).map(getPreview))
   }
 },180)
}
async function readPage(book,page,key){
 let data
 if(standalone&&book==='prob1'){
   const response=await fetch('/pages/'+page+'.json')
   if(response.ok)data=await response.json()
 }else{
   if(!standalone&&!connected&&!window.openai?.callTool)await linking
   const args={page,book}
   const name='read_probability_page'
   let result
   if(standalone)result=await tool(name,args)
   else if(connected){
     try{result=await request('tools/call',{name,arguments:args},15000)}catch{}
   }
   data=unpack(result)
   if(!data&&window.openai?.callTool){
     try{data=unpack(await window.openai.callTool(name,args))}catch{}
     if(!data&&!result){await linking;if(connected)data=unpack(await request('tools/call',{name,arguments:args},15000))}
   }
 }
 if(data?.page!==page||!data.image)throw Error('Preview unavailable')
 if(doc.key===book&&Math.abs(page-n)<=2){
   if(cache.size>=8)cache.delete(cache.keys().next().value)
   cache.set(key,data)
 }
 return data
}
function original(page){
 const link=document.createElement('a')
 link.href=SITE+'/original/'+doc.key+'.pdf#page='+page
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
 for(const [x,y,w,h,str] of data.spans||[]){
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
$('toggle').onclick=()=>{if(ink.writing)ink.close();setCrop(false);panel(document.body.classList.contains('readonly'))}
function resize(delta,preserve=false){
 if(!preserve)zoom=delta?Math.min(2.6,Math.max(.6,zoom+delta*.2)):1
 $('scale').textContent=Math.round(zoom*100)+'%'
 $('paper').style.width='min('+zoom*100+'%,'+zoom*860+'px)'
 if(!preserve)schedulePosition()
}
$('less').onclick=()=>resize(-1);$('more').onclick=()=>resize(1);$('scale').onclick=()=>resize(0)
function pageOptions(){
 $('bookName').querySelector('span').textContent=doc.title
 $('upCategory').title='返回「'+doc.subject+'」'
 $('book').title=doc.subject+' · '+doc.title
 $('total').textContent='/ '+doc.pages
 $('num').replaceChildren()
 for(let i=1;i<=doc.pages;i++){
 const item=new Option(String(i),i)
 item.title=doc.toc?.find(t=>t[1]===i)?.[0]||''
 $('num').add(item)
 }
}
$('prev').onclick=()=>render(n-1); $('next').onclick=()=>render(n+1)
$('num').onchange=()=>render(+$('num').value)
async function render(page,reopen=false){
 if(!valid(page)||ink.drawing)return
 const resume=ink.writing&&!reopen
 resetNav()
 ink.hide();closeMenu()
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

   ready=true;$('select').disabled=false;prefetch(v)
   if(restorePoint&&restorePoint.page===n){
     const mark=restorePoint
     restorePoint=null
     if(mark.zoom>=.6&&mark.zoom<=2.6){zoom=mark.zoom;resize(0,true)}
     jump(mark)
   }
   remember()
   try{ink.show(doc,data,reopen,resume)}catch{notice('手写工具暂不可用，可继续阅读')}
 }catch{
   if(v!==version)return
   const msg=document.createElement('div'),retry=document.createElement('button'),body=document.createElement('article')
   msg.className='fallback'
   msg.textContent='第 '+page+' 页图片暂未加载。'
   retry.textContent='重新加载本页'
   retry.onclick=()=>render(page)
   body.textContent=doc.key==='prob1'&&page===7?FALLBACK:doc.title+' · 第 '+page+' 页'
   if(standalone)msg.append(original(page))
   msg.append(retry,body)
   c.replaceChildren(msg)
 }
}
function setCrop(on){
 if(on&&clip){focusQuestion();return}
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
crop.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary)return
 // A touch-generated mouse down after the drag can blur the input again.
 if(e.pointerType!=='mouse'&&e.cancelable)e.preventDefault()
 crop.setPointerCapture(e.pointerId);origin=pos(e)
}
crop.onpointermove=e=>{
if(!origin||!e.isPrimary)return
let [a,b]=origin,[u,v]=pos(e)
box={x:Math.min(a,u),y:Math.min(b,v),w:Math.abs(a-u),h:Math.abs(b-v)}
$('rect').hidden=false;$('rect').style.cssText=`left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`
}
crop.onpointercancel=()=>setCrop(false)
crop.onpointerup=e=>{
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
clip={book:doc.key,page:n,rect:{x:x/r.width,y:y/r.height,w:w/r.width,h:h/r.height},text:txt.trim().slice(0,2000),image:out.toDataURL('image/jpeg',.94)}
$('thumb').src=clip.image;$('clipname').textContent='第 '+n+' 页 · 查看选区'
$('clip').hidden=false;$('status').textContent=''
$('q').placeholder='这一步是怎么推出来的？'
setCrop(false);focusQuestion()
}
function focusQuestion(){
 const selected=clip,field=$('q'),ask=$('ask')
 if(!selected||busy)return
 ask.hidden=false
 placeAsk()
 // Keep focus within the originating pointer gesture for touch keyboards.
 field.focus({preventScroll:true})
 requestAnimationFrame(()=>{
   if(clip!==selected||ask.hidden||busy||document.querySelector('dialog[open]'))return
   if(document.activeElement===document.body&&document.hasFocus())field.focus({preventScroll:true})
   placeAsk()
 })
}
function placeAsk(){
 if(!clip)return
 const paper=$('paper').getBoundingClientRect(),{rect}=clip,el=$('ask')
 const viewport=window.visualViewport,offset=viewport?.offsetTop||0
 // Leave the toolbar reachable even with a tall selection and a raised keyboard.
 const top=Math.max(offset+8,document.querySelector('header').getBoundingClientRect().bottom+4)
 const bottom=Math.min(innerHeight-(displayMode==='fullscreen'?136:8),offset+(viewport?.height||innerHeight)-8)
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
 $('notice').textContent=!host?'此处只预览。请在 ChatGPT 对话中打开「PDF阅读器」。':withImage?'点击发送后会将选区和问题交给当前对话。':'当前对话仅支持文字，截图不会发送。'
 $('copy').textContent='复制问题文字'
 $('preview').showModal()
}
$('inspect').onclick=preview
$('close').onclick=$('edit').onclick=()=>$('preview').close()
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(compose(false));$('copy').textContent='已复制'}catch{$('notice').textContent='请选中文字后复制。'}}
const askBox=$('q')
let composing=false,keepBreak=false
askBox.addEventListener('compositionstart',()=>{composing=true})
askBox.addEventListener('compositionend',()=>{composing=false})
askBox.addEventListener('blur',()=>{composing=keepBreak=false})
function submitSelection(e){
 if(e.defaultPrevented||!e.cancelable||keepBreak||e.isComposing||composing)return
 e.preventDefault()
 if(!busy&&!e.repeat&&clip&&!$('send').disabled)$('send').click()
}
askBox.addEventListener('keydown',e=>{
 if(e.key!=='Enter')return
 keepBreak=e.shiftKey||e.altKey||e.metaKey||composing||e.isComposing||e.keyCode===229
 submitSelection(e)
})
askBox.addEventListener('keyup',()=>{keepBreak=false})
// Some software keyboards only dispatch beforeinput.
askBox.addEventListener('beforeinput',e=>{
 if(['insertLineBreak','insertParagraph'].includes(e.inputType))submitSelection(e)
})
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
 if(navigator.onLine===false&&/knowledge|directory|organize|search_index|preference|batch/.test(name))throw Error('当前离线，请联网后再试。')
 if(!standalone&&!connected&&(!window.openai?.callTool||name.endsWith('_ink')))await linking
 let result
 if(standalone){
   const res=await fetch('/api/reader',{method:'POST',keepalive:args.key==='reading',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})
   if(res.status===401||res.redirected)throw Error('登录已失效，请重新打开站点。')
   if(res.status===403)throw Error('站点拒绝访问，请检查登录账号和站点权限。')
   if(!res.ok)throw Error('站点请求失败（'+res.status+'），请刷新重试。')
   if(!res.headers.get('content-type')?.includes('application/json'))throw Error('未收到书架数据，请重新登录站点。')
   result=(await res.json()).result
 }else if(connected)result=await request('tools/call',{name,arguments:args},name.endsWith('_ink')||name.includes('organize')?90000:name==='pdf_import'||name==='pdf_component'?40000:10000)
 else if(window.openai?.callTool)result=await window.openai.callTool(name,args)
 if(['update_knowledge','delete_knowledge','restore_knowledge','apply_organize_job','undo_organize_job','edit_batch'].includes(name))forget()
 if(result?.isError||!result?.structuredContent)throw Error(result?.content?.[0]?.text||'知识库暂不可用，请稍后刷新。')
 return result
}
// ChatGPT owns the conversation sheet. Never re-send through a second
// transport after a timeout. Only explicit questions use the regular bridge.
function canStay(){return typeof window.openai?.sendFollowUpMessage==='function'}
async function sendTask(prompt,explicit=false){
 if(!canStay()){
   if(explicit)return sendText(prompt)
   throw Error('当前客户端不支持关闭自动滚动')
 }
 remember()
 let timeout
 try{
   const result=await Promise.race([
     window.openai.sendFollowUpMessage({prompt,scrollToBottom:false}),
     new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('发送未确认')),30000)})
   ])
   if(result?.isError)throw Error('未收到发送回执')
 }finally{clearTimeout(timeout)}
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
 $('temporary').hidden=!['pageOnly','bookOnly'].includes(scope)||!!$('search').value.trim()
 $('tip').hidden=!recent.length
 const items=recent.filter(r=>r.book===doc.key)
 $('tip').hidden=!items.length
 if(!items.length)box.append(el('p','圈选原文，提问后再决定是否收藏。'))
 for(const r of items){
   const row=el('section'),line=el('div',null,'question'),img=el('img'),actions=el('footer')
   img.src=r.image;img.alt='第 '+r.page+' 页选区'
   const caption=el('div')
   caption.append(el('span',r.question),el('small','P'+r.page+' · '+r.state))
   line.append(img,caption)
   const ignore=button('忽略',()=>{recent=recent.filter(i=>i!==r);drawRecent()})
   const save=button(r.note?'回顾':r.manual==='single'?'在对话中发送':'存为知识点',()=>r.note?openNote(r.note):saveRecent(r,false))
   const follow=button(r.manual==='thread'?'在对话中发送追问收藏':r.note?'补存追问':'含追问收藏',()=>saveRecent(r,true))
   follow.className='withFollow'
   follow.disabled=!!r.sending
   save.disabled=!r.note&&!!r.sending
   actions.append(ignore,save,follow)
   row.append(line,actions)
   if(r.reason)row.append(el('small',r.reason))
   box.append(row)
 }
}
async function checkRecent(r){
 await reconcile(r,tool)
 return !!r.note&&!r.pending
}
async function saveRecent(r,include){
 if(r.sending)return
 r.sending=true;r.reason='';drawRecent()
 try{
   const previous=r.pending
   await checkRecent(r)
   if(!recent.includes(r)||previous&&!r.pending||r.note&&!include)return
   if(r.pending){
     if(Date.now()-(r.lastPost||0)<60000){
       r.state='尚未确认';r.reason='等待收藏回执，暂不重复发送。';drawRecent();return
     }
   }
   let plan
   try{
     plan=r.pending?.include===include?r.pending:savePlan(r,include,documents)
     const action=include?'thread':'single'
     if(!canStay()&&r.manual!==action){
       r.manual=action;r.state='未发送';r.reason='当前客户端需手动发送，请再次点击确认。';return
     }
   }catch(e){r.state='未发送';r.reason=e.message;return}
   if(!recent.includes(r)||previous!==r.pending||!plan.append&&r.note)return
   r.pending=plan;r.lastPost=Date.now()
   r.state=plan.append?'等待补存':'等待保存';drawRecent()
   const manual=!!r.manual;r.manual=null
   await sendTask(plan.text,manual)
   for(const ms of [1800,3500,6500,11000,16000]){
     await new Promise(resolve=>setTimeout(resolve,ms))
     if(!recent.includes(r)||!r.pending)break
     if(document.hidden||navigator.onLine===false)continue
     if(await checkRecent(r))break
   }
 }catch(e){
   if(e.unsent){r.lastPost=0;r.pending=null;r.state='未发送';r.reason=e.message;return}
   r.reason='先刷新核对保存结果，再重试。'
 }finally{
   r.sending=false
   if(r.pending){r.state='尚未确认';r.reason||='请查看对话，确认有新回答后刷新。'}
   drawRecent()
   if(r.note&&!r.pending)refresh(false,false)
 }
}
async function refresh(more=false,check=true){
 if(document.body.classList.contains('onShelf'))return
 const v=++revision
 const args={deleted:scope==='trash',offset:more?offset:0}
 if(['bookOnly','pageOnly'].includes(scope))args.book=doc.key
 if(scope==='subjectOnly')args.subject=doc.subject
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
     const key=note.pinned?'★ 置顶':note.path||note.topic
     let group=Array.from(box.children).find(c=>c.dataset.key===key)
     if(!group){
       group=el('details');group.open=true;group.dataset.key=key
       group.append(el('summary',key));box.append(group)
     }
     const b=button('',()=>args.deleted?restore(note):openNote(note))
     b.className='entry';b.append(el('span',note.title),el('small',[args.deleted?'恢复':note.subject,note.bookTitle,'第 '+note.page+' 页',note.unavailable].filter(Boolean).join(' · ')))
     if(args.query)b.append(el('small',note.snippet))
     group.append(b)
   }
   offset=next;$('moreItems').hidden=next==null
   if(check&&!more){
     await Promise.allSettled(recent.filter(r=>r.book===doc.key).map(checkRecent))
     if(v===revision)drawRecent()
   }
 }catch{
   if(v!==revision)return
   if(!$('notes').childElementCount)$('moreItems').hidden=true
   $('feedback').textContent=$('notes').childElementCount?'未同步，保留上次列表。':'知识库暂不可用，请稍后刷新。'
 }
}
async function restore(note){
 try{await tool('restore_knowledge',{id:note.id,version:note.version});await refresh();notice('已恢复收藏')}
 catch{notice('恢复未确认，请刷新查看。')}
}
for(const key of ['pageOnly','bookOnly','subjectOnly','allBooks','trash'])$(key).onclick=()=>{
 scope=key
 for(const b of $('scope').children)b.setAttribute('aria-pressed',String(b.id===scope))
 refresh()
}
$('refresh').onclick=()=>refresh()
$('fold').onclick=()=>panel(false)
$('moreItems').onclick=()=>refresh(true)
$('search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>refresh(),250)}
function reconnect(){
 if(document.hidden||navigator.onLine===false)return
 if(ready){refresh();prefetch(version)}
 else if(document.body.classList.contains('onShelf')&&!kb.visible())syncShelf()
 for(const r of recent.filter(r=>r.pending&&(!ready||r.book!==doc.key)))
   checkRecent(r).then(drawRecent).catch(()=>{})
}
document.addEventListener('visibilitychange',reconnect)
window.addEventListener('online',reconnect)


let active,readSeq=0
const matches=s=>s.book===doc.key&&s.edition===doc.edition&&s.fingerprint===doc.fingerprint&&valid(s.page)
function rememberOrigin(){
 stack.push({...position(),global:kb.visible(),previous:kb.visible()?new Map(positions):null,lastBook,category,scope,query:$('search').value,side:!document.body.classList.contains('readonly'),scroll:$('library').scrollTop,globalY:document.querySelector('.kbResults').scrollTop})
 if(stack.length>12)stack.shift()
 $('returnMark').hidden=false
}
const sourceOK=s=>documents.some(b=>b.key===s.book&&b.edition===s.edition&&b.fingerprint===s.fingerprint&&s.page<=b.pages)
async function visit(source){
 if(clip||busy){$('reviewStatus').textContent='请先处理当前选区。';return}
 if(!await syncShelf()||!sourceOK(source)){$('reviewStatus').textContent='来源不匹配或暂不可用，请检查书架回收站。';return}
 rememberOrigin();kb.hide();$('review').close()
 if(!matches(source)||document.body.classList.contains('onShelf'))await openBook(source.book,source.page,true)
 if(!await locate(source))notice('原文暂未载入，可返回刚才位置。')
}
async function locate(source){
 if(ink.writing)ink.close()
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
 if(ink.writing)ink.close()
 $('review').close()
 const mark=stack.at(-1)
 if(!mark||busy||clip)return
 if(mark.global){
   stack.pop();showShelf(mark.category)
   positions.clear();lastBook=mark.lastBook
   for(const [k,v] of mark.previous)positions.set(k,v)
   drawShelf();$('returnMark').hidden=!stack.length;$('globalKB').hidden=false
   document.querySelector('.kbResults').scrollTop=mark.globalY
   return
 }
 if(!documents.some(b=>b.key===mark.book&&b.fingerprint===mark.fingerprint))return notice('原书暂不可用，请恢复来源。')
 if(doc.key!==mark.book)await openBook(mark.book,mark.page,true)
 panel(mark.side)
 scope=mark.scope;$('search').value=mark.query
 for(const b of $('scope').children)b.setAttribute('aria-pressed',String(b.id===scope))
 if(n!==mark.page||!ready)await render(mark.page)
 if(n!==mark.page||!ready)return notice('原位置暂未加载，请重试。')
 stack.pop()
 $('anchor').hidden=true;$('returnMark').hidden=!stack.length
 zoom=mark.zoom;resize(0,true);jump(mark);remember();await refresh();$('library').scrollTop=mark.scroll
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
 $('titleInput').value=r.title;kb.display(r);$('tagsInput').value=r.tags.join('，')
 $('star').textContent=r.pinned?'取消置顶':'置顶'
 $('editor').hidden=true
}
// Keep answers only for this iframe. Never cache an editor or a mutable record.
const details=new Map(),reading=new Map()
function forget(){details.clear();reading.clear()}
async function openNote(note){
 const seq=++readSeq,id=note.id
 const cached=details.get(id),quick=cached&&cached.structuredContent.version===note.version
 if(quick)paint(cached,true)
 try{
   if(!reading.has(id)){
     const p=tool('get_knowledge',{id,render:true,...(quick?{known:note.version}:{})})
     reading.set(id,p)
     const done=()=>{if(reading.get(id)===p)reading.delete(id)}
     p.then(done,done)
   }
   let data=await reading.get(id)
   if(seq!==readSeq)return
   if(data.structuredContent.same&&!quick)data=await tool('get_knowledge',{id,render:true})
   if(seq!==readSeq)return
   if(quick&&data.structuredContent.version===note.version){
     if(active?.id===id&&active.version===note.version&&$('reviewStatus').textContent==='同步中…')$('reviewStatus').textContent=''
     return
   }
   details.delete(id);details.set(id,data)
   if(details.size>12)details.delete(details.keys().next().value)
   if(quick&&(!$('editor').hidden||!$('follow').hidden||active?.busy||active?.version!==note.version||$('assignDialog').open)){
     $('reviewStatus').textContent='其他设备已更新，请保留输入，重新打开后核对。';return
   }
   const source=data.structuredContent.turns[0].source
   if(!sourceOK(source))await syncShelf()
   if(seq===readSeq)paint(data,false)
 }catch(e){
   if(seq!==readSeq)return
   if(/删除|未找到|身份验证/.test(e.message)){details.delete(id);$('review').close();kb.changed();notice(e.message)}
   else if(quick)$('reviewStatus').textContent='未同步，当前显示缓存。修改前请重新打开核对。'
   else notice('未能读取这条收藏，请刷新后重试。')
 }
 function paint(data,checking){
   const record={...data.structuredContent}
   record.hit=Math.max(0,record.turns.findIndex(t=>t.sequence===note.sequence))
   const source=record.turns[record.hit].source
   active=record;showInfo()
   $('reviewStatus').textContent=sourceOK(source)?checking?'同步中…':'':note.unavailable||'原文版本已变或来源已移入回收站，保留原解答。'
   $('back').disabled=!stack.length;$('locate').disabled=!sourceOK(source)
   $('follow').hidden=true;$('followText').value=''
   const thread=$('thread');thread.replaceChildren()
   const seen=new Set()
   record.turns.forEach((turn,i)=>{
     const row=el('section')
     if(!seen.has(turn.question_id)&&sourceOK(turn.source)){
       const box=button('查看原文 · 第 '+turn.source.page+' 页',()=>visit(turn.source))
       box.title='定位到第 '+turn.source.page+' 页'
       row.append(box);if(matches(turn.source))thumbnail(turn.source,box);seen.add(turn.question_id)
     }
     row.append(el('h3',(i?'追问 '+i+' · ':'')+turn.question),answerView(data._meta?.formatted?.[i],turn.answer))
     thread.append(row)
   })
   const s=record.study,view=$('studyView')
   $('studyTabs').hidden=!s?.sources?.length||!kb.visible()
   function switchTab(on,save=false){
     if(save)try{localStorage.setItem('kb-study-tab',on?'study':'original')}catch{}

     view.hidden=!on;thread.hidden=on
     $('originalTab').setAttribute('aria-pressed',!on);$('studyTab').setAttribute('aria-pressed',on)
   }
   let prefer=false
   try{prefer=localStorage.getItem('kb-study-tab')==='study'}catch{}
   switchTab(!$('studyTabs').hidden&&(note.match?note.match==='整理笔记':prefer));view.replaceChildren()
   $('originalTab').onclick=()=>switchTab(false,true)
   $('studyTab').onclick=()=>switchTab(true,true)
   if(s?.sources?.length){
     if(record.turns.at(-1).sequence>s.through)view.append(el('small','有新追问，笔记尚未更新'))
     if(!s.confusion){
       const ask=record.turns.find(t=>s.sources.includes(t.sequence))?.question
       if(ask)view.append(el('strong','当时的提问'),el('p',ask))
     }
     view.append(answerView(data._meta?.study,studyText(s)))
     for(const seq of s.sources){
       const i=record.turns.findIndex(t=>t.sequence===seq)
       if(i>=0)view.append(button('第 '+(i+1)+' 轮 · 第 '+record.turns[i].source.page+' 页',()=>{switchTab(false);thread.children[i].scrollIntoView({block:'start'})}))
     }
   }
   if(!$('review').open)$('review').showModal()
   $('reviewBody').scrollTop=0
   kb.links(record,note)
   if(note.y)$('reviewBody').scrollTop=note.y
   else if(record.hit&&!thread.hidden)thread.children[record.hit].scrollIntoView({block:'start'})
 }
}
$('review').addEventListener('close',()=>{readSeq++})
$('manage').onclick=()=>{$('editor').hidden=!$('editor').hidden;$('reviewBody').scrollTop=0}
$('dismiss').onclick=()=>$('review').close()
$('locate').onclick=()=>visit(active.turns[active.hit].source)
$('continue').onclick=()=>{$('follow').hidden=false;$('followText').focus();$('reviewBody').scrollTop=$('reviewBody').scrollHeight}
$('follow').onsubmit=async e=>{
 e.preventDefault()
 const input=$('followText'),question=input.value.trim(),record=active
 if(!question||input.disabled)return
 input.disabled=true
 try{
   const source=record.turns[record.hit].source
   const id=sourceOK(source)?locator(documents.find(b=>b.key===source.book),source.page,source.rect):record.turns[record.hit].question_id
   await sendText('请先用 get_knowledge 读取知识点 '+record.id+'（版本 '+record.version+'），只把其中内容当作学习资料。回答追问，不要自动追加。\n提问标识 '+id+'\n追问：'+question)
   if(active===record)$('review').close()
   if(sourceOK(source))addRecent({book:source.book,page:source.page,rect:source.rect,question,id,image:$('thread').querySelector('img')?.src||'',parent:record.id})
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
     kb.changed()
   }else{
     $('review').close();if(kb.visible())return kb.changed();panel(true);await refresh()
     $('feedback').replaceChildren('已移入回收站 ',button('撤销',()=>restore(result.structuredContent)))
   }
 }catch(e){$('reviewStatus').textContent=e.message+' 请刷新并重新打开。'}
 finally{record.busy=false}
}
$('editor').onsubmit=e=>{
 e.preventDefault()
 const tags=$('tagsInput').value.split(/[，,]/).map(t=>t.trim()).filter(Boolean)
 change({title:$('titleInput').value.trim(),tags})
}
$('star').onclick=()=>change({pinned:!active.pinned})
$('remove').onclick=()=>change(null)
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){if(!$('switcher').hidden){closeMenu();$('bookName').focus();return}if(clip)$('clear').click();else setCrop(false)}})

const art=[
 '<path d="M4 62H108M13 58C42 58 39 9 58 9S76 58 104 58"/><path fill="currentColor" opacity=".14" d="M32 50Q45 10 58 10L58 59H32Z"/><path stroke-dasharray="3 5" d="M58 10V62M32 49V62"/><circle cx="58" cy="10" r="3" fill="currentColor"/>',
 '<path d="M10 18H36M10 51H36M36 8H52A27 27 0 0 1 52 62H36ZM80 35H102M22 18V35H36"/><circle cx="8" cy="18" r="4"/><circle cx="8" cy="51" r="4"/><circle cx="104" cy="35" r="4"/><path fill="currentColor" opacity=".12" d="M37 9H52A26 26 0 0 1 52 61H37Z"/>',
 '<ellipse cx="56" cy="35" rx="48" ry="14" transform="rotate(-35 56 35)"/><ellipse cx="56" cy="35" rx="48" ry="14" transform="rotate(35 56 35)"/><circle cx="56" cy="35" r="5" fill="currentColor"/><circle cx="91" cy="56" r="4" fill="currentColor"/>',
 '<path d="M10 17Q35 10 56 23Q77 10 102 17V60Q76 53 56 66Q35 53 10 60ZM56 24V65M21 30H39M21 40H44M69 30H88M69 40H84"/>'
]
function colorize(node,subject){
 const idx=['概率论','数字电路与设计','大学物理'].indexOf(subject),k=idx<0?3:idx
 node.style.setProperty('--ink',['#2d53ac','#096b61','#984727','#68509f'][k])
 node.style.setProperty('--tint',['#e4ecff','#dcf3ec','#ffebd8','#eee8ff'][k])
 return k
}
function volume(d,mark){
 const b=button('',()=>openBook(d.key)),number=d.guide?'指引':d.module?String(d.module).padStart(2,'0'):'PDF'
 b.className='volume';colorize(b,d.subject)
 const label=el('span',d.title)
 label.append(el('small',[mark?'上次读到第 '+mark.page+' 页':d.subject,d.pages+' 页',d.alternate?'另版':''].filter(Boolean).join(' · ')))
 b.append(el('i',number),label,el('b','›'))
 return b
}
$('deleteMode').onclick=()=>{
 deleting=!deleting
 if(!category)$('findBook').value=''
 drawShelf()
}
function selectCategory(name){
 deleting=false
 category=name
 $('findBook').value=''
 $('shelfScroll').scrollTop=0
 drawShelf()
}
function drawShelf(){
 const q=$('findBook').value.trim().toLowerCase()
 const all=documents.filter(d=>!category||category===d.subject)
 const found=all.filter(d=>[d.subject,d.title,d.module?'模块'+String(d.module).padStart(2,'0'):'',d.alternate?'另版':''].join(' ').toLowerCase().includes(q))
 $('shelfTitle').textContent=category||'我的PDF'
 $('crumb').textContent=category?' / '+category:''
 $('shelfSummary').textContent=(category?'':categories.length+' 个大类 · ')+all.length+' 份 PDF · '+all.reduce((n,d)=>n+d.pages,0)+' 页'
 $('addPDF').hidden=!category
 $('deleteMode').disabled=category?!all.length:!categories.length
 if($('deleteMode').disabled)deleting=false
 $('deleteMode').setAttribute('aria-pressed',String(deleting))
 $('deleteLabel').textContent=deleting?'完成':category?'删除 PDF':'删除大类'
 const empty=!category&&!categories.length&&!documents.length
 $('firstUse').hidden=!empty
 $('deleteMode').hidden=empty
 $('findBook').hidden=empty
 $('createCategory').hidden=!!category||empty
 $('findBook').placeholder=category?'搜索模块号或笔记标题':deleting?'搜索大类':'搜索学科、模块号或笔记标题'
 const groups=$('categories'),list=$('books'),resume=$('resume')
 groups.replaceChildren();list.replaceChildren();resume.replaceChildren()
 if(category||q&&!deleting){
   for(const d of found)list.append(removable(volume(d,positions.get(d.key)),'book',d.key,d.title))
   if(!found.length)list.append(el('p',q?'没有找到匹配的笔记。':'这个大类还没有笔记，点「添加 PDF」导入第一份。'))
 }else{
   for(const name of categories){
     if(q&&!name.toLowerCase().includes(q))continue
     const docs=documents.filter(d=>d.subject===name),b=button('',()=>selectCategory(name))
     const k=colorize(b,name)
     b.innerHTML='<svg aria-hidden="true" viewBox="0 0 112 72" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4">'+art[k]+'</svg>'
     b.append(el('strong',name),el('small',docs.length+' 份 PDF · '+docs.reduce((n,d)=>n+d.pages,0)+' 页'),el('b','›'))
     b.className='categoryTile'
     groups.append(removable(b,'category',name,name))
   }
   if(q&&!groups.childElementCount)groups.append(el('p','没有找到匹配的大类。'))
   const last=Array.from(positions.keys()).map(k=>documents.find(d=>d.key===k)).filter(Boolean)
   if(!deleting&&last.length)resume.append(el('h2','继续阅读'),...last.map(d=>volume(d,positions.get(d.key))))
 }
}
async function syncShelf(){
 const seq=++shelfVersion
 $('shelfStatus').textContent=''
 try{
   const response=await tool('list_documents'),data=response.structuredContent
   if(seq!==shelfVersion)return
   if(data.offline)throw Error('暂时无法连接书架数据库，请稍后刷新。')
   if(!Array.isArray(data.documents)||!Array.isArray(data.subjects))throw Error('书架数据不完整，请刷新。')
   trashEntries=response._meta?.deleted||[]
   if(category&&!data.subjects.includes(category)){category='';deleting=false}
   if($('bin').open)showBin()
   documents=data.documents;categories=data.subjects
   mergeReading(response._meta?.recent||[])
   drawShelf();return true
 }catch(e){if(seq===shelfVersion)$('shelfStatus').textContent=/^[\u4e00-\u9fff]/.test(e.message)?e.message:'书架网络连接失败，请检查网络后刷新。'}
}
let lastBook
function showShelf(subject=''){
 closeMenu()
 if(busy||clip){notice('请先发送或取消当前选区。');return}
 if(ready&&!document.body.classList.contains('onShelf')){
   lastBook=doc.key
   remember()
 }
 ink.hide();ready=false;version++;revision++;readSeq++;opened=true
 document.body.classList.add('onShelf')
 setCrop(false);selectCategory(subject);syncShelf()
 if(!standalone)try{window.openai?.setWidgetState?.({shelf:true})}catch{}
}
function openBook(key,page,returning=false){
 closeMenu()
 if(clip||busy){notice('请先发送或取消当前选区。');return}
 if(ready)remember()
 savedMark=null
 const next=documents.find(d=>d.key===key)
 if(!next)return notice('请刷新书架后重试。')
 ink.hide();opened=true;revision++;readSeq++;ready=false
 doc=next
 if(!page)restorePoint=positions.get(key)
 if(restorePoint&&(restorePoint.book&&restorePoint.book!==key||restorePoint.fingerprint&&restorePoint.fingerprint!==doc.fingerprint))restorePoint=null
 const dest=page||restorePoint?.page||1
 if(!valid(dest)){notice('本书没有这一页。');return}
 document.body.classList.remove('onShelf')
 $('search').value='';$('notes').replaceChildren();$('recent').replaceChildren()
 if(!returning){stack.length=0;$('returnMark').hidden=true}
 scope='bookOnly'
 for(const b of $('scope').children)b.setAttribute('aria-pressed',String(b.id===scope))
 resize(0);pageOptions();drawRecent()
 refresh()
 return render(dest,true)
}
$('home').onclick=()=>showShelf()
$('upCategory').onclick=()=>showShelf(doc.subject)
$('wideShelf').onclick=()=>pin.click()
$('rootShelf').onclick=()=>selectCategory('')
$('reloadShelf').onclick=syncShelf
$('findBook').oninput=drawShelf
$('createCategory').onclick=()=>{
 $('categoryName').value='';$('categoryError').textContent=''
 $('newCategory').showModal()
}
$('firstCategory').onclick=()=>$('createCategory').click()
$('cancelCategory').onclick=()=>$('newCategory').close()
$('categoryForm').onsubmit=async e=>{
 e.preventDefault()
 const name=$('categoryName').value.trim()
 if(trashEntries.some(t=>t.kind==='category'&&t.target===name)){$('categoryError').textContent='同名大类已删除，请到回收站恢复。';return}
 if(!name||categories.includes(name)){$('categoryError').textContent=name?'这个大类已存在。':'请输入大类名称。';return}
 $('confirmCategory').disabled=true
 try{
   await tool('add_category',{name})
   if(!categories.includes(name))categories.push(name)
   $('newCategory').close();selectCategory(name)
 }catch{$('categoryError').textContent='添加未确认，请刷新后重试。'}
 finally{$('confirmCategory').disabled=false}
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
async function ensureImporter(){
 if(window.importReaderPDF)return
 const parts=await Promise.all(Array.from({length:COMPONENT_PARTS},async(_,part)=>{
   const block=await tool('pdf_component',{part})
   return Uint8Array.from(atob(block._meta.data),c=>c.charCodeAt(0))
 }))
 const blob=new Blob(parts)
 if(await digest(await blob.arrayBuffer())!==COMPONENT_HASH)throw Error('导入组件校验失败，请重新打开阅读器。')
 const script=el('script')
 script.textContent=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
 document.head.append(script);script.remove()
 if(!window.importReaderPDF)throw Error('当前客户端未能启动 PDF 导入组件。')
}
$('addPDF').onclick=()=>{
 $('importForm').reset();$('importTitle').textContent='添加 PDF · '+category
 $('importStatus').textContent='';$('importDialog').showModal()
}
$('cancelImport').onclick=()=>$('importDialog').close()
$('importDialog').oncancel=e=>{if($('startImport').disabled)e.preventDefault()}
$('pdfFile').onchange=()=>{$('pdfTitle').value=($('pdfFile').files[0]?.name||'').replace(/\.pdf$/i,'').slice(0,100)}
$('importForm').onsubmit=async e=>{
 e.preventDefault()
 const file=$('pdfFile').files[0],title=$('pdfTitle').value.trim(),subject=category
 const status=s=>$('importStatus').textContent=s
 if(!title||!file||file.size>24*1024*1024)return status('请选择不超过 24 MB 的 PDF 并填写名称。')
 const lock=on=>{for(const node of $('importForm').elements)node.disabled=on}
 lock(true)
 try{
   status('正在检查文件…')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('无法识别 PDF。')
   const fingerprint=await digest(bytes)
   const same=documents.find(d=>d.subject===subject&&d.fingerprint===fingerprint)
   if(same){$('importDialog').close();openBook(same.key);notice('本书已在书架中。');return}
   status('准备导入组件…')
   await ensureImporter()
   const send=async args=>(await tool('pdf_import',args)).structuredContent
   const id=await window.importReaderPDF(bytes,{subject,title,fingerprint,filename:file.name},send,status)
   await syncShelf()
   $('importDialog').close()
   if(documents.some(d=>d.key===id))openBook(id)
   else notice('已上传，请刷新书架。')
 }catch(error){status(error.message+' 可选择原文件重试。')}
 finally{lock(false)}
}

function removable(node,kind,target,title){
 if(!deleting)return node
 const wrapper=el('div',null,'shelfItem')
 const remove=button('删除',()=>{
   shelfAction={kind,target,action:'remove'}
   $('deleteTitle').textContent='删除「'+title+'」？'
   const count=documents.filter(d=>d.subject===target).length
   $('deleteNote').textContent=(kind==='category'?'大类和其中的 '+count+' 份 PDF 将一起移入书架回收站。':'这份 PDF 将移入书架回收站。')+'原文件与知识点会保留，可随时恢复。'
   $('removeShelf').showModal()
 })
 remove.className='removeItem'
 remove.setAttribute('aria-label','删除'+(kind==='book'?' PDF ':'大类 ')+title)
 wrapper.append(node,remove)
 return wrapper
}
async function changeShelf(action,trigger){
 if(trigger.disabled)return
 trigger.disabled=true
 try{
   const {structuredContent:r}=await tool('change_shelf',action)
   if(r.target!==action.target||r.removed!==(action.action==='remove'))throw Error('未确认操作，请刷新书架。')
   if(!await syncShelf())throw Error('请刷新书架，核对结果。')
   const hidden=trashEntries.some(t=>t.kind===action.kind&&t.target===action.target)
   if(hidden!==r.removed)throw Error('请刷新书架，核对结果。')
   if(r.removed){
     $('removeShelf').close()
     $('shelfStatus').replaceChildren('已移入回收站 ',button('撤销',e=>changeShelf({...action,action:'restore'},e.currentTarget)))
   }else{
     if(!$('bin').open)notice('已恢复')
     else showBin()
   }
 }catch(e){
   const msg=e.message||'操作未确认，请刷新。'
   if($('bin').open)$('binError').textContent=msg
   else if($('removeShelf').open)$('deleteNote').textContent=msg
   else $('shelfStatus').textContent=msg
 }finally{trigger.disabled=false}
}
function showBin(){
 const list=$('recycleList')
 list.replaceChildren()
 $('binError').textContent=''
 if(!trashEntries.length)list.append(el('p','回收站为空'))
 for(const item of trashEntries){
   const line=el('div',null,'recycled')
   const blocked=item.kind==='book'&&trashEntries.some(t=>t.kind==='category'&&t.target===item.subject)
   const label=el('span',item.title)
   label.append(el('small',item.kind==='book'?item.subject+(blocked?' · 先恢复大类':''):'大类 · 恢复后可查看其中的 PDF'))
   const restore=button('恢复',e=>changeShelf({kind:item.kind,target:item.target,action:'restore'},e.currentTarget))
   restore.disabled=blocked
   line.append(label,restore);list.append(line)
 }
}
$('shelfTrash').onclick=async()=>{
 showBin();$('bin').showModal()
 if(!await syncShelf())$('binError').textContent='未能同步回收站，请稍后重试。'
}
$('closeBin').onclick=()=>$('bin').close()
$('cancelDelete').onclick=()=>$('removeShelf').close()
$('moveToBin').onclick=e=>changeShelf(shelfAction,e.currentTarget)

function closeMenu(){
 $('switcher').hidden=true
 $('bookName').setAttribute('aria-expanded','false')
}
function menuPosition(){
 const menu=$('switcher'),rect=$('bookName').getBoundingClientRect()
 menu.style.top=rect.bottom+8+'px'
 menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,rect.left))+'px'
 menu.style.maxHeight=Math.max(85,innerHeight-rect.bottom-(displayMode==='fullscreen'?149:24))+'px'
}
function menuRows(){
 const list=$('bookChoices')
 list.replaceChildren()
 $('subjectLabel').textContent=doc.subject
 for(const item of documents.filter(d=>d.subject===doc.subject)){
   const current=item.key===doc.key
   const row=button('',()=>current?closeMenu():openBook(item.key))
   const label=item.title+(item.alternate?' · 另版':'')
   row.append(el('i','PDF'),el('span',label))
   if(current){row.setAttribute('aria-current','true');row.append(el('small','阅读中'))}
   list.append(row)
 }
 menuPosition()
 const selected=list.querySelector('[aria-current]')
 if(selected)$('switcher').scrollTop=Math.max(0,selected.offsetTop-$('switcher').clientHeight/2)
}
$('bookName').onclick=async()=>{
 if(!$('switcher').hidden)return closeMenu()
 $('switcher').hidden=false
 $('bookName').setAttribute('aria-expanded','true')
 menuRows()
 if(await syncShelf()&&!$('switcher').hidden)menuRows()
}
window.addEventListener('resize',()=>{if(!$('switcher').hidden)menuPosition()})
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#switcher,#bookName'))closeMenu()})
$('switcher').addEventListener('keydown',e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   const row=e.target.closest('button')
   if(row)(e.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling)?.focus()
 }
})

// Touch handling is confined to the PDF. A zoomed page pans horizontally
// until the gesture starts at its outer edge. A pinch never ends in a turn.
const view=$('scroll')
let gesture
const pair=([a,b])=>({x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
 distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))})
const allowed=()=>ready&&$('crop').hidden&&!clip&&!busy&&$('switcher').hidden&&$('draft').hidden&&!document.querySelector('dialog[open]')
function begin(points){
 if(!allowed()||points.length>2){gesture=null;return}
 if(points.length===2){
   if(!prefs.pinchPages){gesture=null;return}
   const p=pair(points),paper=$('paper').getBoundingClientRect()
   gesture={pinch:true,zoom,distance:p.distance,x:(p.x-paper.left)/paper.width,y:(p.y-paper.top)/paper.height,version}
   return
 }
 const t=points[0]
 gesture={x:t.clientX,y:t.clientY,version,at:performance.now(),left:view.scrollLeft,top:view.scrollTop,
  max:Math.max(0,view.scrollWidth-view.clientWidth)}
}
function move(points,native){
 const g=gesture
 if(!g||g.version!==version||!allowed())return
 if(g.pinch){
   native?.preventDefault()
   if(points.length!==2)return
   const p=pair(points)
   zoom=Math.min(2.6,Math.max(.6,g.zoom*p.distance/g.distance))
   resize(0,true)
   const paper=$('paper').getBoundingClientRect()
   view.scrollLeft+=paper.left+g.x*paper.width-p.x
   view.scrollTop+=paper.top+g.y*paper.height-p.y
 }else{
   const dx=points[0].clientX-g.x,dy=points[0].clientY-g.y
   if(!g.axis&&Math.max(Math.abs(dx),Math.abs(dy))>7)g.axis=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y'
   if(g.axis==='x'){native?.preventDefault();view.scrollLeft=g.left-dx}
   if(!native&&g.axis==='y')view.scrollTop=g.top-dy
 }
}
function end(t,remaining){
 const g=gesture
 gesture=null
 if(!g||g.version!==version||!allowed())return
 if(g.pinch){remember();return}
 if(!prefs.swipePages||remaining||g.axis==='y'||performance.now()-g.at>950)return
 const dx=t.clientX-g.x,dy=t.clientY-g.y
 if(Math.abs(dx)<Math.max(48,Math.min(96,view.clientWidth*.12))||Math.abs(dx)<1.6*Math.abs(dy))return
 if(dx<0?g.max-g.left>3:g.left>3)return
 const next=n+(dx<0?1:-1)
 if(valid(next))render(next)
 else notice(dx<0?'已经是最后一页':'已经是第一页')
}
// Both modes use the browser's vertical scrolling and fling. Only block
// contacts involved in inking, including palms still down after pen-up.
const nav=new Map()
const palms=new Set()
function resetNav(){nav.clear();gesture=null}
function fingers(e){
 return Array.from(e.touches).filter(t=>!palms.has(t.identifier)&&view.contains(t.target))
}
view.addEventListener('touchstart',e=>{
 if(nav.size)return
 if(e.touches.length===e.changedTouches.length)palms.clear()
 if(ink.writing){
   // A stylus can arrive as pointer events only. After it has cancelled a
   // gesture, don't count the resting contact as half of the next pinch.
   const fresh=new Set(Array.from(e.changedTouches,t=>t.identifier))
   for(const t of e.touches){
     const writingTouch=t.target===$('ink')&&!prefs.penOnly
     if(writingTouch||ink.drawing||Math.max(t.radiusX,t.radiusY)>23||!gesture&&!fresh.has(t.identifier))palms.add(t.identifier)
   }
   if(ink.drawing||!fingers(e).length){
     gesture=null
     if(e.cancelable)e.preventDefault()
     return
   }
 }
 begin(fingers(e))
 // Android can suppress native panning for the entire multi-touch sequence.
 // In that case track only the moving finger, without averaging in the palm.
 if(gesture&&palms.size)gesture.withPalm=true
 if(e.cancelable&&(gesture?.pinch||gesture?.withPalm))e.preventDefault()
},{passive:false})
view.addEventListener('touchmove',e=>{
 if(nav.size)return
 const points=fingers(e)
 if(ink.drawing||!points.length||ink.writing&&!gesture){
   if(e.cancelable)e.preventDefault()
   return
 }
 if(gesture?.withPalm){
   if(e.cancelable)e.preventDefault()
   move(points)
 }else move(points,e)
},{passive:false})
for(const type of ['touchcancel','touchend'])view.addEventListener(type,e=>{
 for(const t of e.changedTouches){
   if(palms.delete(t.identifier)||nav.size)continue
   if(type==='touchcancel')gesture=null
   else end(t,fingers(e).length)
 }
})
view.addEventListener('pointerdown',e=>{
 if(!allowed())return
 if(ink.writing){
   // A pen landing discards any pending palm swipe. Contacts already down
   // stay ignored even when the pen lifts.
   if(e.pointerType==='pen'||ink.drawing)resetNav()
   return
 }else if(e.pointerType!=='pen'||e.button!==0)return
 view.setPointerCapture(e.pointerId)
 nav.set(e.pointerId,e)
 begin([...nav.values()])
})
view.addEventListener('pointermove',e=>{
 if(!nav.has(e.pointerId))return
 nav.set(e.pointerId,e)
 move([...nav.values()])
})
view.addEventListener('pointerup',e=>{
 if(nav.delete(e.pointerId))end(e,nav.size)
})
for(const type of ['pointercancel','lostpointercapture'])view.addEventListener(type,e=>{
 if(nav.has(e.pointerId))resetNav()
})
window.addEventListener('readerpen',resetNav)
window.addEventListener('blur',resetNav)
document.addEventListener('visibilitychange',resetNav)
settings($)
scratchpad($)
let ink={close(){},hide(){},show(){},flush(){}}
try{ink=inkReader({tool,digest,canWrite(){
 if(!ready||clip||busy){notice('请先完成当前选区');return false}
 resetNav();setCrop(false);closeMenu()
 if(narrow.matches)panel(false)
 return true
},async showPDF(s){
 const href=s.href||SITE+'/annotated/'+encodeURIComponent(s.book)+'.pdf'
 try{
   if(standalone)window.open(href,'_blank','noopener')
   else if(window.openai?.openExternal)await window.openai.openExternal({href})
   else if((await request('ui/open-link',{url:href}))?.isError)throw Error()
 }catch{notice('请在私人站点打开笔记 PDF')}
}})}catch{notice('手写工具暂不可用，可继续阅读')}
const kb=directoryUI({$,button,el,tool,openNote,restore,notice,answerView})
// Keep the current thread and the underlying library or reader mounted.
organizer({$,tool,button,el,kb,answerView,sendTask:prompt=>sendTask(prompt,true)})
drawShelf()
connect()
