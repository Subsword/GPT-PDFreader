import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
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
const ui=await build({entryPoints:['widget.js'],bundle:true,write:false,platform:'browser',format:'iife',
 target:['chrome90','safari15'],minify:true,charset:'utf8',
 plugins:[{name:'portable-icons',setup(b){
  b.onResolve({filter:/^\.\.\/probability-notes\/dist\/client\/art\.js$/},()=>({path:resolve('scripts/reader-icons.mjs')}))
 }}],
 define:{BOOK:'null',BOOKS:'[]',SITE:'""',FALLBACK:'""',COMPONENT_PARTS:parts,COMPONENT_HASH:JSON.stringify(hash)}})
const html=read('widget.html').replace('/* CSS */',()=>read('widget.css'))
 .replace('/* JS */',()=>ui.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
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
