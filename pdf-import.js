// Bundled at build time. No external worker, font, image or script requests.
import * as worker from 'pdfjs-dist/build/pdf.worker.min.mjs'
import {getDocument} from 'pdfjs-dist/build/pdf.min.mjs'
globalThis.pdfjsWorker=worker
const encode=bytes=>{
 let s=''
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(s)
}
async function preview(pdf,index){
 const page=await pdf.getPage(index)
 const {width,height}=page.getViewport({scale:1})
 const scale=Math.min(1440/width,2100/height)
 const viewport=page.getViewport({scale})
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
 await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
 const spans=[]
 for(const item of (await page.getTextContent()).items){
   if(!item.str||item.str.length>1600)continue
   const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5])
   const w=item.width*scale,h=item.height*scale
   spans.push([Math.round(x),Math.round(y-h),Math.round(w),Math.round(h),item.str,Array.from(item.str,(_,i)=>Math.round(x+(i+.5)*w/Array.from(item.str).length))])
 }
 let data
 for(const q of [.88,.72,.58,.48,.38,.3,.25,.2]){
   if(q<.58){
     const smaller=document.createElement('canvas')
     smaller.width=Math.round(canvas.width*.8);smaller.height=Math.round(canvas.height*.8)
     smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height)
     canvas.width=smaller.width;canvas.height=smaller.height
     canvas.getContext('2d').drawImage(smaller,0,0)
   }
   const image=canvas.toDataURL('image/webp',q).split(',')[1]
   if(!image.startsWith('UklGR'))throw Error('当前客户端不支持 WebP 导入。')
   data=encode(new TextEncoder().encode(JSON.stringify({page:index,width:viewport.width,height:viewport.height,spans,image})))
   if(data.length<=224000)break
   if(q<.48)spans.length=0
 }
 page.cleanup()
 if(data.length>224000)throw Error('第 '+index+' 页内容过大。')
 return data
}
globalThis.importReaderPDF=async(bytes,info,send,status)=>{
 const task=getDocument({data:bytes.slice(),isEvalSupported:false,useWorkerFetch:false,
   disableAutoFetch:true,disableStream:true,enableXfa:false,maxImageSize:25000000})
 try{
   const pdf=await task.promise
   if(pdf.numPages>300)throw Error('单份 PDF 目前支持最多 300 页。')
   const {id,progress,parts,complete}=await send({action:'start',...info,bytes:bytes.length,pages:pdf.numPages})
   if(complete)return id
   for(let i=progress;i<parts+pdf.numPages;i++){
     status(i<parts?'上传原件 '+(i+1)+' / '+parts:'导入第 '+(i-parts+1)+' / '+pdf.numPages+' 页')
     const data=i<parts?encode(bytes.subarray(i*98304,(i+1)*98304)):await preview(pdf,i-parts+1)
     await send({action:'part',id,index:i,data})
   }
   status('确认书目…')
   await send({action:'finish',id})
   return id
 }catch(error){
   if(error.name==='PasswordException')throw Error('请选择已解除密码保护的 PDF。')
   if(error.name==='InvalidPDFException')throw Error('无法解析此 PDF，请检查文件是否完整。')
   throw error
 }finally{await task.destroy()}
}
