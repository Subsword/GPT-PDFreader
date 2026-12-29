import assert from 'node:assert/strict'
import {database} from './database.mjs'
import worker from '../dist/server/index.js'

// Exercise the real Worker and synthetic pages, without a model or network.
export async function reviewTest(p,env){
 const DB=database()
 let writes=0
 await p.route('https://test.invalid/api/reader',async route=>{
   const body=route.request().postData()
   if(JSON.parse(body).params.name==='save_knowledge')writes++
   const result=await worker.fetch(new Request(route.request().url(),{method:'POST',body,headers:{'oai-authenticated-user-id':'reviewer','content-type':'application/json'}}),{...env,DB})
   await route.fulfill({json:await result.json()})
 })
 await p.setViewportSize({width:1200,height:800})
 await p.goto('https://test.invalid/app?page=7')
 await p.locator('#select:enabled').waitFor()
 await p.evaluate(async()=>{
   const call=async(name,args={})=>(await (await fetch('/api/reader',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:args}})})).json()).result
   const d=(await call('list_documents')).structuredContent.documents[0]
   const id=[d.key,d.edition,d.fingerprint.slice(0,16),7,1000,1600,8200,2200,'12345678901234567890'].join('-')
   await call('save_knowledge',{confirmed:true,question_id:id,question:'分母是什么？',answer:'$$\\frac{P(AB)}{P(B)}$$\n\n|条件|分母|\n|---|---|\n|B|P(B)|\n\n<img src=x onerror=alert(1)>',title:'分母',tags:['条件']})
 })
 await p.reload()
 await p.locator('#num').selectOption('15')
 await p.locator('#select:enabled').waitFor()
 await p.locator('#more').click()
 await p.locator('#scroll').evaluate(s=>{s.scrollTop=344;s.scrollLeft=25})
 const before=await p.locator('#scroll').evaluate(s=>[s.scrollLeft,s.scrollTop])
 // The list already contains the matching entry before the debounced search.
 // Wait for its response so a stale search cannot race the later undo action.
 const searched=p.waitForResponse(res=>{
   if(!res.url().endsWith('/api/reader'))return false
   const {params}=res.request().postDataJSON()
   return params?.name==='list_knowledge'&&params.arguments?.query==='分母'
 })
 await p.locator('#search').fill('分母')
 await searched
 await p.locator('#notes .entry').click()
 await p.locator('#thread img').waitFor()
 assert.equal(await p.locator('#num').inputValue(),'15') // Opening the review is now non-navigational.
 assert.equal(await p.locator('#thread mfrac').count(),1)
 assert.equal(await p.locator('#thread img').count(),1)
 assert.equal(await p.locator('#thread table').count(),1)
 await p.locator('#locate').click()
 await p.locator('#anchor').waitFor({state:'visible'})
 assert.equal(await p.locator('#num').inputValue(),'7')
 await p.locator('#returnMark').click()
 await p.locator('#select:enabled').waitFor()
 assert.deepEqual(await p.locator('#scroll').evaluate(s=>[s.scrollLeft,s.scrollTop]),before)
 assert.equal(await p.locator('#scale').innerText(),'120%')
 assert.equal(writes,1)
 await p.locator('#notes .entry').click()
 await p.locator('#manage').click()
 await p.locator('#star').click()
 await p.locator('#notes summary').filter({hasText:'置顶'}).waitFor({state:'attached'})
 await p.locator('#manage').click()
 await p.locator('#remove').click()
 await p.getByText('撤销',{exact:true}).click()
 await p.locator('#notes .entry').waitFor()
 await p.setViewportSize({width:390,height:700})
 await p.locator('aside').waitFor({state:'hidden'})
 await p.locator('#toggle').click()
 await p.locator('#notes .entry').click()
 await p.locator('#review[open]').waitFor()
 assert.match(await p.locator('#meta').textContent(),/条件 ·/)
 await p.locator('#dismiss').click()
 await p.locator('#select:enabled').waitFor()
 DB.close()
 console.log('PASS: synthetic page 15 -> 7, original screenshot, formula, table, return to zoom/scroll, pin, undo, narrow drawer')
}
