// Only reviewed, UTF-8 source files enter the portable Sites project.
import {readFileSync,writeFileSync,lstatSync,mkdirSync,existsSync} from 'node:fs'
import {resolve,dirname,relative,isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
if(process.argv.length!==3)throw Error('Usage: node scripts/prepare-site.mjs <new-directory>')
const dest=resolve(process.argv[2])
const rel=relative(root,dest)
if(!rel||(!rel.startsWith('..')&&!isAbsolute(rel))||existsSync(dest))throw Error('Choose a new directory outside this checkout.')
const files=new Map()
function include(source,target=source){
 const path=resolve(root,source)
 if(!lstatSync(path).isFile())throw Error('Missing regular source file: '+source)
 const s=readFileSync(path,'utf8')
 if(/\0|appgprj_[a-z0-9]+|\.chatgpt\.site\b|github_pat_|-----BEGIN .*PRIVATE KEY|[A-Za-z]:[\\/]Users[\\/]/i.test(s))throw Error('Check private material in '+source)
 files.set(target,s)
}
for(const name of ['prepare_pdf.py','requirements.txt','INSTALL.md','LICENSE','worker.mjs','knowledge.mjs','format.mjs','source.js','library.mjs',
 'batch.js','bulk.mjs','lookup.js','rules.js','study.js',
 'bootstrap.js','directory.js','directory.mjs','directory.css','directory.html','organize.html','organize.js','organize.mjs',
 'pen-input.js','reading.mjs','scratchpad.js','ink-geometry.js','ink-pdf.mjs','ink-store.mjs','ink-sync.js','ink.css','ink.html','ink.js',
 'recent-save.js','pdf-import.js','bridge.js','widget.js','widget.html','widget.css','scripts/reader-icons.mjs','tests/database.mjs','db/schema.ts'])include(name)
for(const name of ['build.mjs','package.json','package-lock.json','configure.mjs','hosting.template.json','check.mjs'])include('deploy/'+name,name)
include('drizzle/meta/_journal.json')
for(const {tag} of JSON.parse(files.get('drizzle/meta/_journal.json')).entries){
 if(!/^\d{4}_[a-z0-9_]+$/.test(tag))throw Error('Invalid migration name')
 include('drizzle/'+tag+'.sql')
 include('drizzle/meta/'+tag.slice(0,4)+'_snapshot.json')
}
files.set('.gitignore','node_modules/\ndist/\noutputs/\n*.zip\n*.tar\n*.pdf\n*.sqlite*\n.env*\n*.part\nstart.json\n.pdf-import*/\n')
files.set('.gitattributes','* text=auto eol=lf\n')
mkdirSync(dest)
for(const [key,data] of files){
 const f=resolve(dest,key)
 mkdirSync(dirname(f),{recursive:true})
 writeFileSync(f,data,{flag:'wx'})
}
console.log('Created unbound PDF Reader starter:',dest,files.size,'files')
