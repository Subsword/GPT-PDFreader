import { readFileSync as read, writeFileSync as write, mkdirSync, copyFileSync, existsSync, readdirSync, unlinkSync, realpathSync } from 'node:fs'
import { join, resolve, relative, isAbsolute, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { gzipSync, deflateRawSync } from 'node:zlib'
import { build } from 'esbuild'
import { generateDemoAssets } from './scripts/generate-demo-assets.mjs'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const arg=process.argv.slice(2)
if(arg.length>1||(arg.length&&!['--demo','--private'].includes(arg[0])))throw Error('Usage: node build.mjs [--demo|--private]')
const demo=arg[0]!=='--private', out=resolve(demo?'dist':'dist-private'), client=join(out,'client'), server=join(out,'server')
const json=p=>JSON.parse(read(p,'utf8').replace(/^\uFEFF/,''))
function checkPrivateConfig(){
  if(!process.env.BOOK_ASSET_DIR?.trim()||!process.env.SITE_URL?.trim())
    throw Error('Private build requires BOOK_ASSET_DIR (library.json, docs/1.json, docs/1.pdf) and SITE_URL (authorized private HTTPS origin). No defaults.')
  const root=resolve(process.env.BOOK_ASSET_DIR.trim()),url=new URL(process.env.SITE_URL.trim())
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')
    throw Error('SITE_URL must be an HTTPS origin with no credentials, path, query or fragment.')
  const doc=json(join(root,'library.json')).find(d=>d.id===1),texts=json(join(root,'docs','1.json'))
  if(!doc||typeof doc.title!=='string'||doc.pages!==18||!Array.isArray(doc.toc)||!Array.isArray(texts)||texts.length!==18||!texts.every(t=>typeof t==='string'))
    throw Error('The primary fixture requires book 1, 18 pages, title, toc and an 18-element transcript array.')
  return {pdf:join(root,'docs','1.pdf'),doc,texts,site:url.origin}
}
const cfg=demo?null:checkPrivateConfig()
const marker=join(out,'demo-fixture.json'),sentinel=join(out,'.synthetic-build')
if(demo&&existsSync(out)&&readdirSync(out).length&&!existsSync(sentinel)&&!(existsSync(marker)&&json(marker).synthetic===true))
  throw Error('Refusing to mix the synthetic demo into an existing unmarked dist/. Move or back up that directory first.')
mkdirSync(out,{recursive:true})
if(demo){write(sentinel,'synthetic demo build only\n');if(existsSync(marker))unlinkSync(marker)}
for(const dir of [client,server])mkdirSync(dir,{recursive:true})
let doc,texts,site
if(demo){
  ;({doc,texts}=await generateDemoAssets(client))
  // A deliberately non-routable, *different* origin keeps embedded demos on the real bridge.
  site='https://example.invalid'
}else{
  ;({doc,texts,site}=cfg)
  copyFileSync(cfg.pdf,join(client,'notes.pdf'))
  execFileSync(process.env.PYTHON||'python',['render_pages.py','--client-dir',client],{stdio:'inherit'})
}
// Keep the archived runtime imports intact and bundle only reviewed local assets.
Object.assign(doc,{key:'prob1',edition:'v1',subject:'概率论',fingerprint:createHash('sha256').update(read(join(client,'notes.pdf'))).digest('hex')})
if(demo)doc.toc[6][0]='条件概率'
mkdirSync('outputs',{recursive:true})
const localOnly={name:'local-reader-inputs',setup(b){
  b.onResolve({filter:/^\.\.\/probability-notes\/dist\/client\/art\.js$/},()=>({path:resolve('scripts/reader-icons.mjs')}))
  b.onLoad({filter:/.*/,namespace:'file'},({path})=>{
    const rel=relative(realpathSync('.'),realpathSync(path))
    if(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel))
      throw Error('Widget imports must resolve inside this checkout.')
  })
}}
const catalog=[{...doc,module:1}]
if(demo){
  for(const [key,title,subject,module] of [['prob2','Demo Probability','概率论',2],['logic1','Demo Logic','数字电路与设计',1],['phys1','Demo Physics','大学物理',1]]){
    const dir=join(client,'books',key)
    const {doc:fixture}=await generateDemoAssets(dir,catalog.length)
    const pdf=read(join(dir,'notes.pdf'))
    write(join(dir,'original.pdf'),pdf)
    catalog.push({...fixture,key,subject,title,module,edition:'v1',fingerprint:createHash('sha256').update(pdf).digest('hex')})
    for(let page=1;page<=fixture.pages;page++){
      const {image,...layout}=json(join(dir,'pages',page+'.json'))
      const metadata=gzipSync(JSON.stringify(layout)),length=Buffer.alloc(4)
      length.writeUInt32LE(metadata.length)
      write(join(dir,page+'.bin'),Buffer.concat([length,metadata,Buffer.from(image,'base64')]))
    }
  }
}
mkdirSync(join(client,'books'),{recursive:true})
write(join(client,'books/catalog.json'),JSON.stringify(catalog))
const importer=await build({entryPoints:['pdf-import.js'],bundle:true,format:'iife',write:false,minify:true,
  define:{'import.meta.url':'"https://invalid.local/"'},target:'es2022',platform:'browser'})
const bytes=gzipSync(importer.outputFiles[0].contents,{level:9})
const count=Math.ceil(bytes.length/110000)
mkdirSync(join(client,'import'),{recursive:true})
for(let j=0;j<count;j++)write(join(client,'import',j+'.bin'),bytes.subarray(j*110000,(j+1)*110000))
copyFileSync('node_modules/pdfjs-dist/LICENSE',join(client,'import/LICENSE.txt'))
const styles=await build({entryPoints:['widget.css','ink.css','directory.css'],outdir:'dist',minify:true,write:false,charset:'utf8'})
const css=styles.outputFiles.map(f=>f.text).join('')
const markup=read('widget.html','utf8').replace('<!-- ORGANIZE -->',()=>read('organize.html','utf8')).replace('<!-- DIRECTORY -->',()=>read('directory.html','utf8')).replace('<!-- INK -->',()=>read('ink.html','utf8'))
const start=markup.indexOf('<dialog'),end=markup.indexOf('<script>/* JS */')
if(start<0||end<=start)throw Error('Missing UI shell')
const ids=[...markup.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
if(new Set(ids).size!==ids.length)throw Error('Duplicate UI control id')

const built=await build({
  plugins:[localOnly],
  entryPoints:['widget.js'],define:{PANEL_HTML:JSON.stringify(markup.slice(start,end)),PANEL_CSS:JSON.stringify(css),BOOK:JSON.stringify(doc),SITE:JSON.stringify(site),BOOKS:JSON.stringify(catalog.map(({toc,...b})=>b)),FALLBACK:JSON.stringify(texts[6]),COMPONENT_PARTS:String(count),COMPONENT_HASH:JSON.stringify(createHash('sha256').update(bytes).digest('hex'))},
  charset:'utf8',bundle:true,write:false,platform:'browser',format:'iife',target:['chrome90','safari15'],minify:true
})
// Base85 fits more of the compressed reader into the host's inline HTML
// budget. Avoid quotes, backslashes and HTML tag delimiters in the alphabet.
const alphabet=Array.from({length:94},(_,i)=>String.fromCharCode(i+33))
 .filter(c=>!["'",'"','\\','<','>','`','$','&','/'].includes(c)).join('')
const raw=deflateRawSync(built.outputFiles[0].contents,{level:9})
let encoded=''
for(let i=0;i<raw.length;i+=4){
 let word=0,group=''
 for(let j=0;j<4;j++)word=word*256+(raw[i+j]||0)
 for(let j=0;j<5;j++){group=alphabet[word%85]+group;word=Math.floor(word/85)}
 encoded+=group
}
const bootstrap=await build({entryPoints:['bootstrap.js'],define:{READER:JSON.stringify(encoded),ALPHABET:JSON.stringify(alphabet),BYTES:String(raw.length)},bundle:true,minify:true,write:false,platform:'browser',target:['chrome90','safari15']})
const page=markup.slice(0,start)+markup.slice(end)
  .replace('/* JS */',()=>bootstrap.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
if(Buffer.byteLength(page)>90000)throw Error('Keep the MCP HTML within 90,000 bytes')
write(join(client,'index.html'),page)
const worker=await build({entryPoints:['worker.mjs'],bundle:true,write:false,platform:'neutral',format:'esm',
  mainFields:['module','main'],conditions:['import'],minify:true,charset:'utf8',target:'es2022',
  define:{COMPONENT_PARTS:String(count),CATALOG:JSON.stringify(catalog),PAGE_TEXT:JSON.stringify(texts),WIDGET_HTML:JSON.stringify(page),BOOK:JSON.stringify(doc)}})
write(join(server,'index.js'),worker.outputFiles[0].contents)
if(demo)write(marker,JSON.stringify({schema:1,synthetic:true,pages:18})+'\n')
console.log('Built '+(demo?'synthetic demo → dist/':'private reader → dist-private/ (not deployed)')+'; '+doc.pages+' pages, widget '+Buffer.byteLength(page)+' bytes.')
