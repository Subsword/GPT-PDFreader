import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {database} from './database.mjs'
import {readFileSync} from 'node:fs'

export async function shelfTest(p,env){
 const DB=database(),objects=new Map()
 const BUCKET={put:(key,value)=>objects.set(key,value),get:key=>new Response(objects.get(key))}
 const request=async(body,owner='reader',url='https://test.invalid/mcp')=>worker.fetch(new Request(url,{method:'POST',body,
   headers:{'oai-authenticated-user-id':owner,'Content-Type':'application/json','Origin':'https://test.invalid'}}),{...env,DB,BUCKET})
 let interrupted=false
 await p.route('https://test.invalid/api/reader',async route=>{
   const body=route.request().postData()
   const {params}=JSON.parse(body)
   if(!interrupted&&params.name==='pdf_import'&&params.arguments.index===2){
     interrupted=true
     return route.fulfill({status:503,body:'offline'})
   }
   const res=await request(body,'reader',route.request().url())
   const json=await res.json()
   await route.fulfill({json})
 })
 const other=async(name,args={})=>(await (await request(JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),'other')).json()).result
 await p.setViewportSize({width:1200,height:800})
 await p.goto('https://test.invalid/app')
 await p.locator('#categories .categoryTile').nth(2).waitFor()
 await p.screenshot({path:'outputs/shelf-desktop.png'})
 await p.getByText('数字电路与设计',{exact:true}).click()
 assert.equal(await p.locator('.volume').count(),1)
 await p.getByText('Demo Logic',{exact:false}).click()
 await p.locator('#select:enabled').waitFor()
 assert.equal(await p.locator('#num option').count(),18)
 await p.locator('#num').selectOption('18')
 await p.locator('#select:enabled').waitFor()
 await p.locator('#home').click()
 await p.locator('#findBook').fill('Demo Physics')
 await p.locator('#books .volume').first().click()
 await p.locator('#select:enabled').waitFor()
 assert.equal(await p.locator('#num option').count(),18)
 await p.locator('#home').click()
 await p.locator('#resume .volume').last().click()
 await p.locator('#select:enabled').waitFor()
 assert.equal(await p.locator('#num').inputValue(),'18')
 await p.locator('#home').click()
 await p.locator('#createCategory').click()
 await p.locator('#categoryName').fill('文件导入测试')
 await p.locator('#confirmCategory').click()
 await p.locator('#addPDF').click()
 await p.locator('#pdfFile').setInputFiles('dist/client/notes.pdf')
 await p.locator('#startImport').click()
 await p.locator('#startImport:enabled').waitFor({timeout:30000})
 const status=()=>p.locator('#importStatus').textContent()
 assert(interrupted,await status())
 assert.equal([...objects.keys()].filter(k=>/\/\d+$/.test(k)).length,2)
 assert([...objects.keys()].some(k=>k.endsWith('/filename')),'original upload filename should survive resume')
 await p.locator('#startImport').click()
 await p.locator('#startImport:enabled').waitFor({state:'attached',timeout:60000})
 assert.equal(await p.locator('#importDialog').isVisible(),false,await status())
 await p.locator('#select:enabled').waitFor()
 assert.equal(await p.locator('#num option').count(),18)
 await p.locator('#num').selectOption('7')
 await p.locator('#select:enabled').waitFor()
 assert.match(await p.locator('.textLayer').textContent(),/tile/i)
 const id=DB.prepare('SELECT id FROM library WHERE owner=?').bind('reader').first().id
 const res=await worker.fetch(new Request('https://test.invalid/original/'+id+'.pdf',{headers:{'oai-authenticated-user-id':'reader'}}),{...env,DB,BUCKET})
 assert.deepEqual(Buffer.from(await res.arrayBuffer()),readFileSync('dist/client/notes.pdf'))
 assert.equal((await other('list_documents')).structuredContent.documents.length,4)
 assert.equal((await other('read_probability_page',{book:id,page:1})).isError,true)
 await p.setViewportSize({width:390,height:730})
 await p.reload()
 await p.getByText('文件导入测试',{exact:true}).waitFor()
 assert(await p.locator('#shelf').evaluate(s=>s.scrollWidth<=s.clientWidth))
 await p.screenshot({path:'outputs/shelf-mobile.png'})
 DB.close()
 console.log('PASS: switching, last page, category, interrupted PDF upload, resume, readback, isolation, narrow bookshelf')
}
