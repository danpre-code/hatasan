import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../workers/video-range.mjs';
import {catalogue} from '../workers/orders-api.mjs';
import {availability,validateSelection,validateSettings,instants,rome,calculateOrder} from '../workers/order-core.mjs';
import {dispatchOne,drain,resendWebhook,notificationPayload} from '../workers/notifications.mjs';
import {database,settings,identity,environment} from './helpers.mjs';
const db=database(),env=environment(db),auth=await identity(),token=await auth.token();env.PUBLIC_ORIGIN='https://example.test';
const tasks=[];const ctx={waitUntil(p){tasks.push(p);}};
let providerMode='success',resendCalls=[],telegramCalls=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,options={})=>{
 const s=String(url);
 if(s.endsWith('/cdn-cgi/access/certs'))return Response.json({keys:[auth.jwk]});
 if(s.startsWith('https://api.resend.com/')){resendCalls.push(options);if(providerMode==='network')throw Error('offline');return Response.json(providerMode==='rate'?{message:'rate limited'}:{id:'email-'+resendCalls.length},{status:providerMode==='rate'?429:200});}
 if(s.startsWith('https://api.telegram.org/')){telegramCalls.push(options);if(providerMode==='network')throw Error('offline');return Response.json({ok:true,result:{message_id:telegramCalls.length}});}
 if(s.startsWith('https://api.geoapify.com/'))return Response.json({results:[{result_type:'building',housenumber:'77',rank:{confidence:1},lat:44.48,lon:11.36,formatted:'Via Murri 77, Bologna'}]});
 return originalFetch(url,options);
};
async function request(path,body,options={}){
 const r=await worker.fetch(new Request(env.PUBLIC_ORIGIN+path,{method:body===undefined?'GET':'POST',...options,headers:{Origin:env.PUBLIC_ORIGIN,'Content-Type':'application/json',...(options.staff?{'Cf-Access-Jwt-Assertion':token}:{}),...options.headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env,ctx);
 return {status:r.status,data:await r.json()};
}
async function input(overrides={}){
 const cat=await catalogue(env),a=availability(cat.settings,'pickup'),day=a.days.at(-1),d=cat.dishes.find(d=>d.id==='deg-1');
 return {language:'it',revision:cat.revision,mode:'pickup',selection:{choice:'scheduled',date:day.date,time:day.slots[0]},customer:{name:'Cliente <test>',email:'customer@example.com',phone:'+39 3331234567',address:'Via Murri 77, Bologna',directions:'Piano 1'},notes:'Allergia dichiarata: arachidi',items:[{id:d.id,quantity:1,priceCents:d.price_cents,note:'Senza salsa <script>'}],totalCents:d.price_cents,...overrides};
}
let historical;
test('133 dishes and 16 categories imported without translation/price loss',async()=>{const c=await catalogue(env);assert.equal(c.dishes.length,133);assert.equal(c.categories.length,16);assert.ok(c.dishes.every(d=>d.name_it&&d.name_en&&d.description_it&&d.description_en));});
test('ordering disabled until operational settings confirmed',async()=>{const c=await catalogue(env);assert.equal(c.settings.confirmed,false);assert.equal((await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}})).status,503);settings(db,{delivery:{enabled:true,minimumCents:3000,feeCents:0,radiusKm:5,latitude:44.48,longitude:11.36}});});
test('Rome DST transitions: missing spring hour and repeated autumn hour',()=>{
 assert.equal(instants('2027-03-28','02:30').length,0);assert.equal(instants('2027-10-31','02:30').length,2);
 assert.equal(rome(new Date('2027-07-01T10:00:00Z')).time,'12:00');assert.equal(rome(new Date('2027-01-01T10:00:00Z')).time,'11:00');
});
test('closures, lead time, multiple services, ASAP and expired checkout',()=>{
 const s=JSON.parse(db.sqlite.prepare('SELECT json FROM settings').get().json);s.weekly=Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['12:00','14:30'],['19:00','23:30']]]));s.leadMinutes={pickup:30,delivery:60};s.exceptions={'2027-01-02':[]};
 const now=new Date('2027-01-01T18:00:00Z'),a=availability(s,'pickup',now);
 assert.ok(a.asap);assert.equal(a.days[0].slots[0],'19:30');assert.ok(!a.days.some(d=>d.date==='2027-01-02'));
 assert.equal(availability(s,'delivery',now).days[0].slots[0],'20:00');
 assert.equal(availability(s,'pickup',new Date('2027-01-01T13:15:00Z')).asap,false);
 assert.equal(availability(s,'pickup',new Date('2027-01-01T16:00:00Z')).asap,false);
 assert.throws(()=>validateSelection(s,'pickup',{choice:'scheduled',date:'2027-01-01',time:'19:30'},new Date('2027-01-01T18:01:00Z')));
 assert.equal(validateSelection(s,'pickup',{choice:'asap'},now).estimate,null);
 s.weekly[1]=[['19:00','18:00']];assert.throws(()=>validateSettings(s));
});
test('IT + EN checkout, atomic order/rows/3 notifications and durable idempotency',async()=>{
 const i=await input(),key=crypto.randomUUID();const r=await request('/api/orders',i,{headers:{'Idempotency-Key':key}});assert.equal(r.status,201,JSON.stringify(r.data));historical=r.data.order;
 const replay=await request('/api/orders',i,{headers:{'Idempotency-Key':key}});assert.equal(replay.data.order.id,historical.id);
 const collision=await request('/api/orders',{...i,notes:'different'},{headers:{'Idempotency-Key':key}});assert.equal(collision.status,409);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_items WHERE order_id=?').get(historical.id).n,1);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM notifications WHERE order_id=?').get(historical.id).n,3);
 const english=await request('/api/orders',await input({language:'en'}),{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.equal(english.status,201);assert.equal(english.data.order.language,'en');
 await Promise.all(tasks.splice(0));assert.equal(resendCalls.length,4);assert.equal(telegramCalls.length,2);
 assert.ok(resendCalls.some(c=>JSON.parse(c.body).text.includes('automatically accepted')));
});
test('concurrent identical submissions save one order and one outbox',async()=>{
 const i=await input(),key=crypto.randomUUID();const before=db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
 const results=await Promise.all(Array.from({length:5},()=>request('/api/orders',i,{headers:{'Idempotency-Key':key}})));
 assert.ok(results.every(r=>[200,201].includes(r.status)),JSON.stringify(results));assert.equal(new Set(results.map(r=>r.data.order.id)).size,1);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,before+1);await Promise.all(tasks.splice(0));
});
test('manipulated total, prices, quantities, duplicates and sold-out rejected',async()=>{
 for(const change of [{totalCents:1},{items:[{id:'deg-1',quantity:1,priceCents:1}]},{items:[{id:'deg-1',quantity:51,priceCents:4800}]},{items:[{id:'deg-1',quantity:1,priceCents:4800},{id:'deg-1',quantity:1,priceCents:4800}]}]){const r=await request('/api/orders',await input(change),{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.ok([400,409].includes(r.status),JSON.stringify(r));}
 db.sqlite.exec("UPDATE dishes SET available=0 WHERE id='deg-1'");assert.equal((await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}})).status,409);db.sqlite.exec("UPDATE dishes SET available=1 WHERE id='deg-1'");
});
test('delivery radius checked on backend and minimum enforced',async()=>{
 const valid=await request('/api/orders',await input({mode:'delivery'}),{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.equal(valid.status,201,JSON.stringify(valid.data));
 let i=await input({mode:'delivery'});i.items=[{id:'ant-1',quantity:1,priceCents:500,note:''}];i.totalCents=500;assert.equal((await request('/api/orders',i,{headers:{'Idempotency-Key':crypto.randomUUID()}})).status,400);
 const s=JSON.parse(db.sqlite.prepare('SELECT json FROM settings').get().json);s.delivery.latitude=45;db.sqlite.prepare('UPDATE settings SET json=?').run(JSON.stringify(s));assert.equal((await request('/api/orders',await input({mode:'delivery'}),{headers:{'Idempotency-Key':crypto.randomUUID()}})).status,409);s.delivery.latitude=44.48;db.sqlite.prepare('UPDATE settings SET json=?').run(JSON.stringify(s));await Promise.all(tasks.splice(0));
});
test('staff routes deny missing, forged, expired, wrong audience and unauthorized identities',async()=>{
 for(const path of ['/staff','/staff/','/staff.html','/api/staff/orders','/api/staff/catalogue']){assert.equal((await request(path)).status,401);}
 for(const tok of ['fake',await auth.token({exp:1}),await auth.token({aud:['wrong']}),await auth.token({email:'intruder@example.com'}),token.slice(0,-5)+'abcde'])assert.equal((await request('/api/staff/orders',undefined,{headers:{'Cf-Access-Jwt-Assertion':tok}})).status,401);
 assert.equal((await request('/api/staff/session',undefined,{staff:true})).status,200);
 const r=await request('/api/orders',await input(),{headers:{Origin:'https://evil.test','Idempotency-Key':crypto.randomUUID()}});assert.equal(r.status,403);
 assert.equal((await request('/api/orders/'+historical.id)).status,404);
 const publicMenu=await request('/api/menu');assert.ok(!JSON.stringify(publicMenu).includes('customer@example.com'));
});
test('staff menu edits bilingual, optimistic concurrency and historical snapshots',async()=>{
 const c=await catalogue(env),dish=c.dishes.find(d=>d.id==='deg-1'),value={...dish,name_it:'Nome nuovo',name_en:'New name',price_cents:5000};
 const r=await request('/api/staff/dishes',{revision:c.revision,value},{staff:true,method:'PUT'});assert.equal(r.status,200,JSON.stringify(r.data));
 assert.equal((await request('/api/staff/dishes',{revision:c.revision,value:{...value,name_it:'Overwrite'}},{staff:true,method:'PUT'})).status,409);
 const fresh=(await request('/api/menu')).data;assert.equal(fresh.dishes.find(d=>d.id===dish.id).name_en,'New name');
 const old=(await request('/api/staff/orders/'+historical.id,undefined,{staff:true})).data.order;assert.equal(old.items[0].price_cents,4800);assert.notEqual(old.items[0].name_it,value.name_it);
});
test('indexed incremental tablet feed and seen shared with first staff attribution',async()=>{
 const init=await request('/api/staff/orders',undefined,{staff:true});const cursor=init.data.cursor;
 assert.equal((await request('/api/staff/orders/'+historical.id+'/seen',{}, {staff:true})).status,200);
 const delta=await request('/api/staff/orders?since='+cursor,undefined,{staff:true});assert.ok(delta.data.orders.find(o=>o.id===historical.id).seen_at);assert.equal(delta.data.orders.find(o=>o.id===historical.id).seen_by,'staff@example.com');
 const seenAt=delta.data.orders.find(o=>o.id===historical.id).seen_at;await request('/api/staff/orders/'+historical.id+'/seen',{}, {staff:true});assert.equal((await request('/api/staff/orders/'+historical.id,undefined,{staff:true})).data.order.seen_at,seenAt);
});
test('notification network failure independent, email idempotency and Telegram ambiguity',async()=>{
 providerMode='network';const r=await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.equal(r.status,201);await Promise.all(tasks.splice(0));
 const rows=db.sqlite.prepare('SELECT * FROM notifications WHERE order_id=?').all(r.data.order.id);
 assert.equal(rows.find(n=>n.channel==='telegram').status,'unknown');assert.equal(rows.find(n=>n.channel==='customer_email').status,'retry');
 const n=rows.find(n=>n.channel==='restaurant_email'),first=resendCalls.find(c=>c.headers['Idempotency-Key']===n.id).headers['Idempotency-Key'];db.sqlite.prepare('UPDATE notifications SET next_attempt=0 WHERE id=?').run(n.id);providerMode='success';await dispatchOne(env,n.id);assert.equal(resendCalls.at(-1).headers['Idempotency-Key'],first);assert.equal(db.sqlite.prepare('SELECT status FROM notifications WHERE id=?').get(n.id).status,'sent');
 const telegramCount=telegramCalls.length;await drain(env,r.data.order.id);assert.equal(telegramCalls.length,telegramCount);
});
test('Resend 429 is retried and other notification channels still send',async()=>{
 providerMode='rate';const r=await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}});await Promise.all(tasks.splice(0));const rows=db.sqlite.prepare('SELECT * FROM notifications WHERE order_id=?').all(r.data.order.id);assert.equal(rows.find(n=>n.channel==='telegram').status,'sent');assert.equal(rows.find(n=>n.channel==='restaurant_email').status,'retry');providerMode='success';
});
test('signed provider webhook, replay protection, delayed/delivered distinct from seen',async()=>{
 const n=db.sqlite.prepare("SELECT * FROM notifications WHERE status='sent' AND channel='customer_email' LIMIT 1").get();env.RESEND_WEBHOOK_SECRET='whsec_'+Buffer.from('test-secret').toString('base64');
 async function webhook(type,id,created){const body=JSON.stringify({type,created_at:created,data:{email_id:n.provider_id}}),timestamp=String(Math.floor(Date.now()/1000));const k=await crypto.subtle.importKey('raw',new TextEncoder().encode('test-secret'),{name:'HMAC',hash:'SHA-256'},false,['sign']);const signature=Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(`${id}.${timestamp}.${body}`))).toString('base64');return resendWebhook(new Request(env.PUBLIC_ORIGIN+'/api/webhooks/resend',{method:'POST',headers:{'svix-id':id,'svix-timestamp':timestamp,'svix-signature':'v1,'+signature},body}),env);}
 await webhook('email.delivery_delayed','evt-1','2026-01-01T12:00:00Z');assert.equal(db.sqlite.prepare('SELECT delivery_status FROM notifications WHERE id=?').get(n.id).delivery_status,'delivery_delayed');
 await webhook('email.delivered','evt-2','2026-01-01T12:01:00Z');await webhook('email.delivery_delayed','evt-3','2026-01-01T12:02:00Z');await webhook('email.delivered','evt-2','2026-01-01T12:01:00Z');assert.equal(db.sqlite.prepare('SELECT delivery_status FROM notifications WHERE id=?').get(n.id).delivery_status,'delivered');assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM provider_events').get().n,3);
 await assert.rejects(resendWebhook(new Request(env.PUBLIC_ORIGIN+'/api/webhooks/resend',{method:'POST',body:'{}'}),env));
});
test('migration replay preserves existing orders/menu',()=>{const before=db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n;for(const name of fs.readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())db.sqlite.exec(fs.readFileSync('migrations/'+name,'utf8'));assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,before);});
test('failed transaction rolls back order, lines and notification outbox',async()=>{
 const before=db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
 db.sqlite.exec("CREATE TRIGGER reject_test_notification BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT,'simulated database failure'); END");
 const r=await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.equal(r.status,503);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,before);db.sqlite.exec('DROP TRIGGER reject_test_notification');
});
test('ASAP can be selected near closing even when no scheduled slot remains',()=>{
 const s=JSON.parse(db.sqlite.prepare('SELECT json FROM settings').get().json);s.weekly=Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['19:00','23:30']]]));s.leadMinutes={pickup:30,delivery:60};s.maxDays=0;
 const a=availability(s,'pickup',new Date('2027-01-01T21:55:00Z'));assert.equal(a.asap,true);assert.equal(a.days[0].date,'2027-01-01');assert.deepEqual(a.days[0].slots,[]);
 assert.equal(availability(s,'pickup',new Date('2027-01-01T22:00:00Z')).asap,false);
});
test('image upload validates signature, serves immutable R2 URL, and rejects SVG',async()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
 const make=(bytes,mime)=>new Request(env.PUBLIC_ORIGIN+'/api/staff/images',{method:'POST',headers:{Origin:env.PUBLIC_ORIGIN,'Content-Type':mime,'Cf-Access-Jwt-Assertion':token},body:bytes});
 const r=await worker.fetch(make(png,'image/png'),env,ctx);assert.equal(r.status,201);const data=await r.json();
 const image=await worker.fetch(new Request(env.PUBLIC_ORIGIN+data.url),env,ctx);assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/png');assert.match(image.headers.get('Cache-Control'),/immutable/);
 assert.equal((await worker.fetch(make('<svg onload="alert(1)"></svg>','image/svg+xml'),env,ctx)).status,400);
 assert.equal((await worker.fetch(make('not an image','image/png'),env,ctx)).status,400);
});
test('settings closed periods apply to both pickup and delivery and stale revision blocks checkout',async()=>{
 const c=await catalogue(env),i=await input(),s=structuredClone(c.settings);s.exceptions[i.selection.date]=[];
 assert.equal((await request('/api/staff/settings',{revision:c.revision,value:s},{staff:true,method:'PUT'})).status,200);
 const stale=await request('/api/orders',i,{headers:{'Idempotency-Key':crypto.randomUUID()}});assert.equal(stale.data.code,'MENU_CHANGED');
 const fresh=await catalogue(env);for(const mode of ['pickup','delivery'])assert.ok(!availability(fresh.settings,mode).days.some(d=>d.date===i.selection.date));
});
test('expired worker lease recovers email but holds ambiguous Telegram without duplicate call',async()=>{
 const r=await request('/api/orders',await input(),{headers:{'Idempotency-Key':crypto.randomUUID()}});await Promise.all(tasks.splice(0));const rows=db.sqlite.prepare('SELECT * FROM notifications WHERE order_id=?').all(r.data.order.id);
 const telegram=rows.find(n=>n.channel==='telegram'),email=rows.find(n=>n.channel==='restaurant_email');
 for(const n of [telegram,email])db.sqlite.prepare("UPDATE notifications SET status='processing',lease_until=0 WHERE id=?").run(n.id);
 const before=telegramCalls.length;await dispatchOne(env,telegram.id);assert.equal(telegramCalls.length,before);assert.equal(db.sqlite.prepare('SELECT status FROM notifications WHERE id=?').get(telegram.id).status,'unknown');
 await dispatchOne(env,email.id);assert.equal(db.sqlite.prepare('SELECT status FROM notifications WHERE id=?').get(email.id).status,'sent');
});

test('demo rejects other recipients, marks saved orders and pins email routing across production migration',async()=>{
 const previous={mode:env.DEMO_MODE,email:env.DEMO_EMAIL,from:env.RESEND_FROM};
 env.DEMO_MODE='true';env.DEMO_EMAIL='davide@fosburyalpha.com';env.RESEND_FROM='Hata San Demo <onboarding@resend.dev>';
 try{
  const before=db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
  const denied=await request('/api/orders',await input({demo:false}),{headers:{'Idempotency-Key':crypto.randomUUID()}});
  assert.equal(denied.status,403);assert.equal(denied.data.code,'DEMO_EMAIL_ONLY');assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,before);
  const menu=(await request('/api/menu')).data;assert.equal(menu.demo,true);assert.ok(!JSON.stringify(menu).includes(env.DEMO_EMAIL));
  const value=await input({language:'en'});value.customer.email=env.DEMO_EMAIL;
  const key=crypto.randomUUID(),created=await request('/api/orders',value,{headers:{'Idempotency-Key':key}});
  assert.equal(created.status,201);assert.equal(created.data.order.is_demo,true);assert.match(created.data.order.number,/^DEMO-HS-/);
  await Promise.all(tasks.splice(0));
  for(const channel of ['restaurant_email','customer_email']){
   const call=resendCalls.find(c=>c.headers['Idempotency-Key']===created.data.order.id+'_'+channel),payload=JSON.parse(call.body);
   assert.deepEqual(payload.to,[env.DEMO_EMAIL]);assert.match(payload.subject,/^\[DEMO\]/);assert.ok(!payload.text.includes('automatically accepted'));
  }
  const listing=(await request('/api/staff/orders',undefined,{staff:true})).data.orders;
  assert.equal(listing.find(o=>o.id===created.data.order.id).is_demo,1);
  const saved=db.sqlite.prepare('SELECT * FROM orders WHERE id=?').get(created.data.order.id),items=db.sqlite.prepare('SELECT * FROM order_items WHERE order_id=?').all(saved.id);
  env.DEMO_MODE='false';
  const later=notificationPayload('restaurant_email',saved,items,{...env,RESTAURANT_EMAIL:'real-restaurant@example.com'});
  assert.deepEqual(later.to,['davide@fosburyalpha.com']);assert.match(later.subject,/^\[DEMO\]/);
  const replay=await request('/api/orders',value,{headers:{'Idempotency-Key':key}});assert.equal(replay.data.order.is_demo,true);assert.equal(replay.data.order.id,saved.id);await Promise.all(tasks.splice(0));
 }finally{
  if(previous.mode===undefined)delete env.DEMO_MODE;else env.DEMO_MODE=previous.mode;
  if(previous.email===undefined)delete env.DEMO_EMAIL;else env.DEMO_EMAIL=previous.email;
  env.RESEND_FROM=previous.from;
 }
});
