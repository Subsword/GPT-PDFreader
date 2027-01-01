// Same inline script policy as widget.html. Inflate the bundled, local reader synchronously.
import {inflateSync} from 'fflate'
const script=document.createElement('script')
const data=new DataView(new ArrayBuffer(READER.length/5*4))
for(let i=0;i<READER.length;i+=5){
 let word=0
 for(let j=0;j<5;j++)word=word*85+ALPHABET.indexOf(READER[i+j])
 data.setUint32(i/5*4,word)
}
script.textContent=new TextDecoder().decode(inflateSync(new Uint8Array(data.buffer,0,BYTES)))
document.head.append(script)
script.remove()
