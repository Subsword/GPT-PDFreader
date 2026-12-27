import {PDFDocument,PDFName,PDFNumber,PDFDict} from 'pdf-lib'
import {trace,alpha} from './ink-geometry.js'

export function frame(page){
 const crop=page.getCropBox(),media=page.getMediaBox()
 const x=Math.max(crop.x,media.x),y=Math.max(crop.y,media.y)
 const w=Math.min(crop.x+crop.width,media.x+media.width)-x
 const h=Math.min(crop.y+crop.height,media.y+media.height)-y
 const rotation=(page.getRotation().angle%360+360)%360
 const unit=page.node.lookupMaybe(PDFName.of('UserUnit'),PDFNumber)?.asNumber()||1
 return {width:(rotation%180?h:w)*unit,unit,xy:([u,v])=>{
   if(rotation===90)return [x+w*v,y+h*u]
   if(rotation===180)return [x+w*(1-u),y+h*v]
   if(rotation===270)return [x+w*(1-v),y+h*(1-u)]
   return [x+w*u,y+h*(1-v)]
 }}
}
const num=v=>Number(v.toFixed(4)).toString()
const pair=p=>p.map(num).join(' ')
const control=(a,b)=>pair(a.map((v,i)=>(v+2*b[i])/3))

// One vector path per constant-width stroke keeps highlighter joins transparent.
export async function annotate(bytes,pages){
 if(!Object.values(pages).some(list=>list.length))return new Uint8Array(bytes)
 const pdf=await PDFDocument.load(bytes,{updateMetadata:false})
 for(const [number,strokes] of Object.entries(pages)){
   if(!strokes.length)continue
   const page=pdf.getPage(Number(number)-1),{unit,xy}=frame(page)
   const context=pdf.context,ops=['q 1 J 1 j']
   // Isolate inherited graphics state before appending operators.
   page.node.normalize()
   const resources=page.node.Resources().clone()
   page.node.set(PDFName.of('Resources'),resources)
   const gs=resources.lookupMaybe(PDFName.of('ExtGState'),PDFDict)?.clone()||context.obj({})
   resources.set(PDFName.of('ExtGState'),gs)
   const states=new Map()
   for(const stroke of strokes){
     const {tool,color}=stroke,opacity=alpha(tool)
     if(!states.has(opacity)){
       const key=gs.uniqueKey('ReaderInk')
       gs.set(key,context.obj({Type:'ExtGState',CA:opacity,ca:opacity,BM:tool===3?'Multiply':'Normal'}))
       states.set(opacity,key)
     }
     ops.push(states.get(opacity)+' gs '+color.slice(1).match(/../g).map(s=>num(parseInt(s,16)/255)).join(' ')+' RG')
     let start=true
     trace(stroke,(a,b,c,width)=>{
       const p=xy(a),q=xy(b),r=xy(c)
       if(start||tool===1)ops.push(num(width/unit)+' w '+pair(p)+' m')
       start=false
       ops.push(control(p,q)+' '+control(r,q)+' '+pair(r)+' c')
       if(tool===1)ops.push('S')
     })
     if(tool!==1)ops.push('S')
   }
   ops.push('Q')
   page.node.addContentStream(context.register(context.flateStream(ops.join('\n'))))
 }
 return pdf.save({objectsPerTick:Infinity,updateFieldAppearances:false})
}
