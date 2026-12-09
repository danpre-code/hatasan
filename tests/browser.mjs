// Full local browser exercise: real Worker handler + SQLite, provider calls stubbed.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import worker from '../workers/video-range.mjs';
import {database,settings,identity,environment} from './helpers.mjs';
import {rome,addDays} from '../workers/order-core.mjs';
// Pin only the test clock to lunchtime, keeping timers real. This makes ASAP reproducible at night.
const NativeDate=globalThis.Date,realStart=NativeDate.now(),testStart=NativeDate.parse('2026-12-08T11:00:00Z');
globalThis.Date=class extends NativeDate{
 constructor(...args){super(...(args.length?args:[testStart+NativeDate.now()-realStart]));}
 static now(){return testStart+NativeDate.now()-realStart;}
};
const db=database();settings(db,{delivery:{enabled:true,minimumCents:3000,feeCents:0,radiusKm:5,latitude:44.48,longitude:11.36}});
const env=environment(db),auth=await identity(),token=await auth.token();
const pending=new Set(),ctx={waitUntil(p){pending.add(p);p.finally(()=>pending.delete(p));}};
let providerId=0;
globalThis.fetch=async (url,options={})=>{
 const s=String(url);
 if(s.endsWith('/cdn-cgi/access/certs'))return Response.json({keys:[auth.jwk]});
 if(s.startsWith('https://api.resend.com/'))return Response.json({id:'fake-email-'+(++providerId)});
 if(s.startsWith('https://api.telegram.org/'))return Response.json({ok:true,result:{message_id:++providerId}});
 if(s.startsWith('https://api.geoapify.com/')){
  const outside=new URL(s).searchParams.get('text').startsWith('Fuori zona');
  return Response.json({results:[{result_type:'building',housenumber:'77',rank:{confidence:1},lat:outside?45:44.48,lon:11.36,formatted:'Via Murri 77, Bologna'}]});
 }
 throw Error('External requests disabled in browser tests: '+s);
};
env.PUBLIC_ORIGIN='https://example.test';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4'};
env.ASSETS={async fetch(req){try{let pathname=decodeURIComponent(new URL(req.url).pathname);if(pathname==='/')pathname='/index.html';if(pathname.includes('..'))return new Response('bad path',{status:400});const bytes=await fs.readFile(path.join(process.cwd(),'dist',pathname));return new Response(bytes,{headers:{'Content-Type':types[path.extname(pathname)]||'application/octet-stream'}});}catch{return new Response('Not found',{status:404});}}};
const server=http.createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const c of req)chunks.push(c);
  const headers=new Headers(req.headers);if(headers.get('origin')==='http://localhost:4199')headers.set('origin',env.PUBLIC_ORIGIN);
  const request=new Request(env.PUBLIC_ORIGIN+req.url,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
  const response=await worker.fetch(request,env,ctx);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(e){console.error(e);res.writeHead(500);res.end('server error');}
});
await new Promise(resolve=>server.listen(4199,'127.0.0.1',resolve));
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function page(width,height,staff=false){
 const p=await browser.newPage();p.setDefaultTimeout(20000);const wait=p.waitForFunction.bind(p);p.waitForFunction=async(fn,options,...args)=>{await p.bringToFront();return wait(fn,{polling:100,...options},...args);};const click=p.click.bind(p);p.click=async(...args)=>{await p.bringToFront();return click(...args);};await p.setViewport({width,height,deviceScaleFactor:1,isMobile:width<600,hasTouch:true});
 await p.evaluateOnNewDocument(start=>{
  const NativeDate=globalThis.Date,realStart=NativeDate.now();
  globalThis.Date=class extends NativeDate{
   constructor(...args){super(...(args.length?args:[start+NativeDate.now()-realStart]));}
   static now(){return start+NativeDate.now()-realStart;}
  };
 },Date.now());
 if(staff)await p.setExtraHTTPHeaders({'Cf-Access-Jwt-Assertion':token});
 p.on('pageerror',e=>errors.push(e.message));await p.setRequestInterception(true);
 p.on('request',r=>{if(r.url().startsWith('http://localhost:4199')||r.url().startsWith('data:'))r.continue();else r.abort();});return p;
}
const out=process.env.ORDER_EVIDENCE_DIR||'docs/orders/evidence';await fs.mkdir(out,{recursive:true});
try{
 const pages=[];
 // Optional preferences come first, and delivery is checked before any order exists.
 for(const width of [320,390,1440])for(const [language,url]of [['it','/ordina.html'],['en','/en/order.html']]){
  const p=await page(width,width===320?700:900);await p.goto('http://localhost:4199'+url);
  await p.waitForSelector('#order-setup-modal[open]');await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await p.$eval('#order-setup-modal',e=>e.scrollWidth<=e.clientWidth),true);
  await p.screenshot({path:out+'/setup-'+language+'-'+width+'.png'});
  await p.focus('#order-setup-browse');await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.querySelector('#order-setup-modal').contains(document.activeElement)),true);
  await p.click('#order-setup-browse');assert.equal(await p.$eval('#order-setup-modal',e=>e.open),false);
  await p.waitForFunction(()=>document.querySelector('#order-date option'));
  await p.click('#edit-order-setup');await p.click('#order-setup-form input[value=delivery]');
  await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
  await p.select('#setup-date',await p.$eval('#setup-date',e=>e.options[e.options.length-1].value));
  await p.select('#setup-time','20:00');
  await p.type('#setup-address','Fuori zona 1, Bologna');await p.click('#order-setup-continue');
  await p.waitForFunction(text=>document.querySelector('#order-setup-error').textContent.includes(text),{},language==='it'?'fuori dalla zona':'outside our delivery');
  assert.equal(await p.$eval('#order-setup-modal',e=>e.open),true);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
  await p.screenshot({path:out+'/setup-outside-'+language+'-'+width+'.png'});
  await p.$eval('#setup-address',e=>e.value='Via Murri 77, Bologna');await p.click('#order-setup-continue');
  await p.waitForFunction(()=>!document.querySelector('#order-setup-modal').open);
  assert.equal(await p.evaluate(()=>serviceMode),'delivery');assert.equal(await p.$eval('#time-slot-select',e=>e.value),'20:00');
  assert.equal(await p.$eval('#cust-address',e=>e.value),'Via Murri 77, Bologna');
  assert.match(await p.$eval('#order-address-summary',e=>e.textContent),/Via Murri 77/);
  await p.reload();await p.waitForFunction(()=>document.querySelector('#order-setup-modal').open&&!document.querySelector('#order-setup-continue').disabled);
  assert.equal(await p.$eval('#setup-time',e=>e.value),'20:00');assert.equal(await p.$eval('#setup-address',e=>e.value),'Via Murri 77, Bologna');
  await p.click('#order-setup-browse');await p.waitForFunction(()=>document.querySelectorAll('.dish-card').length===133);await p.evaluate(()=>updateQty('deg-1',1));await p.evaluate(()=>openCheckoutModal());
  await p.type('#cust-name','Preferences test');
  await p.click('#edit-checkout-setup');await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
  await p.select('#setup-time','21:00');await p.$eval('#setup-address',e=>e.value='Via Murri 79, Bologna');await p.click('#order-setup-continue');
  await p.waitForSelector('#checkout-modal.flex');
  assert.equal(await p.$eval('#cust-name',e=>e.value),'Preferences test');assert.equal(await p.$eval('#cust-address',e=>e.value),'Via Murri 79, Bologna');
  assert.match(await p.$eval('#checkout-summary-tag',e=>e.textContent),/21:00/);
  await p.click('#edit-checkout-setup');await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
  await p.select('#setup-time','22:00');await p.click('#order-setup-browse');await p.waitForSelector('#checkout-modal.flex');
  assert.equal(await p.$eval('#time-slot-select',e=>e.value),'21:00');
  await p.click('#edit-checkout-setup');await p.click('#order-setup-form input[value=pickup]');
  await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);await p.click('#order-setup-continue');await p.waitForSelector('#checkout-modal.flex');
  assert.equal(await p.evaluate(()=>serviceMode),'pickup');assert.equal(await p.$eval('#cust-address',e=>e.required),false);
  await p.evaluate(()=>closeCheckoutModal());await p.click('#edit-order-setup');
  await p.setOfflineMode(true);await p.click('#order-setup-form input[value=delivery]');
  await p.waitForFunction(()=>document.querySelector('#order-setup-error').textContent.length>0);
  await p.click('#order-setup-browse');assert.equal(await p.evaluate(()=>serviceMode),'pickup');await p.setOfflineMode(false);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
  console.log('PASS optional setup '+language+' '+width+'px: browsing, radius, saved preferences, editable checkout, cancellation and offline browsing');
  await p.close();
 }
 // Slow responses cannot overwrite a newer service choice or a cancelled address check.
 const race=await page(390,900);await race.goto('http://localhost:4199/ordina.html');
 await race.waitForFunction(()=>document.querySelector('#order-setup-modal').open&&!document.querySelector('#order-setup-continue').disabled);
 await race.setRequestInterception(false);race.removeAllListeners('request');await race.setRequestInterception(true);
 let holdAvailability=true,heldAvailability,heldAddress,addressStarted;
 const availabilityStarted=new Promise(resolve=>{
  race.on('request',r=>{
   if(holdAvailability&&r.url().endsWith('/api/availability?mode=delivery')){heldAvailability=r;resolve();}
   else if(r.url().endsWith('/api/delivery/check')){heldAddress=r;addressStarted?.();}
   else if(r.url().startsWith('http://localhost:4199')||r.url().startsWith('data:'))r.continue();else r.abort();
  });
 });
 await race.click('#order-setup-form input[value=delivery]');await availabilityStarted;
 await race.click('#order-setup-form input[value=pickup]');await race.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
 const staleResponse=race.waitForResponse(r=>r.url().endsWith('/api/availability?mode=delivery'));
 await heldAvailability.respond({status:200,contentType:'application/json',body:JSON.stringify({enabled:false,days:[],asap:false,serverTime:new Date().toISOString()})});await staleResponse;await race.waitForNetworkIdle({idleTime:100});
 assert.equal(await race.$eval('#order-setup-continue',e=>e.disabled),false);
 holdAvailability=false;await race.click('#order-setup-form input[value=delivery]');await race.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
 await race.type('#setup-address','Via Murri 77, Bologna');const checkingAddress=new Promise(resolve=>{addressStarted=resolve;});
 await race.click('#order-setup-continue');await checkingAddress;await race.click('#order-setup-browse');
 const lateCheck=race.waitForResponse(r=>r.url().endsWith('/api/delivery/check'));
 await heldAddress.respond({status:200,contentType:'application/json',body:JSON.stringify({deliverable:true,address:'Via Murri 77, Bologna'})});await lateCheck;await race.waitForNetworkIdle({idleTime:100});
 assert.equal(await race.evaluate(()=>serviceMode),'pickup');assert.equal(await race.$eval('#cust-address',e=>e.value),'');
 await race.click('#edit-order-setup');await race.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
 await race.keyboard.press('Escape');assert.equal(await race.$eval('#order-setup-modal',e=>e.open),false);await race.close();
 console.log('PASS stale availability, cancelled address checks and Escape browsing');
 // Expiring a selected service forces another choice, without committing a replacement time.
 const expired=await page(390,900);await expired.goto('http://localhost:4199/ordina.html');
 await expired.waitForFunction(()=>document.querySelector('#order-setup-modal').open&&!document.querySelector('#order-setup-continue').disabled);
 const expiredDate=await expired.$eval('#setup-date',e=>e.options[e.options.length-1].value);await expired.select('#setup-date',expiredDate);
 const previousSettings=db.sqlite.prepare('SELECT json FROM settings').get().json,closed=JSON.parse(previousSettings);closed.exceptions[expiredDate]=[];
 db.sqlite.prepare('UPDATE settings SET json=?').run(JSON.stringify(closed));
 try{
  await expired.click('#order-setup-continue');await expired.waitForFunction(()=>document.querySelector('#order-setup-error').textContent.includes('non è più disponibile'));
  assert.equal(await expired.$eval('#order-setup-modal',e=>e.open),true);
  assert.notEqual(await expired.$eval('#setup-date',e=>e.value),expiredDate);
  await expired.click('#order-setup-continue');await expired.waitForFunction(()=>!document.querySelector('#order-setup-modal').open);
 }finally{db.sqlite.prepare('UPDATE settings SET json=?').run(previousSettings);await expired.close();}
 console.log('PASS expired setup time requires a fresh choice, then pickup proceeds');
 for(const [language,url,mode]of [['it','/ordina.html','pickup'],['en','/en/order.html','delivery']]){
  const p=await page(390,844);pages.push(p);await p.goto('http://localhost:4199'+url);await p.waitForFunction(()=>document.querySelectorAll('.dish-card').length===133);
  if(mode==='delivery'){
   await p.click('#order-setup-form input[value=delivery]');await p.waitForFunction(()=>!document.querySelector('#order-setup-continue').disabled);
   await p.select('#setup-date',await p.$eval('#setup-date',e=>e.options[e.options.length-1].value));await p.select('#setup-time','20:00');
   await p.type('#setup-address','Via Murri 77, Bologna');await p.click('#order-setup-continue');await p.waitForFunction(()=>!document.querySelector('#order-setup-modal').open);
  }else await p.click('#order-setup-browse');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.waitForFunction(()=>document.querySelector('#order-date option'));
  await p.evaluate(()=>{const date=document.querySelector('#order-date');date.value=date.options[date.options.length-1].value;populateOrderSlots();updateQty('deg-1',1);});
  await p.evaluate(()=>openCheckoutModal());await p.waitForSelector('#checkout-modal.flex');
  await p.type('#cust-name','Browser Test '+language);await p.type('#cust-email','browser-'+language+'@example.com');await p.type('#cust-phone','3331234567');
  if(mode==='delivery'){assert.equal(await p.$eval('#cust-address',e=>e.value),'Via Murri 77, Bologna');await p.type('#cust-directions','Citofono test');}
  await p.type('#cust-notes','Allergia test <img src=x onerror=alert(1)>');
  await p.screenshot({path:out+'/checkout-'+language+'-390.png',fullPage:false});
  await p.click('#checkout-form button[type=submit]');await p.waitForSelector('#order-confirmation:not([hidden])');
  assert.match(await p.$eval('#order-confirmation',e=>e.textContent),/HS-/);
  assert.equal(await p.$eval('#order-confirmation',e=>e.querySelectorAll('img').length),0);
  if(mode==='delivery'){
   const saved=db.sqlite.prepare("SELECT mode,address,requested_time FROM orders WHERE email='browser-en@example.com'").get();
   assert.deepEqual({...saved},{mode:'delivery',address:'Via Murri 77, Bologna',requested_time:'20:00'});
  }
  await p.screenshot({path:out+'/confirmation-'+language+'-390.png',fullPage:false});
  console.log('PASS mobile '+language+' '+mode);
 }
 const one=await page(1024,1366,true),two=await page(1024,1366,true);pages.push(one,two);
 console.log('Opening tablet views');await one.goto('http://localhost:4199/staff/');await two.goto('http://localhost:4199/staff/');
 await one.waitForFunction(()=>document.querySelectorAll('.order-card').length===2);await two.waitForFunction(()=>document.querySelectorAll('.order-card').length===2);
 console.log('Tablet views loaded');await one.click('[data-seen]');await two.waitForFunction(()=>document.querySelectorAll('.order-card.unseen').length===1,{timeout:15000});
 await one.screenshot({path:out+'/tablet-1024.png',fullPage:false});console.log('PASS shared tablet seen state');
 // Staff edit appears in both languages and keeps historical order immutable.
 await one.click('[data-tab=menu]');await one.waitForSelector('[data-dish="deg-1"]');await one.click('[data-dish="deg-1"]');
 await one.$eval('[name=name_it]',e=>e.value='Piatto nuovo test');await one.$eval('[name=name_en]',e=>e.value='New test dish');await one.$eval('[name=price]',e=>e.value='49.00');await one.click('#editor-form button[type=submit]');await one.waitForFunction(()=>!document.querySelector('#editor').open);
 for(const [index,name]of [[0,'Piatto nuovo test'],[1,'New test dish']]){await pages[index].evaluate(()=>loadOrderMenu());assert.match(await pages[index].$eval('#card-deg-1',e=>e.textContent),new RegExp(name));}
 assert.equal(db.sqlite.prepare('SELECT price_cents FROM order_items LIMIT 1').get().price_cents,4800);
 console.log('PASS menu publication in both languages and immutable historical snapshot');
 // Period closures through actual staff UI.
 await one.click('[data-tab=settings]');await one.waitForSelector('#week-0');const start=addDays(rome().date,2),end=addDays(start,2);
 await one.$eval('#exception-from',(e,v)=>e.value=v,start);await one.$eval('#exception-to',(e,v)=>e.value=v,end);await one.click('#add-exception');await one.click('#settings-form button[type=submit]');await one.waitForFunction(()=>document.querySelector('#settings-result').textContent.includes('salvate'));
 assert.equal(Object.keys(JSON.parse(db.sqlite.prepare('SELECT json FROM settings').get().json).exceptions).length,3);await one.screenshot({path:out+'/settings-1024.png',fullPage:false});console.log('PASS date-range closures');
 // Failure keeps data; retry uses the exact same attempt and succeeds.
 const p=pages[0];await p.evaluate(async()=>{document.querySelector('#order-confirmation button').click();await loadOrderMenu();updateQty('deg-1',1);});await p.evaluate(()=>openCheckoutModal());
 let fail=true;await p.setRequestInterception(false);p.removeAllListeners('request');await p.setRequestInterception(true);p.on('request',r=>{if(r.url().endsWith('/api/orders')&&fail){fail=false;r.abort('failed');}else if(r.url().startsWith('http://localhost:4199'))r.continue();else r.abort();});
 await p.click('#checkout-form button[type=submit]');await p.waitForFunction(()=>document.querySelector('#checkout-error').textContent.length>0);
 assert.equal(await p.$eval('#cust-name',e=>e.value),'Browser Test it');await p.click('#checkout-form button[type=submit]');await p.waitForSelector('#order-confirmation:not([hidden])');assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,3);
 await two.waitForFunction(()=>document.querySelectorAll('.order-card').length===3,{timeout:15000});console.log('PASS network retry preserves fields and auto appearance on tablet');
 // ASAP is a distinct, persisted customer choice, without invented estimate.
 const asap=await page(390,844);pages.push(asap);await asap.goto('http://localhost:4199/en/order.html');await asap.waitForFunction(()=>document.querySelector('#time-slot-select option[value=asap]'));
 await asap.click('#order-setup-browse');
 await asap.evaluate(()=>{updateQty('ant-1',1);document.querySelector('#time-slot-select').value='asap';});await asap.evaluate(()=>openCheckoutModal());await asap.type('#cust-name','ASAP test');await asap.type('#cust-email','asap@example.com');await asap.type('#cust-phone','3331234567');await asap.click('#checkout-form button[type=submit]');await asap.waitForSelector('#order-confirmation:not([hidden])');
 const saved=db.sqlite.prepare("SELECT choice,estimate FROM orders WHERE email='asap@example.com'").get();assert.equal(saved.choice,'asap');assert.equal(saved.estimate,null);console.log('PASS mobile ASAP with persisted choice and null estimate');
 await two.setOfflineMode(true);await two.evaluate(()=>poll());assert.match(await two.$eval('#status',e=>e.textContent),/interrotta/);await two.setOfflineMode(false);await two.evaluate(()=>poll());await two.waitForFunction(()=>document.querySelector('#status').textContent.includes('Connesso'));assert.match(await two.$eval('#status',e=>e.textContent),/Connesso/);console.log('PASS tablet connection recovery');
 await asap.setOfflineMode(true);await asap.evaluate(()=>loadOrderMenu());assert.match(await asap.$eval('#catalogue-status',e=>e.textContent),/last saved menu/);assert.equal(await asap.$$eval('.dish-card',e=>e.length),133);await asap.setOfflineMode(false);console.log('PASS last valid menu for offline browsing');
 // Demo mode is visible and rejects unintended recipients before saving.
 env.DEMO_MODE='true';env.DEMO_EMAIL='demo@example.com';
 const demo=await page(390,844);pages.push(demo);await demo.goto('http://localhost:4199/en/order.html');await demo.waitForFunction(()=>document.querySelector('#catalogue-status').textContent.includes('DEMO'));await demo.waitForFunction(()=>document.querySelector('#order-date option'));
 await demo.click('#order-setup-browse');
 await demo.evaluate(()=>{const date=document.querySelector('#order-date');date.value=date.options[date.options.length-1].value;populateOrderSlots();updateQty('ant-1',1);});await demo.evaluate(()=>openCheckoutModal());
 await demo.type('#cust-name','Demo test');await demo.type('#cust-email','wrong@example.com');await demo.type('#cust-phone','3331234567');const beforeDemo=db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
 await demo.click('#checkout-form button[type=submit]');await demo.waitForFunction(()=>document.querySelector('#checkout-error').textContent.includes('DEMO'));assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,beforeDemo);
 await demo.$eval('#cust-email',e=>e.value='demo@example.com');await demo.click('#checkout-form button[type=submit]');await demo.waitForSelector('#order-confirmation:not([hidden])');
 assert.match(await demo.$eval('#order-confirmation',e=>e.textContent),/No real order/);assert.match(await demo.$eval('#order-confirmation h2',e=>e.textContent),/DEMO-HS-/);await demo.screenshot({path:out+'/demo-confirmation-en-390.png',fullPage:false});
 delete env.DEMO_MODE;delete env.DEMO_EMAIL;console.log('PASS demo email restriction, visible test confirmation and no real-order acceptance');
 // Regression smoke for the existing bilingual static pages, with booking/navigation scripts intact.
 const smoke=await page(390,900);pages.push(smoke);
 for(const width of [390,1440]){
  await smoke.setViewport({width,height:900,deviceScaleFactor:1,isMobile:width<600,hasTouch:width<600});
  for(const file of ['index.html','menu.html','eventi.html','contatti.html','en/index.html','en/menu.html','en/eventi.html','en/contatti.html']){
   await smoke.bringToFront();const response=await smoke.goto('http://localhost:4199/'+file,{waitUntil:'load'});assert.equal(response.status(),200);assert.equal(await smoke.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,file+' overflow at '+width);
   if(width<600){await smoke.click('#mobile-menu-toggle');assert.equal(await smoke.$eval('#mobile-menu',e=>e.hidden),false);await smoke.keyboard.press('Escape');assert.equal(await smoke.$eval('#mobile-menu',e=>e.hidden),true);}
  }
 }
 console.log('PASS 16 static page/viewport regressions: IT/EN home, menu, events, contacts and mobile navigation');
 assert.deepEqual(errors,[]);await Promise.all(pending);console.log('PASS no browser JavaScript errors');
}catch(e){console.error('Browser errors:',errors);throw e;}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
