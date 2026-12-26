import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {chromium} from 'playwright-core'
import sharp from 'sharp'
import {scenarios} from './demo/fixtures/scenarios.mjs'
import worker from './dist/server/index.js'
assert.deepEqual(JSON.parse(read('dist/demo-fixture.json','utf8')), {schema:1,synthetic:true,pages:18}, 'Only synthetic sample builds may enter these tests.')
const doc=read('dist/client/index.html','utf8')
const assets=path=>read('dist/client'+path)
const env={ASSETS:{fetch:req=>new Response(assets(new URL(req.url).pathname))}}
const previews={}
const fixturePdf=assets('/notes.pdf').toString('ascii')
assert(fixturePdf.startsWith('%PDF-1.4'))
assert.match(fixturePdf,/%%EOF\s*$/)
assert.equal((fixturePdf.match(/\/Type \/Page \/Parent/g)||[]).length,18)
assert(scenarios.every(([title])=>fixturePdf.includes(title)))
assert.equal((await worker.fetch(new Request('https://test.invalid/notes.pdf'),env)).status,200)
assert.equal((await worker.fetch(new Request('https://test.invalid/pages/19.json'),env)).status,404)
const rpc=async(method,params={})=>{
 const res=await worker.fetch(new Request('https://test.invalid/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env)
 assert.equal(res.status,200)
 const o=await res.json(); assert(!o.error)
 assert.equal(o.result.resultType,'complete',method)
 if(method==='resources/read'){
   assert(Number.isSafeInteger(o.result.ttlMs)&&o.result.ttlMs>=0,'Missing ttlMs')
   assert.equal(o.result.cacheScope,'private')
 }
 return o.result
}
await rpc('resources/read',{uri:'ui://widget/probability-reader-v6.html'})
assert((await rpc('server/discover')).capabilities.tools)
const {tools}=await rpc('tools/list')
assert.equal(tools.length,3)
assert(tools.every(t=>t.annotations.readOnlyHint))
assert.equal(tools[0].name,'open_probability_reader')
assert.equal(tools[0]._meta.ui.resourceUri,tools[2]._meta.ui.resourceUri)
assert.equal(tools[1]._meta.ui.resourceUri,undefined)
assert.equal(tools[2].name,'interactive_probability_reader')
const open=await rpc('tools/call',{name:tools[2].name,arguments:{page:8}})
assert.equal(open.structuredContent.page,8)
assert.equal(open._meta.preview.page,8)
assert.match(open._meta.preview.image,/^UklGR/)
assert(!open.content[0].text.includes('https:'))
assert(Buffer.byteLength(doc)<90000)
for(let page=1;page<=18;page++){
 const result=await rpc('tools/call',{name:tools[1].name,arguments:{page}})
 const direct=await rpc('tools/call',{name:tools[0].name,arguments:{page}})
 assert.equal(direct._meta.preview.page,page)
 assert.equal(direct._meta.preview.image,result._meta.preview.image)
 assert(!direct.content[0].text.includes('https:'))
 assert.equal(direct.structuredContent.page,page)
 const picture=await worker.fetch(new Request('https://test.invalid/page/'+page+'.webp'),env)
 assert.equal(picture.headers.get('Content-Type'),'image/webp')
 assert.deepEqual(Buffer.from(await picture.arrayBuffer()),Buffer.from(result._meta.preview.image,'base64'))
 assert(result.content[0].text.length>90)
 previews[page]=result
 assert.equal(previews[page]._meta.preview.page,page)
 assert(previews[page]._meta.preview.image.length>10000)
 assert(Buffer.byteLength(JSON.stringify(result))<260000)
 const preview=result._meta.preview
 assert(result.content[0].text.includes(scenarios[page-1][0]),'Wrong fixture transcript: '+page)
 assert(preview.spans.some(s=>s[4]===scenarios[page-1][0]))
 assert(preview.spans.every(([x,y,w,h,t,centers])=>w>0&&h>0&&x>=0&&y>=0&&x+w<=preview.width&&y+h<=preview.height&&t.length===centers.length&&centers.every((c,i)=>c>=x&&c<=x+w&&(!i||c>centers[i-1]))))
 const meta=await sharp(Buffer.from(preview.image,'base64')).metadata()
 assert.equal(meta.format,'webp');assert.equal(meta.width,1440);assert.equal(meta.height,2040)
}
for(const page of [0,19,1.5,'1'])assert((await rpc('tools/call',{name:tools[1].name,arguments:{page}})).isError)
assert((await rpc('tools/call',{name:'delete',arguments:{}})).isError)
const widget=(await rpc('resources/read',{uri:tools[2]._meta.ui.resourceUri})).contents[0]
assert.equal(widget.text,doc)
assert.equal((await rpc('resources/read',{uri:'ui://widget/probability-reader-v1.html'})).contents[0].text,doc)
console.log('MCP tool discovery, 18 pages, validation, widget resource OK')
if(process.argv.includes('--browser')){
// A platform sandbox may reject a browser child or close its IPC connection.
 // Explicit, referenced timers prevent Node reporting only "unsettled top-level await".
const bounded=async(label,promise,ms=15000)=>{
  let alarm
  try{
    return await Promise.race([promise,new Promise((_,reject)=>{
      alarm=setTimeout(()=>reject(Error(label+' timed out after '+ms/1000+' seconds. Check the browser installation and permission to start its sandboxed child processes in a normal terminal.')),ms)
    })])
  }finally{clearTimeout(alarm)}
}
let browser
try{
 browser=await chromium.launch({...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),headless:true,chromiumSandbox:true,timeout:15000})
 const p=await bounded('Chrome page creation',browser.newPage({hasTouch:true,isMobile:true,viewport:{width:1080,height:760}}))
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(6000)
 await p.route('https://test.invalid/**',route=>{
   const path=new URL(route.request().url()).pathname
   if(path.startsWith('/pages/'))return route.fulfill({contentType:'application/json',body:assets(path)})
   return route.fulfill({contentType:'text/html',body:path==='/app'?widget.text:'<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"></body>'})
 })
 for(const width of [390,820,1280]){
   await p.setViewportSize({width,height:850})
   await p.goto('https://test.invalid/app?page=1')
   for(let i=1;i<=18;i++){
     if(i>1)await p.locator('#num').selectOption(''+i)
     await p.locator('#select:enabled').waitFor()
     assert.equal(await p.locator('#num').inputValue(),''+i)
     assert(await p.locator('canvas').evaluate(c=>c.width>=1400&&c.height>1900))
     assert(await p.locator('header').evaluate(h=>h.scrollWidth<=h.clientWidth))
     if(i===7)assert.match(await p.locator('.textLayer').textContent(),/Condition a die roll/)
   }
   console.log('Standalone 18 pages + layout OK',width)
 }
 for(const type of ['image','text','reject','native']){
   await p.setViewportSize(type==='image'?{width:1080,height:760}:{width:760,height:1000})
   await p.goto('https://test.invalid/')
   await p.evaluate(({type,open,preview})=>{
     const frame=document.createElement('iframe')
     window.calls=[]
     window.modes=[]
     window.onmessage=e=>{
       const m=e.data
       if(m.method==='ui/notifications/initialized'){
         e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:open},e.origin)
         return
       }
       if(m.id===undefined)return
       let result={}
       if(m.method==='ui/initialize'){
         result={protocolVersion:m.params.protocolVersion,hostInfo:{name:'test',version:'1.0.0'},hostCapabilities:type==='native'?{}:{message:type==='text'?{text:{}}:{text:{},image:{}}},hostContext:{theme:'light',displayMode:'inline'}}
       }else if(m.method==='ui/request-display-mode'){
         modes.push(m.params.mode)
         result={mode:type==='reject'?'inline':type==='text'?'fullscreen':m.params.mode}
       }else if(m.method==='tools/call'){
         if(m.params.name!=='read_probability_page'||m.params.arguments.page!==7)throw Error('Wrong page call')
         result=preview
       }else if(m.method==='ui/message'){
         calls.push(m.params.content)
         result={isError:type==='reject'}
       }
       e.source.postMessage({jsonrpc:'2.0',id:m.id,result},e.origin)
     }
     frame.style='width:100vw;height:100vh;border:0'
     frame.src='/app'
     document.body.append(frame)
   },{type,open,preview:previews[7]})
   const f=p.frameLocator('iframe')
   await f.locator('#select:enabled').waitFor()
   if(type==='native'){
     await f.locator('body').evaluate(()=>{
       window.openai={sendFollowUpMessage:async({prompt})=>window.parent.calls.push([{text:prompt}])}
       window.dispatchEvent(new CustomEvent('openai:set_globals',{detail:{globals:{}}}))
     })
   }
   await f.locator('#send').filter({hasText:'发送到对话'}).waitFor({state:'attached'})
   assert.equal(await f.locator('#num').inputValue(),'8')
   await f.locator('#prev').click()
   await f.locator('#select:enabled').waitFor()
   await f.locator('#select').click()
   const rect=await f.locator('#crop').boundingBox()
   const cdp=await p.context().newCDPSession(p)
   for(const [ev,x,y] of [['touchStart',.03,.04],['touchMove',.94,.20],['touchEnd',.94,.20]])
     await cdp.send('Input.dispatchTouchEvent',{type:ev,touchPoints:ev==='touchEnd'?[]:[{x:rect.x+x*rect.width,y:rect.y+y*rect.height}]})
   await cdp.detach()
   await f.locator('#clip').waitFor({state:'visible'})
   await f.locator('#q').fill('如何判断分母？')
   await f.locator('#more').click()
   await f.locator('#scroll').evaluate(el=>{el.scrollTop=135})
   await f.locator('#send').click()
   await f.locator('#status').filter({hasText:type==='reject'?'未确认':'已交给'}).waitFor({state:'attached'})
   assert.equal(await f.locator('body').getAttribute('data-mode'),type==='reject'?'inline':type==='text'?'fullscreen':'pip')
   assert.equal(await f.locator('#num').inputValue(),'7')
   assert.equal(await f.locator('#scale').innerText(),'120%')
   assert.equal(await p.evaluate(()=>calls.length),1)
   assert.equal(await p.evaluate(()=>modes[0]),'pip')
   if(type==='image'){
     await f.locator('#pin').click()
     await f.locator('body[data-mode=fullscreen]').waitFor()
     const sendBox=await f.locator('#send').boundingBox()
     assert(sendBox.y+sendBox.height<760-132)
     assert(await f.locator('#pin').evaluate(b=>b.getBoundingClientRect().right<=innerWidth-60))
     assert(await f.locator('#scroll').evaluate(el=>el.scrollTop>50))
     await f.locator('#pin').click()
     await f.locator('body[data-mode=inline]').waitFor()
     await f.locator('body').evaluate(()=>window.dispatchEvent(new CustomEvent('openai:set_globals',{detail:{globals:{toolOutput:{page:8}}}})))
     assert.equal(await f.locator('#num').inputValue(),'7')
   }
   const [content]=await p.evaluate(()=>calls)
   assert.match(content[0].text,/第 7 页/)
   assert.match(content[0].text,/笔记摘录/)
   assert.match(content[0].text,/如何判断分母/)
   if(type==='image')assert(content[1].data.length>300)
   if(type==='text'||type==='native')assert.equal(content.length,1)
   if(type==='reject')assert.equal(await f.locator('#q').inputValue(),'如何判断分母？')
   console.log('Simulated host, touch + message:',type,'OK')
 }
 await p.route('**/pages/7.json',route=>route.abort())
 await p.goto('https://test.invalid/app?page=7')
 await p.locator('.fallback article').waitFor()
 assert.match(await p.locator('.fallback article').textContent(),/Condition a die roll/)
 assert.match(await p.locator('.fallback a').getAttribute('href'),/notes.pdf#page=7/)
 await p.unroute('**/pages/7.json')
 await p.locator('.fallback button').click()
 await p.locator('#select:enabled').waitFor()
 console.log('Page unavailable -> transcript + PDF -> recover OK')
 assert.deepEqual(errors,[])
}catch(error){
 console.error('Reader browser regression FAILED:',error.message)
 throw error
}finally{
 if(browser){
   try{await bounded('Chrome cleanup',browser.close(),5000)}
   catch(error){console.error(error.message);process.exitCode=1}
 }
}
}
