// Loopback tests only. Run migrations before the first request, never inside a Worker.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function database(path=':memory:',limit=Infinity){
  const db=new DatabaseSync(path)
  const read=file=>readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8')
  const migrations=JSON.parse(read('meta/_journal.json')).entries
  const version=db.prepare('PRAGMA user_version').get().user_version
  for(const {idx,tag} of migrations)if(idx>=version&&idx<limit)
    db.exec('BEGIN;'+read(tag+'.sql')+'; PRAGMA user_version='+(idx+1)+'; COMMIT')
  return {
    prepare(sql){
      const stmt=db.prepare(sql)
      return {bind(...args){
        return {first:()=>stmt.get(...args)??null, all:()=>({results:stmt.all(...args)}),
          run:()=>({meta:{changes:stmt.run(...args).changes}})}
      }}
    },
    batch(queries){
      db.exec('BEGIN')
      try{const result=queries.map(q=>q.run());db.exec('COMMIT');return result}
      catch(error){db.exec('ROLLBACK');throw error}
    },
    close(){db.close()}
  }
}
