import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,deflateRawSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
// No demo inputs or environment-dependent books in this build.
const read=f=>readFileSync(f,'utf8')
if(JSON.parse(read('package.json')).name!=='pdf-reader-personal')throw Error('Use the exported starter')
const imp=await build({entryPoints:['pdf-import.js'],bundle:true,format:'iife',write:false,minify:true,
 define:{'import.meta.url':'"https://invalid.local/"'},target:'es2022',platform:'browser'})
const payload=gzipSync(imp.outputFiles[0].contents,{level:9})
const count=Math.ceil(payload.length/110000)
const parts=String(count)
const hash=createHash('sha256').update(payload).digest('hex')
const styles=await build({entryPoints:['widget.css','ink.css','directory.css'],outdir:'dist',minify:true,write:false,charset:'utf8'})
const css=styles.outputFiles.map(f=>f.text).join('')
const markup=read('widget.html').replace('<!-- ORGANIZE -->',()=>read('organize.html')).replace('<!-- DIRECTORY -->',()=>read('directory.html')).replace('<!-- INK -->',()=>read('ink.html'))
const start=markup.indexOf('<dialog'),end=markup.indexOf('<script>/* JS */')
if(start<0||end<=start)throw Error('Missing UI shell')
const ids=[...markup.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
if(new Set(ids).size!==ids.length)throw Error('Duplicate UI control id')

const ui=await build({entryPoints:['widget.js'],bundle:true,write:false,platform:'browser',format:'iife',
 target:['chrome90','safari15'],minify:true,charset:'utf8',
 plugins:[{name:'portable-icons',setup(b){
  b.onResolve({filter:/^\.\.\/probability-notes\/dist\/client\/art\.js$/},()=>({path:resolve('scripts/reader-icons.mjs')}))
 }}],
 define:{PANEL_HTML:JSON.stringify(markup.slice(start,end)),PANEL_CSS:JSON.stringify(css),BOOK:'null',BOOKS:'[]',SITE:'""',FALLBACK:'""',COMPONENT_PARTS:parts,COMPONENT_HASH:JSON.stringify(hash)}})
// Base85 fits more of the compressed reader into the host's inline HTML
// budget. Avoid quotes, backslashes and HTML tag delimiters in the alphabet.
const alphabet=Array.from({length:94},(_,i)=>String.fromCharCode(i+33))
 .filter(c=>!["'",'"','\\','<','>','`','$','&','/'].includes(c)).join('')
const raw=deflateRawSync(ui.outputFiles[0].contents,{level:9})
let encoded=''
for(let i=0;i<raw.length;i+=4){
 let word=0,group=''
 for(let j=0;j<4;j++)word=word*256+(raw[i+j]||0)
 for(let j=0;j<5;j++){group=alphabet[word%85]+group;word=Math.floor(word/85)}
 encoded+=group
}
const bootstrap=await build({entryPoints:['bootstrap.js'],define:{READER:JSON.stringify(encoded),ALPHABET:JSON.stringify(alphabet),BYTES:String(raw.length)},bundle:true,minify:true,write:false,platform:'browser',target:['chrome90','safari15']})
const html=markup.slice(0,start)+markup.slice(end)
 .replace('/* JS */',()=>bootstrap.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
if(Buffer.byteLength(html)>=90000)throw Error('Widget exceeds size budget')
const worker=await build({entryPoints:['worker.mjs'],bundle:true,write:false,platform:'neutral',format:'esm',
 mainFields:['module','main'],conditions:['import'],minify:true,charset:'utf8',target:'es2022',
 define:{COMPONENT_PARTS:parts,CATALOG:'[]',PAGE_TEXT:'[]',WIDGET_HTML:JSON.stringify(html),BOOK:'null'}})
const output=new Map([['client/index.html',html],['server/index.js',worker.outputFiles[0].contents],
 ['client/import/LICENSE.txt',read('node_modules/pdfjs-dist/LICENSE')]])
for(let i=0;i<count;i++)output.set('client/import/'+i+'.bin',payload.subarray(i*110000,(i+1)*110000))
if(existsSync('dist')){
 if(!lstatSync('dist').isDirectory())throw Error('Invalid dist')
 for(const name of readdirSync('dist',{recursive:true})){
  const stat=lstatSync('dist/'+name)
  if(stat.isSymbolicLink()||(!stat.isDirectory()&&!output.has(name.replaceAll('\\','/'))))
   throw Error('Unrelated files in dist, use a fresh export: '+name)
 }
}
for(const dir of ['dist/client/import','dist/server'])mkdirSync(dir,{recursive:true})
for(const [file,data] of output)writeFileSync('dist/'+file,data)
console.log('Built empty bookshelf,',Buffer.byteLength(html),'widget bytes,',count,'import chunks')
