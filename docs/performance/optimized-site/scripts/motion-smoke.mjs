import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(process.env.HATASAN_TOOLS?path.join(process.env.HATASAN_TOOLS,'package.json'):import.meta.url);
const puppeteer=require('puppeteer-core');
const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{for(const file of ['index.html','en/index.html']){
 const p=await b.newPage();await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.goto('http://127.0.0.1:4173/'+file,{waitUntil:'networkidle0'});
 await p.waitForFunction(()=>document.querySelector('video').readyState>=2);
 const c=await p.$('#horizontal-carousel');await c.scrollIntoView();await wait(1500);
 const start=await c.evaluate(e=>e.scrollLeft);await wait(350);const end=await c.evaluate(e=>e.scrollLeft);assert.notEqual(start,end);
 assert(await p.$eval('video',v=>v.paused));
 await p.evaluate(()=>window.scrollTo(0,0));await wait(500);const offscreen=await c.evaluate(e=>e.scrollLeft);await wait(350);assert.equal(await c.evaluate(e=>e.scrollLeft),offscreen);
 await p.waitForFunction(()=>!document.querySelector('video').paused);
 results.push({file,carouselMovesInView:true,carouselStopsOffscreen:true,videoStopsOffscreen:true,videoResumes:true});await p.close();
}}finally{await b.close();await fs.writeFile('docs/performance/optimized-site/motion-checks.json',JSON.stringify(results,null,2)+'\n');}
console.log('PASS motion checks',results.length);
