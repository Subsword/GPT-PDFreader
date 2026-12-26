import {readFileSync as read,writeFileSync as write,copyFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {build} from '../probability-chat-demo/node_modules/esbuild/lib/main.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const root='../probability-notes/dist/client/'
const doc=JSON.parse(read(root+'library.json')).find(d=>d.id===1)
const texts=JSON.parse(read(root+'docs/1.json'))
const site=process.env.SITE_URL?.trim().replace(/\/+$/, '')
if(!site || !/^https:\/\//i.test(site))throw Error('Set SITE_URL to the authorized private HTTPS Site root before building')
copyFileSync(root+'docs/1.pdf','dist/client/notes.pdf')
execFileSync('python',['render_pages.py'],{stdio:'inherit'})
const built=await build({
  entryPoints:['widget.js'],define:{BOOK:JSON.stringify(doc),SITE:JSON.stringify(site),TEXTS:JSON.stringify(texts)},
  charset:"utf8",bundle:true,write:false,platform:'browser',format:'iife',target:['chrome90','safari15'],minify:true
})
const page=read('widget.html','utf8').replace('/* CSS */',()=>read('widget.css','utf8'))
  .replace('/* JS */',()=>built.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
if(Buffer.byteLength(page)>90000)throw Error('Keep the MCP HTML small')
write('dist/client/index.html',page)
write('dist/server/index.js',read('worker.mjs','utf8')
 .replace('PAGE_TEXT',()=>JSON.stringify(texts))
 .replace('WIDGET_HTML',()=>JSON.stringify(page))
 .replace('SITE_URL',()=>JSON.stringify(site)))
console.log('Built private reader',Buffer.byteLength(page),'bytes')
