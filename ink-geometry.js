// Both renderers consume the same midpoint quadratics, in normalized page space.
export function trace({points,tool,width},emit){
 const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)
 let from=points[0]
 for(let i=0;i<points.length;i++){
   const p=points[i],to=i+1<points.length?mid(p,points[i+1]):p
   emit(from,p,to,width*(tool===1?.28+1.44*p[2]:1)*72/25.4)
   from=to
 }
}
export const alpha=tool=>tool===3?.34:tool===2?.68:1
