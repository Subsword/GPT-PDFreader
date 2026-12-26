import {knowledgeTools,knowledge} from './knowledge.mjs'
const book=BOOK
const pages=PAGE_TEXT
const html=WIDGET_HTML
const uri='ui://widget/probability-reader-v11.html'
const legacy=['ui://widget/probability-reader-v10.html','ui://widget/probability-reader-v1.html','ui://widget/probability-reader-v2.html','ui://widget/probability-reader-v3.html','ui://widget/probability-reader-v5.html','ui://widget/probability-reader-v6.html','ui://widget/probability-reader-v8.html','ui://widget/probability-reader-v9.html']
const resource={uri,name:'probability-reader',title:'事件与条件概率',mimeType:'text/html;profile=mcp-app'}
const caps={tools:{},resources:{}}
const identity={name:'probability-reader',version:'11.0.0'}
const inputSchema={type:'object',properties:{page:{type:'integer',minimum:1,maximum:book.pages,description:'页码，默认第 7 页（条件概率）'}},additionalProperties:false}
const annotations={readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true}
const display={ui:{resourceUri:uri},'openai/outputTemplate':uri,'openai/toolInvocation/invoking':'正在打开笔记','openai/toolInvocation/invoked':'互动阅读器'}
const tools=[
 {name:'open_probability_reader',title:'在对话中打开笔记',description:'打开或浏览《事件与条件概率》请使用此工具。直接在当前对话显示互动阅读器，支持翻页、缩放、圈选提问和知识库回顾。1 至 18 页，默认第 7 页。无需跳转网页或另行登录。',inputSchema,annotations,_meta:display},
 {name:'read_probability_page',title:'读取笔记内容',description:'供阅读器内部翻页和回答笔记问题使用。需要向用户展示页面时请调用 open_probability_reader。',inputSchema,annotations,_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true}},
 {name:'interactive_probability_reader',title:'打开互动阅读器',description:'在当前对话里显示可操作的笔记页面，支持圈选和知识库回顾。',inputSchema,annotations,_meta:display}
]
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=message=>({isError:true,content:[{type:'text',text:message}]})
const text=(page)=>'《事件与条件概率》第 '+page+' 页（共 18 页）\n'+pages[page-1]
async function call(params,env,url,owner){
 const args=params.arguments??{}
 if(knowledgeTools.some(t=>t.name===params.name))return knowledge(params.name,args,env.DB,owner,[book])
 if(!tools.some(t=>t.name===params.name))return fail('仅支持打开本册和读取指定页。')
 if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>k!=='page'))return fail('仅支持 page 参数。')
 const page=args.page===undefined?7:args.page
 if(!Number.isInteger(page)||page<1||page>book.pages)return fail('请指定 1 至 18 的整数页码。')
 try{
   const asset=await env.ASSETS.fetch(new Request(new URL('/pages/'+page+'.json',url)))
   if(!asset.ok)return fail('暂时无法读取本页。')
   const preview=await asset.json()
   if(preview.page!==page||!preview.image)return fail('本页数据异常。')
   const reading=params.name==='read_probability_page'
   return {_meta:{preview},structuredContent:{page,total:book.pages,title:'事件与条件概率'},
     content:[{type:'text',text:reading?text(page):'《事件与条件概率》第 '+page+' 页，共 18 页。在对话内使用上方的翻页、缩放和圈选工具。'}]}
 }catch{return fail('读取笔记失败，请重新加载本页。')}
}
export default {async fetch(req,env){
 const url=new URL(req.url)
 if(url.pathname!=='/mcp'){
   if(['GET','HEAD'].includes(req.method)){
     if(url.pathname==='/')return new Response(req.method==='GET'?html:null,{headers:{'Content-Type':'text/html; charset=utf-8'}})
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
 switch(rpc.method){
 case 'server/discover':return out({supportedVersions:['2026-07-28'],capabilities:caps,serverInfo:identity})
 case 'initialize':return out({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:caps,serverInfo:identity})
 case 'notifications/initialized':case 'notifications/cancelled':return new Response(null,{status:202})
 case 'ping':return out({})
 case 'tools/list':return cached({tools:[...tools,...knowledgeTools]})
 case 'tools/call':return out(await call(params,env,url,req.headers.get('oai-authenticated-user-id')))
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

