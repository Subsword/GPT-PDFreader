// Run only after the Sites set-project-id helper in a fresh project.
import {readFileSync,writeFileSync,lstatSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
const path='.openai/hosting.json'
if(!lstatSync('.openai').isDirectory()||!lstatSync(path).isFile())throw Error('Expected regular Sites manifest')
const manifest=JSON.parse(readFileSync(path,'utf8'))
const bindings=JSON.parse(readFileSync('hosting.template.json','utf8'))
if(!manifest.project_id||manifest.project_id!==process.argv[2]||!/^appgprj_[a-zA-Z0-9_-]+$/.test(manifest.project_id))
 throw Error('Use npm run configure -- <new project_id> after Sites registration. Existing identity was not changed.')
if(Object.keys(manifest).some(k=>k!=='project_id'&&!(k in bindings)))throw Error('Expected a new Worker Site without prior configuration')
for(const [k,v] of Object.entries(bindings)){
 if(manifest[k]!=null&&!isDeepStrictEqual(manifest[k],v))throw Error('Incompatible binding '+k)
}
writeFileSync(path,JSON.stringify({...manifest,...bindings},null,2)+'\n')
console.log('Private Worker manifest ready: MCP, DB, BUCKET')
