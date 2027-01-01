import {context,ensure} from './directory.mjs'

// One private, bounded record per account. Revalidate against the live shelf
// so a removed or replaced PDF cannot inherit another edition's position.
async function current(ctx,books){
 const row=await ctx.q("SELECT value,revision FROM reader_prefs WHERE owner=? AND key='reading'").first()
 const marks=row?JSON.parse(row.value):[]
 return {revision:row?.revision||0,marks:marks.filter(m=>books.some(b=>
   b.key===m.book&&b.fingerprint===m.fingerprint&&b.subject===m.subject&&m.page<=b.pages))}
}
export async function recentReading(db,owner,books){
 return (await current(context(db,owner),books)).marks
}
export async function saveReading(db,owner,books,args){
 const ctx=context(db,owner)
 ensure(typeof args.value==='string'&&args.value.length<1024)
 const {book,fingerprint,page,zoom,x,y}=JSON.parse(args.value)
 const doc=books.find(b=>b.key===book&&b.fingerprint===fingerprint)
 ensure(doc&&Number.isInteger(page)&&page>=1&&page<=doc.pages)
 ensure([zoom,x,y].every(Number.isFinite)&&zoom>=.6&&zoom<=2.6&&x>=0&&x<=2&&y>=0&&y<=5)
 ensure(Number.isSafeInteger(args.revision)&&args.revision>0)
 const subject=doc.subject,at=Math.min(Date.now()+60000,args.revision)
 const mark={book,fingerprint,subject,page,zoom,x,y,at}
 // Concurrent conversations can finish requests out of order. Retry only
 // after re-reading the winning row, without replacing newer progress.
 for(let retry=0;retry<5;retry++){
   const {revision,marks}=await current(ctx,books)
   if(marks.some(m=>m.subject===subject&&m.at>=at))return {revision}
   const next=[mark,...marks.filter(m=>m.subject!==subject)].sort((a,b)=>b.at-a.at).slice(0,4)
   const result=await ctx.q(`INSERT INTO reader_prefs(owner,key,value,revision)
     SELECT ?,'reading',?,? WHERE coalesce((SELECT revision FROM reader_prefs WHERE owner=? AND key='reading'),0)=?
     ON CONFLICT(owner,key) DO UPDATE SET value=excluded.value,revision=excluded.revision`,
     JSON.stringify(next),revision+1,owner,revision).run()
   if(result.meta.changes)return {revision:revision+1}
 }
 throw Error('阅读进度暂未同步')
}
