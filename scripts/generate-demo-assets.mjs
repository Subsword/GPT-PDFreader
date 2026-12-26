// All visuals, coordinates, text and PDF pages derive from the original six-tile fixture.
// Deliberately no path input: this generator cannot read a private course directory.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { scenarios } from '../demo/fixtures/scenarios.mjs'

const W=600,H=850,SW=1440,SH=2040
const ink='#182f43',teal='#126d62',lime='#c4eeda',muted='#526978'
const seq=s=>[...s].join(', '), ratio=(n,d)=>n+'/'+d
function scene(row,index){
  const [title,clue,event,b,a]=row, winning=[...b].filter(s=>a.includes(s)).join('')
  const ops=[],spans=[],lines=[]
  const rect=(x,y,w,h,fill)=>ops.push({kind:'r',x,y,w,h,fill})
  function line(x,y,str,sz=12,fill=ink,bold=false){
    if(!/^[\x20-\x7e]+$/.test(str))throw Error('Use PDF-base-font-safe ASCII in the generated fixture.')
    ops.push({kind:'t',x,y,str,sz,fill,bold});lines.push(str)
    const dx=0.6*sz;spans.push([x,y-sz,+(dx*str.length).toFixed(2),sz*1.22,str,Array.from(str,(_,i)=>+(x+(i+0.5)*dx).toFixed(2))])
  }
  const label=(y,t)=>line(38,y,t,11,teal,true)
  rect(0,0,W,H,'#fffefa');rect(0,0,W,11,teal)
  label(54,'PROBABILITY READER  /  SYNTHETIC WORKBOOK')
  line(38,111,title,23,ink,true);line(38,149,'One fair tile is drawn from six labels: 1, 2, 3, 4, 5, 6.',13)
  label(212,'01   READ THE CONDITION')
  line(38,245,'Given B: '+clue+'.',15,ink,true)
  line(38,273,'Question A: '+event+'.',14)
  label(344,'02   FILTER THE SIX POSSIBLE OUTCOMES')
  for(let k=1;k<=6;k++){
    const s=String(k),x=38+(k-1)*88,live=b.includes(s),hit=winning.includes(s)
    rect(x,369,76,77,hit?teal:live?lime:'#e7ecec')
    line(x+27,418,s,28,hit?'#ffffff':live?teal:muted,true)
  }
  line(38,476,'Dark: B and A     Light green: B only     Gray: excluded',12)
  line(38,515,'After the clue, the possible labels are: '+seq(b)+'.',12)
  line(38,541,'Both conditions hold for: '+(seq(winning)||'no labels')+'.',12)
  label(605,'03   COUNT WITHIN THE FILTERED SET')
  rect(38,624,524,90,'#e3f4ed')
  line(56,659,'P(A | B) = count(A and B) / count(B)',16,teal,true)
  line(56,690,'         = '+ratio(winning.length,b.length),19,teal,true)
  line(38,754,'Try circling the formula or selecting one numbered tile.',12)
  rect(38,791,524,1,'#bcc9c9')
  line(38,817,'Generated sample / not course material',10,muted)
  line(493,817,String(index+1).padStart(2,'0')+' / 18',10,muted)
  return {ops,spans,text:lines.join('\n')}
}
const escapeXml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const escapePdf=s=>s.replaceAll('\\','\\\\').replaceAll('(','\\(').replaceAll(')','\\)')
function svg(ops){
  const body=ops.map(o=>o.kind==='r'?`<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill}"/>`:`<text x="${o.x}" y="${o.y}" font-family="DejaVu Sans Mono,Consolas,monospace" font-weight="${o.bold?700:400}" font-size="${o.sz}" fill="${o.fill}" xml:space="preserve">${escapeXml(o.str)}</text>`).join('')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}" viewBox="0 0 ${W} ${H}">${body}</svg>`)
}
const color=s=>[1,3,5].map(i=>(parseInt(s.slice(i,i+2),16)/255).toFixed(4)).join(' ')
function pdf(scenes){
  // Small, vector-only PDF 1.4. Courier widths are 600/1000 em, matching the selection layer.
  const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>']
  const kids=[]
  for(const {ops} of scenes){
    const page=objs.length+1,stream=page+1;kids.push(page+' 0 R')
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${stream} 0 R >>`)
    const body=ops.map(o=>o.kind==='r'?`${color(o.fill)} rg ${o.x} ${H-o.y-o.h} ${o.w} ${o.h} re f`:`BT /${o.bold?'F2':'F1'} ${o.sz} Tf ${color(o.fill)} rg 1 0 0 1 ${o.x} ${H-o.y} Tm (${escapePdf(o.str)}) Tj ET`).join('\n')+'\n'
    objs.push(`<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}endstream`)
  }
  objs[1]=`<< /Type /Pages /Count ${scenes.length} /Kids [${kids.join(' ')}] >>`
  let file='%PDF-1.4\n',offsets=[0]
  for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(file));file+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n'}
  const off=Buffer.byteLength(file)
  file+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')
  file+=`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${off}\n%%EOF\n`
  return Buffer.from(file,'ascii')
}
export async function generateDemoAssets(client,shift=0){
  const series=[...scenarios.slice(shift),...scenarios.slice(0,shift)]
  const scenes=series.map(scene),target=join(client,'pages');await mkdir(target,{recursive:true})
  await writeFile(join(client,'notes.pdf'),pdf(scenes))
  for(const [i,s] of scenes.entries()){
    const image=await sharp(svg(s.ops)).webp({lossless:true,effort:3}).toBuffer()
    await writeFile(join(target,`${i+1}.json`),JSON.stringify({page:i+1,width:W,height:H,spans:s.spans,image:image.toString('base64')}))
  }
  return {doc:{id:1,title:'Six Tiles / Synthetic Probability Workbook',pages:18,toc:series.map(([label],i)=>[label,i+1])},texts:scenes.map(s=>s.text)}
}
