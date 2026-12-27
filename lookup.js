import {studyText} from './study.js'
// Posting lists are private to this open reader. Each hit identifies a field
// and a turn. Original text is retained for snippets and exact formula checks.
const aliases=[
 ['数字电路',['同步异步','同步与异步','同步和异步','异步与同步','同步、异步']],
 ['数字电路',['触发器','flip-flop']],
 ['概率论',['贝叶斯公式','贝叶斯定理','贝叶斯']],
 ['概率论',['事件独立','独立事件','相互独立']],
 ['概率论',['互斥事件','互不相容事件']],
 ['大学物理',['高斯定律','高斯定理']]
]
// Normalize in a single pass. Record original offsets on demand so a TeX
// control sequence never gets truncated at the end of a highlight.
const token=/\\(?:mid|vert)\b|｜|\\(?:left|right)\b|([_^])\{([a-zA-Z0-9])\}|\s+|[\s\S]/g
function fold(text,positions){
 let value=''
 for(const m of text.matchAll(token)){
   const raw=m[0],part=m[1]?m[1]+m[2]:raw==='｜'||raw==='\\mid'||raw==='\\vert'?'|':raw.length===1?raw.trim():''
   if(positions)for(let i=0;i<part.length;i++)positions.push([m.index+i,m.index+(i===part.length-1?raw.length:1)])
   value+=part
 }
 return value
}
const grams=s=>s.length<2?[s]:Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2))
const plain=s=>/[()|_^=\\]/.test(s)?s:s.toLowerCase()
export class Lookup{
 rows=new Map()
 terms=new Map()
 drop(id){
   for(const f of this.rows.get(id)?.fields||[])for(const key of f.keys){
     const set=this.terms.get(key)
     set.delete(f);if(!set.size)this.terms.delete(key)
   }
   this.rows.delete(id)
 }
 add(row,paths){
   this.drop(row.id)
   const fields=[]
   const put=(kind,text,turn=row.turns[0])=>{
     if(!text)return
     const folded=fold(text),lower=folded.toLowerCase(),keys=new Set(grams(lower))
     const f={id:row.id,text,kind,turn,folded,lower,keys}
     fields.push(f)
     for(const k of keys){
       if(!this.terms.has(k))this.terms.set(k,new Set())
       this.terms.get(k).add(f)
     }
   }
   put('标题',row.title);put('标签',row.tags.join('、'));put('主题',row.topic)
   paths.forEach(s=>put('分类',s))
   put('整理笔记',studyText(row.study),row.turns.find(t=>row.study.sources?.includes(t.sequence)))
   for(const t of row.turns){put('问题',t.question,t);put('回答',t.answer,t);put('来源','第'+t.page+'页',t)}
   this.rows.set(row.id,{...row,fields})
 }
 find(query,filter){
   const parts=[...new Set((/^第\s*\d+\s*页$/.test(query)||/[()|｜\\_^]/.test(query)?[query]:query.split(/\s+/)).map(t=>fold(t)).filter(Boolean))]
   const scores=new Map()
   for(const part of parts){
     const options=[[null,part]]
     for(const [subject,names] of aliases)if(names.includes(part))for(const name of names)if(name!==part)options.push([subject,name])
     for(const [subject,word] of options){
       const lower=word.toLowerCase()
       const pool=lower.length===1?[...this.rows.values()].flatMap(t=>t.fields):grams(lower).map(k=>this.terms.get(k)||new Set()).sort((a,b)=>a.size-b.size)[0]
       for(const f of pool){
         const r=this.rows.get(f.id)
         if(!filter(r)||subject&&!r.subject.includes(subject)||/^第\d+页$/.test(part)&&f.kind!=='来源')continue
         const index=(plain(word)===lower&&!/[()|_^=\\]/.test(word)?f.lower:f.folded).indexOf(plain(word))
         if(index<0)continue
         const points=(subject?1:5)+(f.kind==='标题'?2:f.kind==='问题'?1:0)
         if(!scores.has(r.id))scores.set(r.id,new Map())
         const hits=scores.get(r.id)
         if((hits.get(part)?.points||0)<points)hits.set(part,{points,f,word,index})
       }
     }
   }
   return Array.from(scores,([id,map])=>{
     const {fields,turns,...r}=this.rows.get(id)
     const hits=[...map.values()].sort((a,b)=>b.points-a.points)
     const {f,word,index}=hits[0],t=f.turn
     const offsets=[]
     fold(f.text,offsets)
     const start=offsets[index]?.[0]??0,end=offsets[index+word.length-1]?.[1]??f.text.length
     const formula=mathHit(f.text,start,end)
     return {...r,match:f.kind,formula,score:map.size*100+hits.reduce((s,h)=>s+h.points,0),page:t.page,sequence:t.sequence,
       snippet:f.kind+' · '+f.text.slice(Math.max(0,start-20),Math.max(end,start+85)),marks:[f.text.slice(start,end),...hits.map(h=>h.word)]}
   })
 }
}
export function localIndex(tool){
 const idx=new Lookup()
 let pending
 async function sync(){
   const read=async(args={})=>(await tool('read_search_index',args)).structuredContent
   const {manifest,revision}=await read()
   const live=new Set(manifest.map(t=>t.id))
   for(const [id,row] of idx.rows)if(!live.has(id)||row.revision!==revision)idx.drop(id)
   const delta=manifest.filter(t=>idx.rows.get(t.id)?.version!==t.version)
   for(let i=0;i<delta.length;i+=8){
     const {rows}=await read({ids:delta.slice(i,i+8).map(t=>t.id)})
     for(const r of rows)idx.add({...r,revision},r.paths)
   }
   return idx
 }
 return ()=>pending??=sync().finally(()=>pending=null)
}

export const pair=(x,y)=>'hide:'+JSON.stringify([x,y].sort())
function signals(r){
 const tags=new Set([...r.tags,...(r.study.concepts||'').split(/[、,，；; ]/)].map(t=>fold(t)).filter(t=>t.length>1))
 const text=fold([r.title,...r.turns.map(t=>t.question),...tags].join('。'))
 const chunks=new Set(text.match(/[\u4e00-\u9fa5]{3,}/g)?.flatMap(w=>grams(w).map((x,i)=>w.slice(i,i+3)).filter(s=>s.length===3&&!/为什么|是什么|怎么|如何|这里|这个|什么|区别|请问/.test(s)))||[])
 return {text,tags,chunks}
}
export function related(idx,id,hidden){
 const r=idx.rows.get(id)
 if(!r)return []
 const a=signals(r),hits=[]
 for(const other of idx.rows.values()){
   if(other.id===id||other.subject!==r.subject||hidden.has(pair(id,other.id)))continue
   const b=signals(other)
   const tags=[...new Set([...a.tags,...b.tags])].filter(t=>a.text.includes(t)&&b.text.includes(t))
   const words=[...a.chunks].filter(t=>b.chunks.has(t))
   const same=r.topic===other.topic&&r.topic!=='待整理'
   const formula=r.study.formula&&fold(r.study.formula)===fold(other.study.formula||'')
   if(!tags.length&&!formula&&!words.length)continue
   const score=tags.length*4+(formula?5:0)+words.length+(same?2:0)+(r.book===other.book&&r.turns[0].chapter===other.turns[0].chapter?1:0)
   hits.push({other,score})
 }
 return hits.sort((x,y)=>y.score-x.score).slice(0,6).map(t=>t.other)
}

// Take the complete delimited expression, never a clipped LaTeX command.
export function mathHit(text,start,end){
 const pattern=/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)|\$([^\n$]+?)\$/g
 for(const m of text.matchAll(pattern)){
   if(m.index>end)break
   if(m.index<=start&&m.index+m[0].length>=end&&m[0].length<=1200)
     return m[1]||m[2]||m[3]||m[4]
 }
 const raw=text.slice(start,end)
 if(raw.length<=256&&/^[\x20-\x7e]+$/.test(raw)&&/\\[a-z]+|[_^=]|\w+\(.+\)/.test(raw))return raw
}
