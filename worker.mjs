import {bulkTools,bulk} from './bulk.mjs'
import {organizeTools,organize} from './organize.mjs'
import {directoryTools,directory} from './directory.mjs'
import {recentReading,saveReading} from './reading.mjs'
import {inkTools,inkCall,notesResponse} from './ink-store.mjs'
import {libraryTools,libraryCall,catalog,loadPage,original} from './library.mjs'
import {knowledgeTools,knowledge} from './knowledge.mjs'
const book=BOOK
const pages=PAGE_TEXT
const html=WIDGET_HTML
const uri='ui://widget/probability-reader-v19-9-2.html'
const legacy=['ui://widget/probability-reader-v19-9-1.html','ui://widget/probability-reader-v19-9.html','ui://widget/probability-reader-v19-8.html','ui://widget/probability-reader-v19-7.html','ui://widget/probability-reader-v19-6-1-r5.html','ui://widget/probability-reader-v19-6-1-r4.html','ui://widget/probability-reader-v19-6-1-r3.html','ui://widget/probability-reader-v19-6-1-r2.html','ui://widget/probability-reader-v19-6-1-r1.html','ui://widget/probability-reader-v19-6-1.html','ui://widget/probability-reader-v19-6.html','ui://widget/probability-reader-v19-2-2.html','ui://widget/probability-reader-v19-2-1.html','ui://widget/probability-reader-v19-2.html','ui://widget/probability-reader-v17-1.html','ui://widget/probability-reader-v17.html','ui://widget/probability-reader-v16.html','ui://widget/probability-reader-v15-5.html','ui://widget/probability-reader-v15-1.html','ui://widget/probability-reader-v15.html','ui://widget/probability-reader-v14.html','ui://widget/probability-reader-v13.html','ui://widget/probability-reader-v12.html','ui://widget/probability-reader-v11.html','ui://widget/probability-reader-v10.html','ui://widget/probability-reader-v1.html','ui://widget/probability-reader-v2.html','ui://widget/probability-reader-v3.html','ui://widget/probability-reader-v5.html','ui://widget/probability-reader-v6.html','ui://widget/probability-reader-v8.html','ui://widget/probability-reader-v9.html']
const resource={uri,name:'probability-reader',title:'PDF阅读器 · 我的书架',mimeType:'text/html;profile=mcp-app'}
const caps={tools:{},resources:{}}
const identity={name:'probability-reader',title:'PDF阅读器',version:'19.9.2'}
const inputSchema={type:'object',properties:{book:{type:'string',description:'书目标识，请先用 list_documents 查询用户书架。'},page:{type:'integer',minimum:1,description:'指定页码。多本书时请同时指定书目标识。'}},additionalProperties:false}
const annotations={readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true}
const display={ui:{resourceUri:uri},'openai/outputTemplate':uri,'openai/toolInvocation/invoking':'正在打开笔记','openai/toolInvocation/invoked':'PDF阅读器'}
const tools=[
 {name:'open_probability_reader',title:'在对话中打开 PDF阅读器',description:'在 ChatGPT 对话里打开我的PDF 书架。用户说打开阅读器、书架或添加 PDF 时不传任何参数。若指定某本 PDF，先查 list_documents，再传 book 和可选页码。支持固定阅读、圈选、知识库。',inputSchema,annotations,_meta:display},
 {name:'read_probability_page',title:'读取笔记内容',description:'供阅读器内部翻页和回答笔记问题使用。需要向用户展示页面时请调用 open_probability_reader。',inputSchema,annotations,_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true}},
 {name:'interactive_probability_reader',title:'打开 PDF阅读器',description:'打开书架请不传参数。指定资料时传 book，支持翻页、圈选和知识库回顾。',inputSchema,annotations,_meta:display}
]
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=message=>({isError:true,content:[{type:'text',text:message}]})
async function call(params,env,url,owner,execution){
 const args=params.arguments??{},name=params.name
 if(inkTools.some(t=>t.name===name))return inkCall(name,args,env,owner,url)
 if(libraryTools.some(t=>t.name===name))return libraryCall(name,args,env,owner,url)
 const shelf=(name==='get_organize_status'&&args.pulse===true||name==='read_directory'&&args.stampOnly===true)?{items:[]}:await catalog(env,owner)
 if(name==='save_preference'&&args.key==='reading'){
   if(shelf.offline)return fail('书架暂不可用')
   try{return {structuredContent:await saveReading(env.DB,owner,shelf.items,args),content:[{type:'text',text:'已保存阅读进度'}]}}
   catch{return fail('阅读进度暂未同步')}
 }
 if(organizeTools.some(t=>t.name===name)){
   try{
     const data=await organize(name,args,env.DB,owner,shelf.items,execution)
     return {structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]}
   }catch(e){return fail(e.message)}
 }
 if(directoryTools.some(t=>t.name===name)||bulkTools.some(t=>t.name===name)){
   try{
     const data=await (bulkTools.some(t=>t.name===name)?bulk:directory)(name,args,env.DB,owner,shelf.items)
     return {structuredContent:data,content:[{type:'text',text:'知识目录'}]}
   }catch(e){return fail(e.message)}
 }
 if(knowledgeTools.some(t=>t.name===name)){
   if(name==='list_documents'&&owner&&!Object.keys(args).length){
     const documents=shelf.items.map(({toc,parts,generation,...b})=>b)
     const value={documents,subjects:shelf.subjects,offline:!!shelf.offline}
     const recent=shelf.offline?[]:await recentReading(env.DB,owner,shelf.items).catch(()=>[])
     return {_meta:{deleted:shelf.deleted||[],recent},structuredContent:value,content:[{type:'text',text:JSON.stringify(documents.map(({title,key,subject,module,pages,alternate})=>({title,key,subject,module,pages,alternate})))}]}
   }
   return knowledge(name,args,env.DB,owner,shelf.items)
 }
 if(!tools.some(t=>t.name===name))return fail('未知工具。')
 if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['page','book'].includes(k)))return fail('仅支持 book 和 page。')
 const reading=name==='read_probability_page'
 if(!reading&&!Object.keys(args).length)return {structuredContent:{shelf:true},content:[{type:'text',text:'已在对话内打开书架。选择大类和笔记即可阅读。'}]}
 const key=args.book??book?.key??(shelf.items.length===1?shelf.items[0].key:null)
 if(!key)return fail(shelf.offline?'书架暂不可用，请稍后重试。':shelf.items.length?'请先从书架选择一本 PDF。':'请先在书架添加大类并导入 PDF。')
 const selected=shelf.items.find(d=>d.key===key)
 if(!selected)return fail('未找到该书，请在书架中重新选择。')
 const page=args.page===undefined?(!args.book&&book?7:1):args.page
 if(!Number.isInteger(page)||page<1||page>selected.pages)return fail('请指定 1 至 '+selected.pages+' 的整数页码。')
 try{
   const preview=await loadPage(env,url,owner,selected,page)
   if(preview.page!==page||!preview.image)return fail('本页数据异常。')
   const {toc,generation,...brief}=selected
   const ref='《'+selected.title+'》第 '+page+' 页，共 '+selected.pages+' 页。'
   return {_meta:{preview,book:brief},structuredContent:{page,book:selected.key,total:selected.pages,title:selected.title},
     content:[{type:'text',text:ref+(reading?'\\n'+(selected.key==='prob1'?pages[page-1]:preview.spans.map(s=>s[4]).join(' ')):'使用上方的翻页、缩放和圈选工具。')}]}
 }catch{return fail('读取笔记失败，请重新加载本页。')}
}
export default {async fetch(req,env,execution){
 const url=new URL(req.url)
 const web=url.pathname==='/api/reader'
 if(web){
   if(!req.headers.get('oai-authenticated-user-id'))return json({error:'login'},401)
   const origin=req.headers.get('Origin')
   if((origin&&origin!==url.origin)||!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))return json({error:'origin'},403)
 }
 if(!web&&url.pathname!=='/mcp'){
   if(['GET','HEAD'].includes(req.method)){
     if(url.pathname.startsWith('/annotated/')){
       const owner=req.headers.get('oai-authenticated-user-id')
       if(!owner)return new Response(null,{status:403})
       const book=(await catalog(env,owner)).items.find(b=>url.pathname==='/annotated/'+b.key+'.pdf')
       return notesResponse(env,owner,book,req.method==='HEAD')
     }
     if(url.pathname.startsWith('/original/')){
       const owner=req.headers.get('oai-authenticated-user-id')
       if(!owner)return new Response(null,{status:403})
       const d=(await catalog(env,owner)).items.find(b=>url.pathname==='/original/'+b.key+'.pdf')
       if(d)return original(env,url,owner,d)
     }
     if(url.pathname==='/')return new Response(req.method==='GET'?html:null,{headers:{'Content-Type':'text/html; charset=utf-8'}})
     if(!book)return new Response(null,{status:404})
     const match=/^\/page\/([1-9]|1[0-8])\.webp$/.exec(url.pathname)
     if(match){
       const asset=await env.ASSETS.fetch(new Request(new URL('/pages/'+match[1]+'.json',url)))
       if(!asset.ok)return new Response(null,{status:404})
       const data=await asset.json()
       const bytes=Uint8Array.from(atob(data.image),c=>c.charCodeAt(0))
       return new Response(req.method==='HEAD'?null:bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}})
     }
     if(url.pathname==='/notes.pdf'||/^\/pages\/(?:[1-9]|1[0-8])\.json$/.test(url.pathname))return env.ASSETS.fetch(req)
   }
   return new Response(null,{status:404})
 }
 if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}})
 let rpc
 try{rpc=await req.json()}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}},400)}
 const id=rpc?.id??null
 // MCP 2026-07-28 requires a discriminator even on a successful resources/read.
 const out=result=>json({jsonrpc:'2.0',id,result:{resultType:'complete',...result}})
 const cached=result=>out({ttlMs:30000,cacheScope:'private',...result})
 const err=(code,message)=>json({jsonrpc:'2.0',id,error:{code,message}})
 if(!rpc||rpc.jsonrpc!=='2.0'||typeof rpc.method!=='string')return err(-32600,'Invalid request')
 const params=rpc.params||{}
 if(web&&rpc.method!=='tools/call')return err(-32601,'Method not found')
 switch(rpc.method){
 case 'server/discover':return out({supportedVersions:['2026-07-28'],capabilities:caps,serverInfo:identity})
 case 'initialize':return out({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:caps,serverInfo:identity})
 case 'notifications/initialized':case 'notifications/cancelled':return new Response(null,{status:202})
 case 'ping':return out({})
 case 'tools/list':return cached({tools:[...tools,...knowledgeTools,...libraryTools,...inkTools,...directoryTools,...organizeTools,...bulkTools]})
 case 'tools/call':return out(await call(params,env,url,req.headers.get('oai-authenticated-user-id'),execution))
 case 'resources/list':return cached({resources:[resource]})
 case 'resources/templates/list':return cached({resourceTemplates:[]})
 case 'resources/read':{
   if(params.uri!==uri&&!legacy.includes(params.uri)){
     console.warn('Unknown widget resource')
     return err(-32602,'Unknown resource')
   }
   // Previously issued cards still request their original URI.
   const mimeType=resource.mimeType
   return cached({contents:[{uri:params.uri,mimeType,text:html,_meta:{ui:{prefersBorder:true}}}]})
 }
 default:return err(-32601,'Method not found')
 }
}}

