// Development only: adapt the archived Worker to Node's HTTP API using the
// synthetic demo build. Never serve the source tree or accept deployment data.
import {database} from '../tests/database.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const fromRoot = (...parts) => resolve(root, ...parts)
const allowPage = /^\/pages\/(?:[1-9]|1[0-8])\.json$/
const headers = {
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN',
  'Permissions-Policy':'camera=(),microphone=(),geolocation=()',
}
const frameCsp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
const hostCsp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
const uiFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/host.js', ['host.js', 'text/javascript; charset=utf-8']],
  ['/host.css', ['host.css', 'text/css; charset=utf-8']],
])
// In-memory store for this synthetic session only. No real buckets, user data or disk writes.
const fakeObjects=new Map()
let fakeVersion=0
const fakeBucket={
 async get(k){const o=fakeObjects.get(k);if(!o)return null
  return {etag:o.etag,body:o.body,json:()=>new Response(o.body).json(),text:()=>new Response(o.body).text(),arrayBuffer:()=>new Response(o.body).arrayBuffer()}},
 async put(k,body,{onlyIf}={}){if(!k.startsWith('ink/v1/synthetic-demo/'))throw Error('Synthetic notes only')
  if(onlyIf?.etagMatches&&fakeObjects.get(k)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch&&fakeObjects.has(k))return null
  const obj={etag:String(++fakeVersion),body};fakeObjects.set(k,obj);return obj},
 async delete(keys){for(const k of [keys].flat())fakeObjects.delete(k)}
}
const annotated=/^\/annotated\/(?:prob1|prob2|logic1|phys1)\.pdf$/
const assetEnv = {DB:database(),BUCKET:fakeBucket,ASSETS:{async fetch(req){
  const path = new URL(req.url).pathname
  if (!(path === '/notes.pdf' || allowPage.test(path) || /^\/books\/(prob2|logic1|phys1)\/(?:([1-9]|1[0-8])\.bin|original\.pdf)$/.test(path))) return new Response(null,{status:404})
  try {
    const bytes = await readFile(fromRoot('dist/client',path.slice(1)))
    return new Response(req.method === 'HEAD' ? null : bytes, {
      headers:{'Content-Type': path.endsWith('.pdf')?'application/pdf':'application/json; charset=utf-8'},
    })
  } catch {return new Response(null,{status:404})}
}}}

async function route(req, res, worker, port){
  const method = req.method || 'GET'
  const authority = req.headers.host
  const send = (code, body='', extra={}) => {
    res.writeHead(code, {...headers,...extra})
    res.end(method === 'HEAD' ? undefined : body)
  }
  // No cross-origin callers, DNS-rebinding hostnames or non-loopback bindings.
  if (![`127.0.0.1:${port}`,`localhost:${port}`].includes(authority)) return send(403)
  const origin = 'http://' + authority
  if (req.headers.origin && req.headers.origin !== origin) return send(403)
  const url = new URL(req.url, origin)
  if (url.origin !== origin) return send(403)
  if (uiFiles.has(url.pathname)) {
    if (!['GET','HEAD'].includes(method)) return send(405,'',{Allow:'GET, HEAD'})
    const [name,type] = uiFiles.get(url.pathname)
    return send(200,await readFile(fromRoot('demo',name)),{'Content-Type':type,'Content-Security-Policy':hostCsp})
  }
  if (url.pathname === '/favicon.ico') return send(204)
  const widget = url.pathname === '/widget'
  const rpc = url.pathname === '/mcp' || url.pathname === '/api/reader'
  if (!widget && !rpc && !annotated.test(url.pathname) && url.pathname !== '/notes.pdf' && !allowPage.test(url.pathname) &&
      !/^\/page\/(?:[1-9]|1[0-8])\.webp$/.test(url.pathname)) return send(404,'Not found')
  if (rpc ? method !== 'POST' : !['GET','HEAD'].includes(method)) return send(405,'',{Allow:rpc?'POST':'GET, HEAD'})
  let body
  if (rpc) {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return send(415)
    const chunks=[]; let size=0
    for await (const chunk of req) {
      size+=chunk.length
      if(size>80*1024) return send(413,'RPC body is too large')
      chunks.push(chunk)
    }
    body=Buffer.concat(chunks)
  }
  // /widget is the Worker's own rendered HTML, not a duplicate frontend.
  if (widget) url.pathname='/'
  const response = await worker.fetch(new Request(url, {
    method,headers:{'oai-authenticated-user-id':'synthetic-demo',...(body?{'Content-Type':'application/json'}:{})},...(body?{body}:{}),
  }),assetEnv)
  return send(response.status,Buffer.from(await response.arrayBuffer()),{
    ...Object.fromEntries(response.headers),...(widget?{'Content-Security-Policy':frameCsp}:{}),
  })
}

export async function startDemo({port=4173}={}) {
  let worker
  try {
    const mark=JSON.parse(await readFile(fromRoot('dist/demo-fixture.json'),'utf8'))
    if(mark.schema!==1 || mark.synthetic!==true || mark.pages!==18) throw Error('Unexpected fixture marker')
    ;({default:worker}=await import(pathToFileURL(fromRoot('dist/server/index.js')).href))
  } catch (e) {
    throw Error('Synthetic demo build missing or invalid. Run npm run build:demo first. '+e.message)
  }
  if(!Number.isInteger(port)||port<0||port>65535) throw Error('Invalid loopback port')
  const server=createServer((req,res)=>{
    route(req,res,worker,server.address()?.port).catch(()=>{
      if(!res.headersSent){res.writeHead(500,headers);res.end('Local demo error')}
      else res.destroy()
    })
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolve()})
  })
  return server
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args=process.argv.slice(2)
    if(args.length && (args.length!==2 || args[0]!=='--port')) throw Error('Usage: node demo/server.mjs [--port 4173]')
    const raw=args[1]??process.env.PORT??'4173'
    if(!/^\d+$/.test(raw)) throw Error('Port must be an integer')
    const server=await startDemo({port:Number(raw)})
    console.log('Local synthetic demo: http://127.0.0.1:'+server.address().port+'/  (Ctrl+C to stop)')
  } catch(e) {console.error(e.message);process.exitCode=1}
}