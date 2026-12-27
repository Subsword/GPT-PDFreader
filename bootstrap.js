// Same inline script policy as widget.html. Inflate the bundled, local reader synchronously.
import {inflateSync} from 'fflate'
const script=document.createElement('script')
script.textContent=new TextDecoder().decode(inflateSync(Uint8Array.from(atob(READER),c=>c.charCodeAt(0))))
document.head.append(script)
script.remove()
