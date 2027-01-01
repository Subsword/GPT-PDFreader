import {penSurface,touchButtons} from './pen-input.js'
// A disposable drawing surface. Never enter the PDF ink or host chat lifecycle.
export function scratchpad($){
 const toggle=$('draftToggle'),sheet=$('draft'),paper=$('draftPaper'),undo=$('draftUndo')
 const pens=sheet.querySelectorAll('[data-pen]'),ctx=paper.getContext('2d')
 const background=document.querySelectorAll('header > :not(#draftToggle),#scroll,main > aside,#inkUI,#returnMark')
 const strokes=[]
 let pen=pens[0].dataset.pen,width,height
 function choose(button){
   pen=button.dataset.pen
   for(const b of pens)b.setAttribute('aria-pressed',b===button)
 }
 for(const b of pens){
   if(b.dataset.pen)b.style.setProperty('--pen',b.dataset.pen)
   b.onclick=()=>choose(b)
 }
 // Keep the selection and keyboard in the question field during pen and touch input.
 for(const el of [toggle,sheet])el.onmousedown=e=>e.preventDefault()
 touchButtons(toggle)
 touchButtons($('draftTools'))
 function draw({color,points},i){
   ctx.globalCompositeOperation=color?'source-over':'destination-out'
   ctx.strokeStyle=color||'black'
   ctx.lineWidth=color?2.4:24
   ctx.lineCap='round'
   const [x,y]=points[i],[a,b]=points[i-1]||points[i]
   ctx.beginPath()
   ctx.moveTo(a*width,b*height)
   ctx.lineTo(x*width+(i?0:.01),y*height)
   ctx.stroke()
 }
 function repaint(){
   ctx.clearRect(0,0,width,height)
   for(const s of strokes)for(let i=0;i<s.points.length;i++)draw(s,i)
 }
 function resize(){
   if(sheet.hidden||!paper.clientWidth||!paper.clientHeight)return
   // If the floating question overlaps the pens, move only the pens.
   const ask=$('ask').getBoundingClientRect(),top=sheet.getBoundingClientRect().top
   const overlap=ask.height&&ask.left<$('draftTools').offsetWidth+12&&ask.top<top+62
   sheet.style.setProperty('--tools-y',overlap&&ask.bottom+58<top+paper.clientHeight?ask.bottom-top+8+'px':'12px')
   const ratio=Math.min(devicePixelRatio,2)
   if(width===paper.clientWidth&&height===paper.clientHeight&&paper.width===Math.round(width*ratio))return
   width=paper.clientWidth
   height=paper.clientHeight
   paper.width=Math.round(width*ratio)
   paper.height=Math.round(height*ratio)
   ctx.setTransform(paper.width/width,0,0,paper.height/height,0,0)
   repaint()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(paper)
 observer.observe($('ask'))
 function append(e){
   const r=paper.getBoundingClientRect(),s=strokes[strokes.length-1]
   const samples=e.getCoalescedEvents?.()
   for(const p of samples?.length?samples:[e]){
     s.points.push([(p.clientX-r.left)/r.width,(p.clientY-r.top)/r.height])
     draw(s,s.points.length-1)
   }
 }
 function pop(){
   strokes.pop()
   undo.disabled=!strokes.length
   repaint()
 }
 const stop=penSurface(paper,()=>!sheet.hidden,e=>{
   strokes.push({color:pen,points:[]})
   undo.disabled=false
   append(e)
 },append,e=>{if(e)append(e)},pop)
 undo.onclick=()=>{stop();pop()}
 toggle.onclick=()=>{
   const open=sheet.hidden
   sheet.hidden=!open
   toggle.setAttribute('aria-pressed',open)
   toggle.title=open?'清空草稿并返回':'打开临时草稿纸'
   document.body.classList.toggle('drafting',open)
   for(const el of background)el.inert=open
   if(open)resize()
   else{
     stop()
     strokes.length=0
     paper.width=paper.height=0
     undo.disabled=true
     choose(pens[0])
   }
 }
}
