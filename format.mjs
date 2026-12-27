import {Marked} from 'marked'
import katex from 'katex'

// Only generated MathML and a small set of Markdown constructs survive. No raw
// HTML, images, external URLs or KaTeX trust extensions, even in nested lists.
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const markdown=new Marked({gfm:true,breaks:true,renderer:{
 html(token){return escape(token.text)},
 link(token){return this.parser.parseInline(token.tokens)},
 image(token){return escape(token.text)}
}})
markdown.use({extensions:[{
 name:'latex',level:'inline',
 start:s=>s.search(/\$|\\[([]/),
 tokenizer(src){
   const m=/^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)|\$([^\n$]+?)\$)/.exec(src)
   if(m)return {type:'latex',raw:m[0],formula:m[1]||m[2]||m[3]||m[4],block:!!(m[1]||m[2])}
 },
 renderer(t){
   if(t.formula.length>1500)return escape(t.raw)
   try{return katex.renderToString(t.formula,{displayMode:t.block,output:'mathml',trust:false,
     strict:'error',throwOnError:true,maxExpand:150,maxSize:15})}
   catch{return escape(t.raw)}
 }
}]})
export function format(answer){
 try{
   const html=markdown.parse(answer)
   if(html.length<=100000)return html
 }catch{}
 return '<pre>'+escape(answer)+'</pre>'
}

export function formulaPreview(tex){
 try{return katex.renderToString(tex,{displayMode:false,output:'mathml',trust:false,strict:'error',throwOnError:true,maxExpand:100,maxSize:10})}
 catch{return null}
}
