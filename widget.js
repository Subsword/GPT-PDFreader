import {initialize,notify,request} from './bridge.js'
import {icon} from '../probability-notes/dist/client/art.js'
const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q)
for(const el of all('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
$('next').innerHTML=icon('next')
const doc=BOOK, texts=TEXTS, narrow=matchMedia('(max-width:759px),(orientation:portrait) and (max-width:1024px)')
const standalone=location.origin===SITE||(window===parent&&!window.openai&&!location.hostname.endsWith('oaiusercontent.com'))
const cache=new Map()
let version=0,n=7,ready=false,origin,box,clip,zoom=1,bySum=true,host,withImage=false,busy=false,connected=false,shown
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
 if(!valid(page))return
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
 if(method==='ui/notifications/tool-result')accept(params)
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
   return render(valid(page)?page:7)
 }
 document.body.classList.add('embed')
 $('original').hidden=true
 useTextBridge()
 const globals=g=>{
   if(!host)useTextBridge()
   if(!version&&g?.widgetState?.reader)restorePoint=g.widgetState.reader
   if(g?.displayMode)updateMode(g)
   if(g?.toolOutput)accept({structuredContent:g.toolOutput,_meta:g.toolResponseMetadata})
 }
 window.addEventListener('openai:set_globals',e=>globals(e.detail?.globals))
 const handshake=initialize(receive)
 globals(window.openai)
 setTimeout(()=>{if(!version)render(n)},1800)
 try{
   const info=await handshake
   connected=true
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
 document.body.classList.toggle('readonly',!on)
 $('toggle').setAttribute('aria-expanded',String(on))
 $('toggle').title=on?'收起互动实验':'打开互动实验'
}
narrow.onchange=()=>panel(!narrow.matches)
panel(!narrow.matches)
$('toggle').onclick=()=>{setCrop(false);panel(document.body.classList.contains('readonly'))}
function experiment(){
 const k=+$('sum').value
 $('target').textContent=k
 $('s').textContent='已知点数和为 '+k
 $('s').setAttribute('aria-pressed',String(bySum))
 $('t').setAttribute('aria-pressed',String(!bySum))
 const grid=$('matrix')
 grid.replaceChildren()
 let good=0,total=0
 for(let a=0;a<=6;a++)for(let b=0;b<=6;b++){
   const el=document.createElement(!a||!b?'span':'div')
   if(!a||!b){el.textContent=a||b||'';if(a)el.className='red'}
   else{
     const S=a+b===k,T=a===3||b===3
     if(bySum?S:T){total++;el.className='keep';el.textContent=a+b}
     if(S&&T){good++;el.className='hit'}
     el.title='红骰 '+a+'，白骰 '+b+'，和为 '+(a+b)
   }
   grid.append(el)
 }
 $('den').textContent=total+' 格';$('numr').textContent=good+' 格'
 const gcd=(a,b)=>b?gcd(b,a%b):a,d=gcd(good,total)
 $('formula').textContent=(bySum?'P(T | S)':'P(S | T)')+' = '+good+' / '+total+(good===0?' = 0':d>1?' = '+good/d+' / '+total/d:'')
 $('why').textContent=(bySum?'只看点数和为 '+k+' 的 '+total+' 格，其中有 '+good+' 格至少一枚是 3。':'第 3 行和第 3 列共 6 + 6 − 1 = 11 格，其中有 '+good+' 格点数和为 '+k+'。')
 grid.setAttribute('aria-label',$('why').textContent)
}
$('s').onclick=()=>{bySum=true;experiment()}
$('t').onclick=()=>{bySum=false;experiment()}
$('sum').oninput=experiment
$('reset').onclick=()=>{bySum=true;$('sum').value=7;experiment()}
experiment()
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
$('example').onclick=async()=>{if(narrow.matches)panel(false);if(n!==7)await render(7);$('scroll').scrollTop=$('scroll').scrollHeight}
async function render(page){
 if(!valid(page))return
 n=page;ready=false;setCrop(false)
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
   if(v===1&&n===7&&!narrow.matches)$('scroll').scrollTop=$('scroll').scrollHeight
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
clip={page:n,text:txt.trim().slice(0,2000),image:out.toDataURL('image/jpeg',.94)}
$('thumb').src=clip.image;$('clipname').textContent='第 '+n+' 页 · 查看选区'
$('clip').hidden=false;$('status').textContent=''
$('q').placeholder='这一步是怎么推出来的？'
setCrop(false);panel(true)
}
$('clear').onclick=()=>{clip=null;$('clip').hidden=true;$('thumb').removeAttribute('src');$('q').placeholder='为什么两种条件下的概率不同？';$('status').textContent=''}
function compose(image){
 const page=clip?.page||n, title=doc.toc.find(t=>t[1]===page)?.[0]
 const ref='《'+doc.title+'》第 '+page+' 页 · '+title
 const k=$('sum').value
 let context
 if(clip) context=(image?'见圈选截图，公式以图为准。':'仅附圈选文字，公式可能不完整。')+(clip.text?'\n【笔记摘录】\n'+clip.text:'')
 else context='互动实验：独立掷红、白两枚公平骰子，S 表示点数和为 '+k+'，T 表示至少一枚为 3。当前观察 '+$('formula').textContent+'。'
 const question=$('q').value.trim()||(clip?'请一步步解释圈选内容，指出公式的适用条件。':'为什么 P(T | S) 和 P(S | T) 的分母不同？')
 return (clip?ref:'《'+doc.title+'》第 7 页 · 例 10')+'\n'+context+'\n\n我的问题：'+question+'\n请用中文讲解，尽量用可交互的图示说明。'
}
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
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 if(!host)return preview()
 if(busy)return
 if(clip&&!clip.text&&!withImage){$('status').textContent='当前对话仅支持文字，选区未提取到文字。请重新圈选或输入题目。';return}
 const content=[{type:'text',text:compose(withImage)}]
 if(withImage&&clip)content.push({type:'image',mimeType:'image/jpeg',data:clip.image.split(',')[1]})
 busy=true;$('send').disabled=true;$('status').textContent='正在交给当前对话…'
 const draft=$('q').value
 try{
   remember()
   if(displayMode==='inline')await Promise.race([keepOpen(),new Promise(resolve=>setTimeout(resolve,2000))])
   const result=await host.sendMessage({role:'user',content},{timeout:30000})
   if(result.isError)throw Error('rejected')
   $('status').textContent=displayMode==='inline'?'已交给当前对话，请在对话中查看。':'已交给当前对话，保留第 '+n+' 页。'
   if(narrow.matches&&displayMode!=='inline')panel(false)
   if($('q').value===draft)$('q').value=''
 }catch{$('status').textContent='未确认发送，请先查看当前对话。选区和问题已保留。'}
 finally{busy=false;$('send').disabled=false}
}
window.addEventListener('keydown',e=>{if(e.key==='Escape')setCrop(false)})
connect()
