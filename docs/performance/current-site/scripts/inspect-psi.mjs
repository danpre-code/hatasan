import {createRequire} from 'node:module';
const require=createRequire((process.env.HATASAN_TOOLS || '/private/tmp/hatasan-perf-tools')+'/package.json');
const puppeteer=require('puppeteer-core');
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-first-run','--no-default-browser-check']});
try {
 const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
 let serial=0; const writes=[];const responses=[];
 page.on('response',res=>{
  if(/pagespeed|crux|batchexecute|runPagespeed/i.test(res.url())){
   const id=++serial;responses.push({id,url:res.url(),status:res.status()});
   if(/json|text/.test(res.headers()['content-type']||'')) writes.push(res.text().then(body=>fs.writeFileSync(path.join(root,'originals/field',`psi-ui-response-${id}.txt`),body)).catch(()=>{}));
  }
 });
 const url='https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fwww.hatasanrestaurant.it%2F&form_factor=mobile';
 const meta={startedAt:new Date().toISOString(),requestedUrl:url};
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 for(let i=0;i<12;i++){
  await new Promise(r=>setTimeout(r,5000));
  const text=await page.evaluate(()=>document.body.innerText);
  if(/No Data|Dati non|non disponibili|not enough|Quota|quota|Unable to|Si è verificato/i.test(text))break;
 }
 meta.finalUrl=page.url();meta.endedAt=new Date().toISOString();
 fs.writeFileSync(path.join(root,'originals/field/psi-ui-text.txt'),await page.evaluate(()=>document.body.innerText));
 fs.writeFileSync(path.join(root,'originals/field/psi-ui.html'),await page.content());
 await page.screenshot({path:path.join(root,'screenshots/psi-mobile.png'),fullPage:true});
 await Promise.allSettled(writes);
 fs.writeFileSync(path.join(root,'originals/field/psi-ui-session.json'),JSON.stringify({...meta,responses},null,2));
 console.log(await page.evaluate(()=>document.body.innerText));
} finally {await browser.close();}
