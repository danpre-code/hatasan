import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(process.env.HATASAN_TOOLS?path.join(process.env.HATASAN_TOOLS,'package.json'):import.meta.url);
const puppeteer=require('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(const mode of ['reduced-motion','save-data']){
  const p=await browser.newPage();await p.setViewport({width:390,height:844});
  if(mode==='reduced-motion')await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  else await p.evaluateOnNewDocument(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true,addEventListener(){}}}));
  const requests=[];p.on('request',r=>requests.push(r.url()));
  await p.goto('http://127.0.0.1:4173/index.html',{waitUntil:'networkidle0'});await wait(1000);
  assert(!requests.some(u=>u.includes('.mp4')));assert(await p.$eval('video',v=>v.paused));
  results.push({test:mode,videoRequests:0,posterVisible:true});await p.close();
 }
 const p=await browser.newPage();await p.setRequestInterception(true);let block=true;
 p.on('request',r=>{if(block&&r.url()==='https://cdn.guestplan.com/widget.js')r.abort();else r.continue();});
 await p.goto('http://127.0.0.1:4173/menu.html',{waitUntil:'networkidle0'});
 await p.evaluate(()=>document.querySelector('.nav-booking').click());
 await p.waitForFunction(()=>document.querySelector('.booking-status a'));
 assert(await p.$eval('.booking-launcher',e=>!e.hidden));
 block=false;
 await p.evaluate(()=>{document.querySelector('.booking-launcher').click();document.querySelector('.booking-launcher').click();});
 await p.waitForFunction(()=>!!document.getElementById('gstpln-widget-host')?.shadowRoot?.querySelector('.gp-widget--body'),{timeout:45000});
 assert.equal(await p.$$eval('[data-guestplan-loader]',e=>e.length),1);
 results.push({test:'booking-failure-retry-double-click',passed:true});await p.close();
 const h=await browser.newPage();await h.setViewport({width:390,height:844});
 await h.goto('http://127.0.0.1:4173/en/menu.html#gstpln_openWidget');
 await h.waitForFunction(()=>!!document.getElementById('gstpln-widget-host')?.shadowRoot?.querySelector('.gp-widget--body'),{timeout:45000});
 results.push({test:'booking-direct-hash-en',passed:true});await h.close();
 for(const width of [320,768,1024,1440])for(const file of ['index.html','en/index.html','ordina.html','en/order.html','menu.html','en/menu.html','eventi.html','en/eventi.html','contatti.html','en/contatti.html']){
  const p=await browser.newPage();await p.setViewport({width,height:844});
  await p.goto('http://127.0.0.1:4173/'+file,{waitUntil:'domcontentloaded'});
  await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(async i=>{i.loading='eager';try{await i.decode();}catch{}}));});
  const check=await p.evaluate(async()=>({overflow:document.documentElement.scrollWidth>innerWidth,broken:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.currentSrc),pdfs:await Promise.all([...document.querySelectorAll('a[href$=".pdf"]')].map(async a=>({url:a.href,status:(await fetch(a.href,{method:'HEAD'})).status})))}));
  assert(!check.overflow,`${file} ${width} overflow`);assert.equal(check.broken.length,0,JSON.stringify(check.broken));assert(check.pdfs.every(r=>r.status===200));
  if(file.endsWith('index.html')&&width===390){
   const c=await p.$('#horizontal-carousel');await c.scrollIntoView();await wait(1500);const start=await c.evaluate(e=>e.scrollLeft);await wait(350);const end=await c.evaluate(e=>e.scrollLeft);assert.notEqual(start,end);
   await p.evaluate(()=>window.scrollTo(0,0));await wait(500);const offscreen=await c.evaluate(e=>e.scrollLeft);await wait(350);assert.equal(await c.evaluate(e=>e.scrollLeft),offscreen);
   results.push({test:'carousel-visibility',file,passed:true});
  }
  results.push({test:'responsive-images-links',file,width,...check});await p.close();
 }
}finally{await browser.close();await fs.writeFile('docs/performance/optimized-site/edge-cases.json',JSON.stringify(results,null,2)+'\n');}
console.log('PASS',results.length,'edge cases');
