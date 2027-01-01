/**
 * Local, real Chromium smoke test. Uses ONLY the synthetic localhost build;
 * a mock ui/message response is not a real ChatGPT reply or mobile-host test.
 * npm ci && npm run build:demo && npm run test:browser
 */
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {startDemo} from '../demo/server.mjs'

const candidates=[process.env.BROWSER_PATH,process.env.CHROME_PATH,
  ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap(d=>[join(d,'Google','Chrome','Application','chrome.exe'),join(d,'Microsoft','Edge','Application','msedge.exe')]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium',
  '/usr/bin/chromium-browser',chromium.executablePath()].filter(Boolean)
const executablePath=candidates.find(s=>existsSync(s))
assert.ok(executablePath,'Install Chrome/Chromium or set BROWSER_PATH to its executable. No browser is downloaded automatically.')
const server=await startDemo({port:0})
const origin='http://127.0.0.1:'+server.address().port
let browser
try{
  browser=await chromium.launch({executablePath,headless:true,chromiumSandbox:true})
  const context=await browser.newContext({viewport:{width:1400,height:900},serviceWorkers:'block'})
  const offsite=[], errors=[]
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin||['data:','about:','blob:'].includes(url.protocol))return route.continue()
    offsite.push(url.origin);return route.abort()
  })
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/?page=7')
  const frame=page.frameLocator('#reader'),field=s=>frame.locator(s)
  const ready=()=>field('#select:not([disabled])').waitFor()
  await ready();assert.equal(await field('#num').inputValue(),'7');assert.equal(await field('#num option').count(),18)
  await field('#next').click();await ready();assert.equal(await field('#num').inputValue(),'8')
  await field('#prev').click();await ready();assert.equal(await field('#num').inputValue(),'7')
  await field('#num').selectOption('18');await ready();assert.equal(await field('#next').isDisabled(),true)
  await field('#num').selectOption('1');await ready();assert.equal(await field('#prev').isDisabled(),true)
  await field('#num').selectOption('7');await ready()
  console.log('PASS: original iframe opens synthetic page 7, next/previous and boundaries 1/18.')
  await field('#inkBall').click()
  await field('#inkDock').waitFor({state:'visible'})
  const penBody=await field('#ink').boundingBox(),area=await field('#scroll').boundingBox()
  const px=Math.max(penBody.x,area.x)+70,py=Math.max(penBody.y,area.y)+95
  await page.mouse.move(px,py);await page.mouse.down();await page.mouse.move(px+60,py+20,{steps:5});await page.mouse.up()
  await field('#undoInk:enabled').waitFor()
  await field('#inkDone').click()
  await field('#inkToast').filter({hasText:'已保存到 PDF'}).waitFor()
  await field('#inkBall').click();await field('#inkMore').click();await field('#openNotes').click()
  const notes=page.locator('#demo-notes:not([hidden])')
  await notes.waitFor()
  const note=await context.request.get(await notes.getAttribute('href'))
  assert.equal(note.status(),200);assert.equal((await note.body()).subarray(0,5).toString(),'%PDF-')
  console.log('PASS: local reader toolbar writes a test stroke, saves, and opens its synthetic PDF.')
  await field('#pin').click();await page.waitForFunction(()=>document.querySelector('#host-mode')?.textContent==='fullscreen')
  await field('#more').click();assert.equal(await field('#scale').innerText(),'120%')
  await field('#select').click()
  const view=await field('#scroll').boundingBox(), crop=await field('#crop').boundingBox()
  assert.ok(view&&crop)
  const x=Math.max(crop.x,view.x)+32,y=Math.max(crop.y,view.y)+55
  assert.ok(x+140<Math.min(view.x+view.width,crop.x+crop.width)&&y+65<Math.min(view.y+view.height,crop.y+crop.height))
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+140,y+65,{steps:6});await page.mouse.up()
  await field('#clip:not([hidden])').waitFor()
  assert.match(await field('#thumb').getAttribute('src'),/^data:image\/jpeg;base64,/)
  const scroll=field('#scroll')
  const readPosition=()=>scroll.evaluate(n=>[n.scrollLeft,n.scrollTop])
  await scroll.evaluate(n=>{n.scrollTop=75})
  const before=await readPosition();assert.ok(before[1]>0,'Meaningful scroll-position comparison requires a scrolled page.')
  const q='本机合成样例：为什么要缩小样本空间？'
  await field('#q').fill(q);await field('#send').click();await page.locator('#reply[open]').waitFor()
  const prompt=await page.locator('#reply-prompt').textContent()
  assert.ok(prompt.includes(q));assert.match(prompt,/第\s*7\s*页/)
  assert.match(await page.locator('#reply-image:not([hidden])').getAttribute('src'),/^data:image\/jpeg;base64,/)
  await page.locator('#reply-close').click();await page.locator('#reply').waitFor({state:'hidden'})
  assert.equal(await field('#num').inputValue(),'7');assert.equal(await field('#scale').innerText(),'120%')
  const after=await readPosition()
  assert.ok(after.every((v,i)=>Math.abs(v-before[i])<=2),'Reading position changed: '+before+' -> '+after)
  await field('#pin').click();await page.waitForFunction(()=>document.querySelector('#host-mode')?.textContent==='inline')
  assert.equal(await field('#num').inputValue(),'7');assert.equal(await field('#scale').innerText(),'120%')
  // A new browser context has no prior widget state or localStorage; only the
  // loopback server's synthetic account can restore this reading position.
  await field('#home').click()
  await field('#resume .volume').filter({hasText:'上次读到第 7 页'}).first().waitFor()
  const fresh=await browser.newContext({viewport:{width:1400,height:900},serviceWorkers:'block'})
  try{
    const next=await fresh.newPage();next.setDefaultTimeout(12000)
    await next.goto(origin+'/')
    const resumed=next.frameLocator('#reader').locator('#resume .volume').filter({hasText:'上次读到第 7 页'}).first()
    await resumed.waitFor();await resumed.click()
    assert.equal(await next.frameLocator('#reader').locator('#num').inputValue(),'7')
    console.log('PASS: a fresh mock-host chat restores synthetic page 7 via the account-backed recent list.')
  }finally{await fresh.close()}
  assert.deepEqual(errors,[]);assert.deepEqual(offsite,[])
  console.log('PASS: simulated fullscreen, zoom 120%, pointer selection -> JPEG + question -> local dialog, dismiss, same page/zoom/scroll, return inline. No external browser requests or page errors.')
  console.log('NOT TESTED: real ChatGPT host, native answers, mobile/tablet, cloud storage, private Sites.')
}finally{
  if(browser)await browser.close()
  await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))
}

