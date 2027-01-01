// A development simulator for the existing bridge.js protocol, not a model.
const frame=document.querySelector('#reader')
const modeLabel=document.querySelector('#host-mode')
const status=document.querySelector('#host-status')
const dialog=document.querySelector('#reply')
const prompt=document.querySelector('#reply-prompt')
const image=document.querySelector('#reply-image')
const origin=location.origin
let mode='inline', nextId=0, initialized=false
const candidate=Number(new URLSearchParams(location.search).get('page'))
const initialPage=Number.isInteger(candidate)&&candidate>=1&&candidate<=18?candidate:7
const hostContext=()=>({theme:'light',displayMode:mode,availableDisplayModes:['inline','fullscreen'],
  containerDimensions:{height:Math.max(1,frame.clientHeight),width:Math.max(1,frame.clientWidth)}})
const post=fields=>frame.contentWindow?.postMessage({jsonrpc:'2.0',...fields},origin)
const announce=(text)=>{status.textContent=text}
const rpc=async(method,params={})=>{
  const res=await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:++nextId,method,params})})
  if(!res.ok)throw Error('Worker HTTP '+res.status)
  const packet=await res.json()
  if(packet.error||packet.result?.isError)throw Error('本地 Worker 未返回所需数据')
  return packet.result
}
function showMessage(params){
  const text=params?.content?.find(item=>item.type==='text' && typeof item.text==='string')
  if(params?.role!=='user'||!text) throw Error('缺少用户文本')
  prompt.textContent=text.text
  const jpg=params.content.find(item=>item.type==='image' && item.mimeType==='image/jpeg' &&
    typeof item.data==='string' && /^[A-Za-z0-9+/=]+$/.test(item.data))
  if(jpg){image.src='data:image/jpeg;base64,'+jpg.data;image.hidden=false}
  else{image.hidden=true;image.removeAttribute('src')}
  if(!dialog.open)dialog.showModal()
  document.querySelector('#reply-close').focus()
  announce(jpg?'已在本地模拟接收问题和选区截图。':'已在本地模拟接收文字问题。')
}
document.querySelector('#reply-close').onclick=()=>dialog.close()
dialog.addEventListener('close',()=>{
  // Do not remount or navigate the frame when dismissing a simulated answer.
  announce('已收起模拟回答，阅读器仍在原处。')
  frame.focus()
})
window.addEventListener('message',async event=>{
  if(event.source!==frame.contentWindow || event.origin!==origin) return
  const m=event.data
  if(!m || m.jsonrpc!=='2.0'|| typeof m.method!=='string')return
  try{
    if(m.method==='ui/notifications/initialized'){
      initialized=true
      const opening=await rpc('tools/call',{name:'open_probability_reader',arguments:candidate?{page:initialPage}:{}})
      post({method:'ui/notifications/tool-result',params:opening})
      announce('本地模拟宿主已连接。')
      return
    }
    if(m.id===undefined)return
    let result={}
    if(m.method==='ui/initialize'){
      result={protocolVersion:m.params?.protocolVersion,hostInfo:{name:'Local development simulator',version:'1.0.0'},
        hostCapabilities:{message:{text:{},image:{}}},hostContext:hostContext()}
    }else if(m.method==='tools/call'){
      const writeProgress=m.params?.name==='save_preference'&&m.params?.arguments?.key==='reading'
      if(!writeProgress&&!['read_probability_page','list_knowledge','list_documents','get_knowledge','list_topics','read_reader_ink','save_reader_ink','read_directory','get_organize_batch','get_organize_status','edit_directory','create_organize_job','propose_organize_batch','apply_organize_job','undo_organize_job'].includes(m.params?.name))throw Error('此操作不在本地合成演示范围内')
      result=await rpc('tools/call',m.params)
    }else if(m.method==='ui/request-display-mode'){
      if(!['inline','fullscreen'].includes(m.params?.mode))throw Error('此演示支持 inline 和 fullscreen')
      mode=m.params.mode
      modeLabel.textContent=mode
      document.body.dataset.mode=mode
      result={mode}
      post({method:'ui/notifications/host-context-changed',params:hostContext()})
    }else if(m.method==='ui/open-link'){
      const link=new URL(m.params?.url,origin)
      if(link.origin!==origin||!/^\/annotated\/(?:prob1|prob2|logic1|phys1)\.pdf$/.test(link.pathname)||link.search||link.hash)throw Error('只打开本地合成笔记')
      const anchor=document.querySelector('#demo-notes')
      anchor.href=link.href;anchor.hidden=false;anchor.focus()
      announce('笔记 PDF 已生成，可点击「打开合成笔记」查看。')
    }else if(m.method==='ui/message'){
      showMessage(m.params)
    }else{
      post({id:m.id,error:{code:-32601,message:'Unsupported by local demo'}});return
    }
    post({id:m.id,result})
  }catch(e){
    announce('演示请求失败：'+e.message)
    if(m.id!==undefined)post({id:m.id,error:{code:-32000,message:e.message}})
  }
})
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
  if(initialized)post({method:'ui/notifications/host-context-changed',params:hostContext()})
}).observe(frame)
frame.src='/widget'
