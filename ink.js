import {trace,alpha} from './ink-geometry.js'
import {syncInk,store} from './ink-sync.js'
import {penSurface,touchButtons,prefs} from './pen-input.js'
const $=id=>document.getElementById(id)
const clamp=(v,max=1)=>Math.max(0,Math.min(v,max))
const colors=['#182238','#e44242','#ffc331','#245de6','#27aa69']
const names=['圆珠笔','钢笔','铅笔','荧光笔','套索','橡皮']
const icons=[
 '<path d="M9 21l2 8h2l2-8" fill="#8797aa"/><path d="M7 5h10v13l-2 4H9l-2-4Z" fill="url(#steel)"/><path d="M7 15h10v4H7Z" fill="currentColor"/><path d="M12 29v2"/>',
 '<path d="M7 3h10v10H7Z" fill="currentColor"/><path d="M7 12h10l2 6-7 13-7-13Z" fill="#f4d491"/><path d="M12 20v10"/><circle cx="12" cy="19" r="1.4"/>',
 '<path d="M7 21l5 10 5-10" fill="#ffe3b2"/><path d="M7 4h10v17H7Z" fill="currentColor"/><path d="M10 5v15" stroke="white"/><path d="M11 28h2l-1 3Z"/>',
 '<path d="M7 22h10v6L7 31Z" fill="currentColor"/><path d="M5 3h14v15l-3 5H8l-3-5Z" fill="#e6edf4"/><path d="M5 12h14v6H5Z" fill="currentColor"/>',
 '<g fill="none" stroke-width="1.8"><ellipse cx="12" cy="13" rx="10" ry="8" stroke-dasharray="4 2"/><path d="M9 20c4-8 8 4 2 3s-5 8 4 6"/></g>',
 '<g transform="rotate(36 12 17)"><rect x="5" y="6" width="14" height="23" rx="3" fill="#ffb7b8"/><path d="M5 10h14v11H5Z" fill="#e2ebfd"/></g>'
]
function svg(i){
 return '<svg viewBox="0 0 24 34" stroke="#344962" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+
 (i===0?'<defs><linearGradient id="steel"><stop stop-color="#9eaec0"/><stop offset=".4" stop-color="white"/><stop offset="1" stop-color="#8296ac"/></linearGradient></defs>':'')+icons[i]+'</svg>'
}
function draw(c,s,points,selected=false){
 const ctx=c.getContext('2d'),w=c.width,h=c.height
 ctx.save()
 ctx.globalAlpha=selected?.6:alpha(s.tool)
 ctx.strokeStyle=selected?'#215aff':s.color
 ctx.lineCap=ctx.lineJoin='round'
 let first=true
 trace(s,([x,y],[a,b],[u,v],width)=>{
   ctx.lineWidth=width*w/points+(selected?3:0)
   if(first||s.tool===1){ctx.beginPath();ctx.moveTo(x*w,y*h)}
   ctx.quadraticCurveTo(a*w,b*h,u*w,v*h)
   if(s.tool===1)ctx.stroke()
   first=false
 })
 if(s.tool!==1)ctx.stroke()
 ctx.restore()
}
function inside([x,y],poly){
 let hit=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const [a,b]=poly[i],[u,v]=poly[j]
   if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)hit=!hit
 }
 return hit
}
export function inkReader({tool,digest,showPDF,canWrite}){
 const ui=$('inkUI'),ball=$('inkBall'),dock=$('inkDock'),card=$('inkOptions'),menu=$('inkMenu')
 const c=$('ink'),view=$('scroll'),toast=$('inkToast'),pens=$('inkPens'),slider=$('penWidth')
 let state,page,width,active,selection=[],undo=[],redo=[],timer,frame,drag,requested=false
 let chosen=0,last=0
 const profiles=store('readerPens155')||[.6,.8,.4,5].map((width,i)=>({width,color:colors[[0,3,0,2][i]],fav:false}))
 let edge=store('readerBallPosition')||[.98,.86]
 $('resetBall').onclick=()=>{
   edge=[.98,.86]
   $('settingsStatus').textContent=store('readerBallPosition',null)?'已恢复悬浮球位置':'已恢复位置，仅本次生效'
 }
 touchButtons(dock)
 touchButtons(ball)
 // The dock follows the PDF. The floating button can cross the sidebar.
 const bounds=()=>[Math.max(0,view.parentElement.clientWidth-ball.offsetWidth),Math.max(0,ui.clientHeight-ball.offsetHeight)]
 function status(s,message,retry=false){
   // Passive loads must never cover the reader controls. Show retry on explicit pen use.
   if(!s?.loaded&&!requested&&retry)return
   clearTimeout(timer)
   toast.textContent=message;toast.hidden=false
   toast.onclick=()=>{toast.hidden=true;if(retry)s.retry()}
   if(!retry)timer=setTimeout(()=>toast.hidden=true,2800)
 }
 const sync=syncInk(tool,digest,status)
 const list=()=>state?.pages[page]||[]
 function place(){
   if(ui.hidden)return
   const r=view.getBoundingClientRect()
   toast.style.top=(r.top+8)+'px'
   const safe=parseFloat(getComputedStyle(view).paddingBottom)||0
   const height=Math.max(60,Math.min(innerHeight,r.bottom)-r.y-safe)
   Object.assign(ui.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:height+'px'})
   ui.classList.toggle('compact',r.width<620)
   card.style.maxHeight=Math.max(60,height-dock.offsetHeight-20)+'px'
   if(!drag){
     const [x,y]=bounds()
     Object.assign(ball.style,{left:edge[0]*x+'px',top:edge[1]*y+'px'})
   }
 }
 function fields(){
   const p=profiles[last]
   for(const [i,b] of Array.from(pens.children).entries()){
     b.setAttribute('aria-pressed',String(i===chosen))
     if(i<4){b.firstChild.style.color=profiles[i].color;b.dataset.fav=profiles[i].fav}
   }
   $('favPen').textContent=p.fav?'★':'☆'
   $('favPen').setAttribute('aria-pressed',String(p.fav))
   $('penName').textContent=names[last]
   slider.max=last===3?12:4;slider.value=p.width
   $('penMM').textContent=p.width.toFixed(1)+' mm'
   $('mixInk').value=p.color
   for(const b of ui.querySelectorAll('.pigment'))b.setAttribute('aria-pressed',String(b.dataset.color===p.color))
   const sample=$('sampleInk')
   sample.getContext('2d').clearRect(0,0,490,100)
   draw(sample,{...p,tool:last,points:Array.from({length:61},(_,i)=>[.06+i*.88/60,.5-Math.sin(i*Math.PI/30)*.29,i/60])},last===3?280:160)
 }
 function settings(values){
   Object.assign(profiles[last],values);store('readerPens155',profiles);fields()
 }
 function choose(i){
   const open=i<4&&chosen===i&&card.hidden
   chosen=i;if(i<4)last=i
   selection=[];card.hidden=!open;menu.hidden=true;fields();paint()
   if(i===4)status(state,'圈住笔迹后拖动，点「•••」删除')
 }
 names.forEach((name,i)=>{
   const b=document.createElement('button')
   b.innerHTML=svg(i)+name;b.onclick=()=>choose(i);pens.append(b)
 })
 for(const id of ['inkColors','inkSwatches']){
   const el=$(id)
   colors.slice(0,id==='inkColors'?5:4).forEach((color,i)=>{
     const b=document.createElement('button')
     b.className='pigment';b.style.background=color;b.dataset.color=color
     b.setAttribute('aria-label','黑红黄蓝绿'[i]+'色')
     b.onclick=()=>{chosen=last;selection=[];settings({color});paint()}
     el.insertBefore(b,el.querySelector('input'))
   })
 }
 slider.oninput=()=>settings({width:+slider.value})
 $('mixInk').oninput=e=>settings({color:e.target.value})
 $('favPen').onclick=()=>settings({fav:!profiles[last].fav})
 $('inkMore').onclick=()=>{card.hidden=true;menu.hidden=!menu.hidden}
 $('openNotes').onclick=async()=>{
   const s=state
   await close()
   if(s.version&&!s.dirty)showPDF(s)
   else status(s,s.dirty?'未保存，点此重试':'写下笔迹后即可生成 PDF',s.dirty)
 }
 function paint(){
   if(!state||!page)return
   const ctx=c.getContext('2d')
   ctx.clearRect(0,0,c.width,c.height)
   const points=state.widths?.[page-1]||width
   for(const s of active?.preview||list())draw(c,s,points,selection.includes(s))
   if(active?.stroke)draw(c,active.stroke,points)
   if(active?.poly){
     ctx.save();ctx.strokeStyle='#235bea';ctx.lineWidth=2;ctx.setLineDash([8,5]);ctx.beginPath()
     for(const [x,y] of active.poly)ctx.lineTo(x*c.width,y*c.height)
     ctx.closePath();ctx.stroke();ctx.restore()
   }
   $('undoInk').disabled=!undo.length;$('redoInk').disabled=!redo.length
   $('inkRemove').disabled=!selection.length
 }
 function fit(){
   if(!page)return
   const r=c.getBoundingClientRect()
   const scale=Math.min(devicePixelRatio||1,3600/Math.max(r.width,r.height,1))
   c.width=Math.max(1,Math.round(r.width*scale));c.height=Math.max(1,Math.round(r.height*scale))
   paint()
 }
 const ro=new ResizeObserver(()=>{place();fit()})
 ro.observe(view);ro.observe($('paper'))
 window.addEventListener('resize',place)
 function commit(next,record=true){
   if(!next)return
   if(record){undo.push(list());if(undo.length>60)undo.shift();redo=[]}
   if(next.length)state.pages[page]=next
   else delete state.pages[page]
   selection=[];state.checkpoint();paint()
 }
 $('undoInk').onclick=()=>{if(undo.length){redo.push(list());commit(undo.pop(),false)}}
 $('redoInk').onclick=()=>{if(redo.length){undo.push(list());commit(redo.pop(),false)}}
 $('inkRemove').onclick=()=>{commit(list().filter(s=>!selection.includes(s)));menu.hidden=true}
 function point(e){
   const r=c.getBoundingClientRect()
   return [Math.round(clamp((e.clientX-r.x)/r.width)*100000)/100000,Math.round(clamp((e.clientY-r.y)/r.height)*100000)/100000,
     active?.pen&&e.pressure?Math.round(clamp(e.pressure)*100)/100:.5]
 }
 function sample(e){
   const p=point(e),a=active,r=c.getBoundingClientRect()
   if(a.stroke||a.poly){
     const path=a.poly||a.stroke.points,q=path[path.length-1]
     if(!q||Math.hypot((p[0]-q[0])*r.width,(p[1]-q[1])*r.height)>.45)path.push(p)
   }else if(a.move){
     const [left,right,top,bottom]=a.bounds
     const dx=Math.max(-left,Math.min(1-right,p[0]-a.move[0]))
     const dy=Math.max(-top,Math.min(1-bottom,p[1]-a.move[1]))
     a.preview=list().map(s=>!selection.includes(s)?s:{...s,points:s.points.map(([x,y,f])=>[clamp(x+dx),clamp(y+dy),f])})
   }else{
     a.preview=(a.preview||list()).filter(s=>!s.points.some(([x,y],i,arr)=>{
       const [u,v]=arr[i-1]||arr[i],dx=(x-u)*r.width,dy=(y-v)*r.height
       const X=(p[0]-u)*r.width,Y=(p[1]-v)*r.height,t=clamp((X*dx+Y*dy)/(dx*dx+dy*dy||1))
       return Math.hypot(X-t*dx,Y-t*dy)<10+s.width*1.42*r.width/(state.widths?.[page-1]||width)
     }))
   }
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()})
 }
 function start(e,pen){
   card.hidden=menu.hidden=true
   active={id:e.pointerId,pen}
   if(chosen<4){
     const {color,width}=profiles[chosen]
     active.stroke={tool:chosen,color,width,points:[]}
   }else if(chosen===4){
     if(selection.length){
       active.move=point(e)
       let l=1,r=0,t=1,b=0
       for(const stroke of selection)for(const [x,y] of stroke.points){
         l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
       }
       active.bounds=[l,r,t,b]
     }
     else active.poly=[]
   }
   sample(e)
 }
 function move(e){
   if(active?.id!==e.pointerId)return
   const batch=e.getCoalescedEvents?.()
   for(const event of batch?.length?batch:[e])sample(event)
 }
 function finish(e){
   if(!active||e&&e.pointerId!==active.id)return
   if(e?.type==='pointerup'&&!active.pen)sample(e)
   const a=active;active=null
   if(a.move&&e&&Math.hypot(point(e)[0]-a.move[0],point(e)[1]-a.move[1])<.001){
     selection=[];paint();return
   }
   if(a.poly){
     selection=list().filter(s=>s.points.some(p=>inside(p,a.poly)))
     if(selection.length)status(state,'拖动移动 · 点「•••」删除')
   }else if(a.stroke)commit([...list(),a.stroke])
   else if(a.preview&&(a.move||a.preview.length!==list().length))commit(a.preview)
   paint()
 }
 const stop=penSurface(c,()=>!dock.hidden&&state?.loaded,start,move,finish,()=>{active=null;paint()})
 function toggle(on){
   dock.hidden=!on;card.hidden=menu.hidden=true;selection=[]
   document.body.classList.toggle('writing',on)
   document.body.classList.toggle('fingerInk',on&&!prefs.penOnly)
   $('select').disabled=on||!page
   ball.setAttribute('aria-expanded',String(on));ball.setAttribute('aria-label',on?'收起并保存':'展开手写工具')
   place();paint()
 }
 function close(){
   stop()
   if(!dock.hidden)toggle(false)
   return state?.save()
 }
 $('inkDone').onclick=close
 ball.innerHTML=svg(1)
 ball.onpointerdown=e=>{
   if(drag||e.button!==0)return
   suppress=false
   ball.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:ball.offsetLeft,top:ball.offsetTop}
 }
 ball.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return
   const x=e.clientX-drag.x,y=e.clientY-drag.y
   if(!drag.moved&&Math.hypot(x,y)<6)return
   drag.moved=true
   const [w,h]=bounds()
   ball.style.left=clamp(drag.left+x,w)+'px'
   ball.style.top=clamp(drag.top+y,h)+'px'
 }
 let suppress=false
 ball.onpointerup=ball.onpointercancel=ball.onlostpointercapture=e=>{
   if(drag?.id!==e.pointerId)return
   suppress=!!drag.moved
   if(suppress){
     const [w,h]=bounds()
     edge=[clamp(ball.offsetLeft/(w||1)),clamp(ball.offsetTop/(h||1))]
     store('readerBallPosition',edge)
   }
   drag=null;place()
 }
 ball.onclick=e=>{
   if(suppress){suppress=false;return}
   if(!dock.hidden)return close()
   if(!canWrite())return
   if(!state.loaded){requested=true;status(state,'正在载入笔迹…');state.load();return}
   toggle(true)
 }
 function hide(){
   if(!page)return
   requested=false;close();ui.hidden=c.hidden=true;page=0
 }
 function show(doc,data,reopen,resume){
   const next=sync.open(doc)
   if(state!==next){if(state)state.update=null;state=next}
   page=data.page;width=data.width;undo=[];redo=[]
   state.update=reset=>{
     if(reset){selection=[];undo=[];redo=[]}
     if(requested&&page&&state.loaded){
       requested=false
       if(!state.dirty)toast.hidden=true
       if(canWrite())toggle(true)
     }
     paint()
   }
   ui.hidden=c.hidden=false;place();fit()
   if(resume&&state.loaded)toggle(true)
   if(reopen||!state.loaded||state.key!==lastKey)state.load()
   lastKey=state.key
 }
 let lastKey
 function flush(){stop();return sync.flush()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else if(page&&dock.hidden)state.load()})
 window.addEventListener('pagehide',flush)
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dock.hidden)close()})
 fields()
 return {hide,show,close,flush,get writing(){return !dock.hidden},get drawing(){return !!active}}
}
