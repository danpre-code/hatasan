import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(process.env.HATASAN_TOOLS?path.join(process.env.HATASAN_TOOLS,'package.json'):import.meta.url);
const puppeteer=require('puppeteer-core');
const phase=process.argv[2]||'after';
const out=path.resolve('docs/performance/optimized-site',phase,'qa');await fs.mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-first-run','--no-default-browser-check']});
const results=process.env.HATASAN_QA_RESUME?JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8')):[];
try {
 for(const width of [390,1440]) for(const file of ['index.html','menu.html','eventi.html','contatti.html','ordina.html','en/index.html','en/menu.html','en/eventi.html','en/contatti.html','en/order.html']) {
  if(results.some(r=>r.file===file&&r.width===width)){console.log('SKIP verified',file,width);continue;}
  const context=await browser.createBrowserContext(),page=await context.newPage();
  const errors=[],requests=[],siteRequests=[],failed=[];
  await page.setViewport({width,height:900,deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500});
  await page.setRequestInterception(true);
  page.on('request',req=>{requests.push(req.url());if(req.frame()===page.mainFrame())siteRequests.push(req.url());if(/^https:\/\/(wa\.me|api\.whatsapp\.com)/.test(req.url())){req.abort();return;}req.continue();});
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failed.push({url:r.url(),status:r.status()});});
  await page.goto('http://127.0.0.1:4173/'+file,{waitUntil:'networkidle0',timeout:60000});
  await page.evaluate(()=>document.fonts.ready);await new Promise(r=>setTimeout(r,1800));
  const isHome=file.endsWith('index.html'), isOrder=/ordina|order/.test(file);
  const metrics=await page.evaluate(()=>({
   lang:document.documentElement.lang,overflow:document.documentElement.scrollWidth>innerWidth,
   text:document.body.innerText.replace(/\s+/g,' ').trim(),
   geometry:[...document.querySelectorAll('h1,h2,#hero-logo-container,main,.dish-card')].slice(0,30).map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,id:el.id,text:el.textContent.trim().slice(0,80),x:r.x,y:r.y,width:r.width,height:r.height,font:s.fontFamily,fontSize:s.fontSize};}),
   images:[...document.images].map(i=>({src:i.getAttribute('src'),width:i.naturalWidth,loading:i.loading})),
   links:[...document.querySelectorAll('a[href$=".pdf"]')].map(a=>a.getAttribute('href')),
   video:document.querySelector('video')?{src:document.querySelector('video').currentSrc,ready:document.querySelector('video').readyState,paused:document.querySelector('video').paused}:null
  }));
  assert.equal(metrics.overflow,false,`${file} ${width}: horizontal overflow`);
  if(phase==='after'){assert.equal(errors.length,0,errors.join('\n'));assert(!siteRequests.some(u=>/cdn.tailwindcss|fonts.googleapis|fonts.gstatic|unpkg.com|hatasanrestaurant.it/.test(u)),JSON.stringify(siteRequests));assert(!requests.some(u=>/guestplan|etender/.test(u)),`${file}: premature booking network`);}
  const navigationRequests=[...requests];
  await page.screenshot({path:path.join(out,`${file.replaceAll('/','-')}-${width}.png`)});
  if(width<500){await page.click('#mobile-menu-toggle');assert.equal(await page.$eval('#mobile-menu',e=>e.hidden),false);await page.keyboard.press('Escape');assert.equal(await page.$eval('#mobile-menu',e=>e.hidden),true);}
  await page.evaluate(()=>{location.hash='qa-section';});
  assert(await page.$$eval('[data-language-link]',els=>els.every(e=>new URL(e.href).hash==='#qa-section')));
  await page.evaluate(()=>history.replaceState(null,'',location.pathname));
  let order,booking;
  if(isOrder){
   order=await page.evaluate(()=>{
    const item=menuData[0].items[0];quickAdd({stopPropagation(){}},item.id);updateQty(item.id,1);openDishModal(item.id,menuData[0].title);
    document.getElementById('modal-dish-note').value='QA note';
    return {id:item.id,price:item.price,qty:cart[item.id].qty,total:document.getElementById('desktop-total').textContent};
   });
   assert.equal(order.qty,2);
   // Use the existing modal action and checkout UI; intercept WhatsApp before generating a URL.
   await page.evaluate(()=>{confirmModalAdd();});
   await page.evaluate(()=>{openCheckoutModal();document.getElementById('cust-name').value='QA Test';document.getElementById('cust-phone').value='0000000000';document.getElementById('cust-notes').value='TEST LOCALE';window.__qaOpened=[];window.open=(url)=>{window.__qaOpened.push(url);return null;};});
   await page.$eval('#checkout-form',el=>el.requestSubmit());
   order.pickupUrl=await page.evaluate(()=>window.__qaOpened[0]);
   assert(order.pickupUrl?.startsWith('https://wa.me/393758067748?text='));assert(decodeURIComponent(order.pickupUrl).includes('QA Test'));
   order.delivery=await page.evaluate(()=>{setServiceMode('delivery');updateQty(menuData[0].items[0].id,Math.ceil(30/menuData[0].items[0].price));openCheckoutModal();return {hidden:document.getElementById('delivery-address-fields').classList.contains('hidden'),disabled:document.getElementById('desktop-checkout-btn').disabled};});
   await page.evaluate(()=>{closeCheckoutModal();searchQuery='zzzzqa';renderMenu();});
   assert.equal(await page.$$('.dish-card').then(x=>x.length),0);
   await page.evaluate(()=>clearSearch());assert(await page.$('.dish-card'));
  }
  if(isHome){
   if(phase==='after'){
    await page.evaluate(()=>document.querySelector('.nav-booking').click());
    await page.waitForFunction(()=>typeof window._gstpln?.openWidget==='function',{timeout:45000});
   } else {await page.waitForFunction(()=>typeof window._gstpln?.openWidget==='function',{timeout:45000});await page.evaluate(()=>document.querySelector('.nav-booking').click());}
   await page.waitForFunction(()=>{const r=document.getElementById('gstpln-widget-host')?.shadowRoot;return r?.querySelector('.gp-widget--body');},{timeout:45000});
   await new Promise(r=>setTimeout(r,1000));
   booking=await page.evaluate(()=>{const r=document.getElementById('gstpln-widget-host').shadowRoot;const body=r.querySelector('.gp-widget--body');return {text:body.innerText,background:getComputedStyle(body).backgroundColor,border:getComputedStyle(body).borderColor,theme:!!r.querySelector('[data-hatasan-theme]'),language:document.documentElement.lang};});
   assert(booking.theme);assert.equal(booking.background,'rgb(25, 25, 25)');assert.equal(booking.border,'rgb(197, 160, 89)');
   await page.screenshot({path:path.join(out,`booking-${metrics.lang}-${width}.png`)});
   // Scroll imagery and content into view, ensuring lazy resources decode.
   await page.evaluate(()=>window._gstpln.closeWidget?.());
   for(const selector of ['#horizontal-carousel','footer']){const el=await page.$(selector);if(el){await el.scrollIntoView();await new Promise(r=>setTimeout(r,1200));await page.screenshot({path:path.join(out,`${file.replaceAll('/','-')}-${width}-${selector==='#horizontal-carousel'?'gallery':'footer'}.png`)});}}
  }
  results.push({file,width,...metrics,errors,failed,initialRequests:navigationRequests,allRequests:requests,order,booking});
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify(results,null,2)+'\n');
  console.log('PASS',file,width);await context.close();
 }
}finally{await browser.close();}
