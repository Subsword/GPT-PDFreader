import {database} from './database.mjs'
import {directory} from '../directory.mjs'
import {bulk} from '../bulk.mjs'
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'reader-check-')),file=join(dir,'isolated.sqlite')
let db=database(file,5)
for(const user of ['x','y']){
 db.prepare('INSERT INTO notes(owner,id,subject,book,topic,title,tags,created,updated,mutation) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(user,'same','数电','book','题型','笔记'+user,'[]',2,2,user).run()
 db.prepare('INSERT INTO turns(owner,note,request,sequence,question_id,question,answer,page,source,created) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(user,'same','q',10,'a','问'+user,'答'+user,1,'{}',1).run()
}
db.close()
db=database(file)
for(const u of ['x','y']){
 const {rows}=await directory('read_search_index',{ids:['same']},db,u,[])
 assert.equal(rows.length,1);assert.deepEqual(rows[0].study,{})
 assert.equal(rows[0].turns[0].answer,'答'+u)
}
await bulk('edit_batch',{action:'pin',request:crypto.randomUUID(),revision:0,items:[{id:'same',version:1}]},db,'x',[])
assert.equal(db.prepare('SELECT pinned FROM notes WHERE owner=?').bind('y').first().pinned,0)
assert.equal(db.prepare('SELECT pinned FROM notes WHERE owner=?').bind('x').first().pinned,1)
db.close();unlinkSync(file);rmdirSync(dir)
console.log('PASS upgrade 0004 → 0007 · same ID across two owners, separate postings and writes')
