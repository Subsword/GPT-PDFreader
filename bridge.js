// Minimal MCP Apps bridge. Only exchange messages with this iframe's parent.
const pending=new Map()
let id=0,origin='*'
export function notify(method,params={}){
 parent.postMessage({jsonrpc:'2.0',method,params},origin)
}
export function request(method,params,timeout=8000){
 return new Promise((resolve,reject)=>{
   const key=++id
   const timer=setTimeout(()=>{pending.delete(key);reject(Error('Timeout'))},timeout)
   pending.set(key,m=>{
     clearTimeout(timer)
     pending.delete(key)
     if(m.error)reject(Error(m.error.message))
     else resolve(m.result)
   })
   parent.postMessage({jsonrpc:'2.0',id:key,method,params},origin)
 })
}
export async function initialize(receive,flush){
 window.addEventListener('message',event=>{
   if(event.source!==parent||origin!=='*'&&event.origin!==origin)return
   const m=event.data
   if(!m||m.jsonrpc!=='2.0')return
   if(!m.method){
     if(pending.has(m.id)&&event.origin&&event.origin!=='null')origin=event.origin
     pending.get(m.id)?.(m)
   }else if(m.method==='ui/resource-teardown'||m.method==='ping'){
     const ack=()=>parent.postMessage({jsonrpc:'2.0',id:m.id,result:{}},origin)
     if(m.method==='ui/resource-teardown')Promise.race([flush(),new Promise(r=>setTimeout(r,2000))]).then(ack,ack)
     else ack()
   }else receive(m.method,m.params||{})
 })
 const host=await request('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'probability-reader',version:'19.6.1+rev4'},appCapabilities:{availableDisplayModes:['inline','pip','fullscreen']}})
 notify('ui/notifications/initialized')
 return host
}
