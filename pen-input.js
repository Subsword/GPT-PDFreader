import {store} from './ink-sync.js'
export const prefs={penOnly:true,swipePages:true,pinchPages:true,...store('readerControls')}
// Some Android hosts drop the tool name but keep the stylus axes. For an
// unnamed tip require both a tiny footprint and changing, non-default pressure.
const isPen=e=>['pen','stylus','eraser',3].includes(e.pointerType)||e.touchType==='stylus'||
 (e.pointerType!=='mouse'&&Math.max(e.width||0,e.height||0)<=10&&!!(e.tiltX||e.tiltY||e.tangentialPressure))
const fine=e=>e.width>0&&e.height>0&&Math.max(e.width,e.height)<=2
const pressureTip=(a,b)=>fine(a)&&fine(b)&&b.pressure>0&&b.pressure<1&&b.pressure!==.5&&a.pressure!==b.pressure
const broad=e=>Math.max(e.width,e.height)>46
export function settings($){
 const dialog=$('readerSettings')
 for(const id of ['home','toggle','prev','next','openSettings','settingsDone','resetBall'])touchButtons($(id))
 $('openSettings').onclick=()=>dialog.showModal()
 $('settingsDone').onclick=()=>dialog.close()
 function save(){
   $('settingsStatus').textContent=store('readerControls',prefs)?'已保存在本机':'本机存储不可用，仅本次生效'
 }
 for(const id of ['penOnly','swipePages','pinchPages']){
   $(id).checked=prefs[id]
   $(id).onchange=()=>{prefs[id]=$(id).checked;save()}
 }
 function detect(){
   if($('penOnly').disabled)return
   $('penOnly').checked=$('penOnly').disabled=true
   $('inputHint').textContent='已识别手写笔。本次阅读手指只用于导航和操作按钮。'
   if(!prefs.penOnly){
     prefs.penOnly=true
     save()
     document.body.classList.remove('fingerInk')
   }
 }
 window.addEventListener('readerpen',detect)
 for(const name of ['pointerover','pointerdown'])window.addEventListener(name,e=>{if(isPen(e))detect()},true)
}

// One capture owner per surface. A stationary hand is never the owner of a
// provisional touch. Actual pen events supersede even an already moving touch.
export function penSurface(canvas,enabled,start,move,end,discard){
 const pending=new Map()
 let current
 const fallback=()=>!prefs.penOnly
 function stop(e,cancel=false){
   pending.clear()
   if(!current)return
   const {id}=current
   current=null
   if(cancel)discard()
   else end(e)
   if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
 }
 function take(e,pen){
   if(current){
     // A lost end event or a slightly moving palm must not block the next stroke.
     if(!pen&&current.id!==e.pointerId&&!current.touch)return
     stop(null,current.touch)
   }
   pending.clear()
   if(pen)window.dispatchEvent(new Event('readerpen'))
   const id=e.pointerId
   current={id,touch:!pen&&e.pointerType!=='mouse',last:e,reach:0,x:e.clientX,y:e.clientY}
   try{canvas.setPointerCapture(id)}catch{}
   start(e,pen)
 }
 canvas.onpointerdown=e=>{
   if(!enabled())return
   const pen=isPen(e)
   if(pen||e.pointerType==='mouse'&&e.button===0){
     e.preventDefault()
     take(e,pen)
   }else if(e.pointerType!=='mouse'&&!broad(e)&&(!current||current.touch)){
     pending.set(e.pointerId,e)
     if(fallback())e.preventDefault()
   }
 }
 canvas.onpointermove=e=>{
   const first=pending.get(e.pointerId)
   if(first){
     if(!enabled()||broad(e)){pending.delete(e.pointerId);return}
     if(isPen(e)||pressureTip(first,e))take(first,true)
     else if(fallback()&&Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)>=3){
       if(current&&current.id!==e.pointerId&&current.reach>10&&e.timeStamp-current.last.timeStamp<150)return
       take(first,false)
     }
   }
   if(current?.id===e.pointerId){
     if(current.touch&&broad(e)){stop(null,true);return}
     current.last=e
     current.reach=Math.max(current.reach,Math.hypot(e.clientX-current.x,e.clientY-current.y))
     move(e)
   }
 }
 canvas.onpointerup=e=>{
   const first=pending.get(e.pointerId)
   pending.delete(e.pointerId)
   if(first&&!current&&enabled()&&fallback()&&e.timeStamp-first.timeStamp<240&&!broad(e))take(first,false)
   if(current?.id===e.pointerId)stop(e)
 }
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{
   pending.delete(e.pointerId)
   if(current?.id===e.pointerId)stop(null,current.touch)
 }
 canvas.onpointerleave=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))canvas.onlostpointercapture(e)
 }
 // Some web views keep the stylus flag only on Touch. Match by contact,
 // not ID: Touch.identifier and PointerEvent.pointerId are different spaces.
 function guard(e){
   if(!enabled())return
   for(const t of e.changedTouches){
     if(t.target!==canvas)continue
     const id=-2-t.identifier
     if(current?.id===id){
       if(e.type==='touchmove')move(touchPoint(t,id))
       else if(e.type==='touchend'||e.type==='touchcancel')stop()
     }else if(e.type==='touchstart'&&t.touchType==='stylus'&&(!current||current.touch)){
       const first=[...pending.values()].find(p=>Math.hypot(p.clientX-t.clientX,p.clientY-t.clientY)<4)
       take(first||touchPoint(t,id),true)
     }
     if((current||fallback())&&e.cancelable&&e.type!=='touchend')e.preventDefault()
   }
 }
 function touchPoint(t,pointerId){
   return {pointerId,clientX:t.clientX,clientY:t.clientY,pressure:t.force}
 }
 for(const name of ['touchstart','touchmove','touchend','touchcancel'])window.addEventListener(name,guard,{capture:true,passive:false})
 for(const name of ['blur','pagehide'])window.addEventListener(name,()=>stop())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 return ()=>stop()
}

// Android may suppress a native click while another finger is still down.
// Match the touch that started on this button, never the whole touch list.
export function touchButtons(root){
 let tap
 root.addEventListener('touchstart',e=>{
   const b=e.target.closest('button'),p=e.changedTouches[0]
   if(b&&!b.disabled)tap={b,id:p.identifier,x:p.clientX,y:p.clientY}
 },{passive:true})
 root.addEventListener('touchcancel',()=>{tap=null})
 root.addEventListener('touchend',e=>{
   if(!tap||!e.cancelable)return
   const p=Array.from(e.changedTouches).find(t=>t.identifier===tap.id)
   if(!p)return
   const {b,x,y}=tap
   tap=null
   e.preventDefault()
   if(Math.hypot(p.clientX-x,p.clientY-y)<12&&b.contains(document.elementFromPoint(p.clientX,p.clientY)))b.click()
 },{passive:false})
}
