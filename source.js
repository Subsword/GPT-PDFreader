// Quantize the corners, so even a selection touching the page edge stays inside.
export function locator(book,page,rect){
 const points=[rect.x,rect.y,rect.x+rect.w,rect.y+rect.h].map(v=>Math.round(v*10000))
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('')
 return [book.key,book.edition,book.fingerprint.slice(0,16),page,...points,nonce].join('-')
}
export function resolveSource(catalog,id){
 if(typeof id!=='string'||!/^([a-z0-9]+-){2}[\da-f]{16}-(\d{1,5}-){5}[\da-f]{20}$/.test(id))return
 const [key,edition,hash,...values]=id.split('-')
 const book=catalog.find(d=>d.key===key&&d.edition===edition&&d.fingerprint.startsWith(hash))
 const [page,x,y,right,bottom]=values.map(Number)
 if(!book||page<1||page>book.pages||x>=right||y>=bottom||right>10000||bottom>10000)return
 // The public shelf returns book summaries without a table of contents.
 const chapter=(book.toc??[]).filter(t=>t[1]<=page).at(-1)?.[0]||'待整理'
 return {book:key,edition,fingerprint:book.fingerprint,subject:book.subject,title:book.title,chapter,page,
    rect:{x:x/10000,y:y/10000,w:(right-x)/10000,h:(bottom-y)/10000}}
}
