import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createRequire} from 'node:module'
import worker from './dist/server/index.js'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const doc=read('dist/client/index.html','utf8')
const assets=path=>read('dist/client'+path)
const env={ASSETS:{fetch:req=>new Response(assets(new URL(req.url).pathname))}}
const previews={}
assert.equal(JSON.parse(read('dist/demo-fixture.json')).synthetic,true)
assert.equal(assets('/notes.pdf').subarray(0,5).toString(),'%PDF-')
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
assert.equal((await rpc('server/discover')).serverInfo.title,'PDF阅读器')
assert(doc.includes('<title>PDF阅读器 · 我的书架</title>'))
assert(!doc.includes('概率论随读'))
assert(doc.includes('id="shelfTitle">我的PDF'))
await rpc('resources/read',{uri:'ui://widget/probability-reader-v13.html'})
await rpc('resources/read',{uri:'ui://widget/probability-reader-v12.html'})
const {tools}=await rpc('tools/list')
assert.equal((await rpc('server/discover')).serverInfo.version,'19.7.0')
assert.equal(tools.length,31)
for(const version of ['14','15','15-1','15-5','16','17','17-1','19-2','19-2-1','19-2-2','19-6-1-r4','19-6-1-r5','19-7'])await rpc('resources/read',{uri:'ui://widget/probability-reader-v'+version+'.html'})
assert.deepEqual(tools.filter(t=>!t.annotations.readOnlyHint).map(t=>t.name),['save_knowledge','update_knowledge','delete_knowledge','restore_knowledge','change_shelf','add_category','pdf_import','import_pdf','manage_pdf','save_reader_ink','save_preference','edit_directory','create_organize_job','propose_organize_batch','apply_organize_job','undo_organize_job','edit_batch'])
assert(tools.slice(3).every(t=>!t._meta.ui.resourceUri))
await rpc('resources/read',{uri:'ui://widget/probability-reader-v10.html'})
await rpc('resources/read',{uri:'ui://widget/probability-reader-v11.html'})
assert.equal((await rpc('tools/call',{name:tools[0].name,arguments:{}})).structuredContent.shelf,true)
const catalog=JSON.parse(assets('/books/catalog.json'))
assert.equal(catalog.length,4)
assert.equal(catalog.reduce((n,b)=>n+b.pages,0),72)
let maxBytes=0
for(const book of catalog){
 assert.equal(book.pages,book.toc.length)
 for(let page=1;page<=book.pages;page++){
   const response=await rpc('tools/call',{name:tools[1].name,arguments:{book:book.key,page}})
   assert(!response.isError,book.key+' '+page)
   assert.equal(response.structuredContent.book,book.key)
   assert.equal(response._meta.preview.page,page)
   assert.match(response._meta.preview.image,/^UklGR/)
   maxBytes=Math.max(maxBytes,Buffer.byteLength(JSON.stringify(response)))
 }
}
console.log('PASS: 4 synthetic PDFs, 72 page images and transcripts. Largest packet',maxBytes)
assert(maxBytes<260000)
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
 if(page===7)assert.match(result.content[0].text,/tile/i)
}
for(const page of [0,19,1.5,'1'])assert((await rpc('tools/call',{name:tools[1].name,arguments:{page}})).isError)
assert((await rpc('tools/call',{name:'delete',arguments:{}})).isError)
const widget=(await rpc('resources/read',{uri:tools[2]._meta.ui.resourceUri})).contents[0]
assert.equal(widget.text,doc)
assert.equal((await rpc('resources/read',{uri:'ui://widget/probability-reader-v1.html'})).contents[0].text,doc)
console.log('MCP tool discovery, 18 pages, validation, widget resource OK')
await import('./tests/knowledge.mjs')
if(process.argv.includes('--protocol'))process.exit(0)
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
 const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:1080,height:760}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(6000)
 await p.route('https://test.invalid/**',route=>{
   const path=new URL(route.request().url()).pathname
   if(path.startsWith('/pages/'))return route.fulfill({contentType:'application/json',body:assets(path)})
   return route.fulfill({contentType:'text/html',body:path==='/app'?widget.text:'<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"></body>'})
 })
 if(process.argv.includes('--controls')){await (await import('./tests/reader-controls.mjs')).controls(p,env);assert.deepEqual(errors,[])}
 else if(process.argv.includes('--shelf')){await (await import('./tests/shelf.mjs')).shelfTest(p,env);assert.deepEqual(errors,[]);process.exitCode=0}
 else{
 if(!process.argv.includes('--review')){
 for(const width of [390,820,1280]){
   await p.setViewportSize({width,height:850})
   await p.goto('https://test.invalid/app?page=1')
   for(let i=1;i<=18;i++){
     if(i>1)await p.locator('#num').selectOption(''+i)
     await p.locator('#select:enabled').waitFor()
     assert.equal(await p.locator('#num').inputValue(),''+i)
     assert(await p.locator('#content canvas').evaluate(c=>c.width>=1400&&c.height>1900))
     assert(await p.locator('header').evaluate(h=>h.scrollWidth<=h.clientWidth))
     if(i===7)assert.match(await p.locator('.textLayer').textContent(),/tile/i)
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
         if(['list_knowledge','list_documents','read_reader_ink','read_directory','get_organize_batch','get_organize_status'].includes(m.params.name))result={isError:true}
         else{
           if(m.params.name!=='read_probability_page')throw Error('Wrong page call')
           result=m.params.arguments.page===7?preview:{isError:true}
         }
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
   assert.equal(await f.locator('#ask').isVisible(),false)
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
     assert.equal(await f.locator('#ask').isVisible(),false)
     assert.match(await f.locator('#recent').textContent(),/未收藏/)
     assert.match(await f.locator('#feedback').textContent(),/暂不可用/)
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
   if(type==='reject'){
     await f.locator('#send').click()
     await p.waitForFunction(()=>calls.length===2)
     assert.equal(await p.evaluate(()=>calls[0][0].text===calls[1][0].text),true)
   }
   if(type==='image'){
     await f.locator('#pin').click()
     await f.locator('body[data-mode=pip]').waitFor()
     await f.locator('#pin').click()
     await f.locator('body[data-mode=fullscreen]').waitFor()
     for(let i=2;i<=6;i++){
       await f.locator('#select').click()
       const bounds=await f.locator('#scroll').boundingBox()
       await p.mouse.move(bounds.x+70,bounds.y+80)
       await p.mouse.down()
       await p.mouse.move(bounds.x+250,bounds.y+150,{steps:3})
       await p.mouse.up()
       await f.locator('#q').fill('测试提问 '+i)
       await f.locator('#send').click()
       await f.locator('#ask').waitFor({state:'hidden'})
     }
     assert.equal(await p.evaluate(()=>calls.length),6)
     assert.equal(await f.locator('#recent section').count(),5)
     assert.doesNotMatch(await f.locator('#recent').textContent(),/如何判断分母/)
     await f.getByText('忽略',{exact:true}).first().click()
     assert.equal(await f.locator('#recent section').count(),4)
     await f.getByText('存为知识点',{exact:true}).first().click()
     await f.locator('#recent').getByText(/尚未确认/).first().waitFor()
     assert.equal(await p.evaluate(()=>calls.length),6)
     console.log('PASS: 6 questions, 5 in memory, ignore, offline save stays unconfirmed')
   }
   console.log('Simulated host, touch + message:',type,'OK')
 }
 await p.route('**/pages/7.json',route=>route.abort())
 await p.goto('https://test.invalid/app?page=7')
 await p.locator('.fallback article').waitFor()
 assert.match(await p.locator('.fallback article').textContent(),/tile/i)
 assert.match(await p.locator('.fallback a').getAttribute('href'),/prob1.pdf#page=7/)
 await p.unroute('**/pages/7.json')
 await p.locator('.fallback button').click()
 await p.locator('#select:enabled').waitFor()
 console.log('Page unavailable -> transcript + PDF -> recover OK')
 }
 await (await import('./tests/review.mjs')).reviewTest(p,env)
 assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
