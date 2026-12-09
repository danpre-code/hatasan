import {demoEnabled,demoRulesForOrder,storedDemo} from './demo.mjs';
import {readLimited} from './request-body.mjs';
import staffPage from './staff-page.mjs';
import {HttpError,assert,textField,validateSettings,availability,calculateOrder,validateSelection,distanceKm,rome,addDays} from './order-core.mjs';
import {authenticate} from './staff-auth.mjs';
import {drain,resendWebhook} from './notifications.mjs';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
const publicMenus=new WeakMap();
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9-]{27}$/.test(s);
const stable=value=>value&&typeof value==='object'?Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
async function body(request,max=50000) {
 assert((request.headers.get('Content-Type')||'').includes('application/json'),'VALIDATION','Richiesto JSON',415);
 const raw=new TextDecoder().decode(await readLimited(request,max));
 try{return JSON.parse(raw);}catch{throw new HttpError(400,'VALIDATION','JSON non valido');}
}
function sameOrigin(request,env) {
 const origin=request.headers.get('Origin');
 assert(origin===new URL(request.url).origin&&(!env.PUBLIC_ORIGIN||origin===env.PUBLIC_ORIGIN.replace(/\/$/,'')),'ORIGIN','Origine non autorizzata',403);
}
export async function catalogue(env) {
 const rows=await env.DB.batch([env.DB.prepare('SELECT revision FROM meta WHERE id=1'),env.DB.prepare('SELECT json FROM settings WHERE id=1'),env.DB.prepare('SELECT * FROM categories ORDER BY position,id'),env.DB.prepare('SELECT * FROM dishes ORDER BY position,id')]);
 return {revision:rows[0].results[0].revision,settings:JSON.parse(rows[1].results[0].json),categories:rows[2].results,dishes:rows[3].results};
}
async function receipt(env,order) {
 const items=(await env.DB.prepare('SELECT dish_id,name_it,name_en,price_cents,quantity,note,allergens FROM order_items WHERE order_id=? ORDER BY rowid').bind(order.id).all()).results;
 // Never return the idempotency key or internal notification payloads in customer responses.
 const {id,number,created_at,language,mode,requested_date,requested_time,choice,estimate,customer_name,email,phone,address,directions,notes,subtotal_cents,delivery_cents,total_cents}=order;
 return {id,number,created_at,language,mode,requested_date,requested_time,choice,estimate,customer_name,email,phone,address,directions,notes,subtotal_cents,delivery_cents,total_cents,items,is_demo:storedDemo(order).demo};
}
async function deliveryCheck(order,settings,env) {
 if(order.mode!=='delivery')return null;
 assert(env.GEOAPIFY_API_KEY&&settings.delivery.latitude!==null,'DELIVERY_UNVERIFIABLE','Verifica indirizzi non configurata. Scegli il ritiro o contattaci / choose pickup or contact us',503);
 const url=new URL('https://api.geoapify.com/v1/geocode/search');
 url.search=new URLSearchParams({text:order.customer.address,filter:'countrycode:it',format:'json',limit:'1',apiKey:env.GEOAPIFY_API_KEY});
 let r,data;try{r=await fetch(url,{signal:AbortSignal.timeout(8000)});data=await r.json();}catch{throw new HttpError(503,'DELIVERY_UNVERIFIABLE','Verifica indirizzo temporaneamente non disponibile / address check unavailable');}
 const place=data.results?.[0];
 assert(r.ok,'DELIVERY_UNVERIFIABLE','Servizio indirizzi non disponibile',503);
 assert(place&&place.result_type==='building'&&place.housenumber&&place.rank?.confidence>=0.9&&Number.isFinite(place.lat)&&Number.isFinite(place.lon),'ADDRESS_UNCERTAIN','Indirizzo non identificato: inserisci via, civico e città / enter street, house number and city',409);
 const km=distanceKm(settings.delivery,{latitude:place.lat,longitude:place.lon});
 assert(km<=settings.delivery.radiusKm,'OUTSIDE_DELIVERY','Indirizzo oltre il raggio di consegna di 5 km / address outside the 5 km delivery area',409);
 return {distanceKm:km,formatted:place.formatted,latitude:place.lat,longitude:place.lon};
}
async function createOrder(request,env,ctx) {
 sameOrigin(request,env);
 const input=await body(request),key=request.headers.get('Idempotency-Key');
 assert(uuid(key),'VALIDATION','Chiave ordine non valida');
 const requestHash=await hash(JSON.stringify(stable(input)));
 const existing=await env.DB.prepare('SELECT * FROM orders WHERE idempotency_key=?').bind(key).first();
 if(existing){assert(existing.request_hash===requestHash,'IDEMPOTENCY_CONFLICT','Il tentativo salvato ha dati diversi / saved attempt contains different data',409);ctx.waitUntil(drain(env,existing.id));return json({order:await receipt(env,existing),replayed:true});}
 const cat=await catalogue(env),order=calculateOrder(input,cat,cat.settings);
 const demo=demoRulesForOrder(env,order),delivery=await deliveryCheck(order,cat.settings,env);
 // Recheck the clock after a potentially slow address lookup.
 order.selection=validateSelection(cat.settings,order.mode,input.selection,new Date());
 const id=crypto.randomUUID(),now=new Date().toISOString(),number=`${demo.demo?'DEMO-':''}HS-${rome().date.replaceAll('-','')}-${id.replaceAll('-','').slice(0,12).toUpperCase()}`;
 const fields={id,number,idempotency_key:key,request_hash:requestHash,created_at:now,language:order.language,mode:order.mode,requested_date:order.selection.date,requested_time:order.selection.time,choice:order.selection.choice,estimate:order.selection.estimate,customer_name:order.customer.name,email:order.customer.email,phone:order.customer.phone,address:order.customer.address,directions:order.customer.directions,notes:order.notes,subtotal_cents:order.subtotal,delivery_cents:order.delivery,total_cents:order.total,rules_json:JSON.stringify({revision:cat.revision,delivery,settings:cat.settings,...demo})};
 const statements=[env.DB.prepare(`INSERT INTO orders(${Object.keys(fields).join(',')}) SELECT ${Object.keys(fields).map(()=>'?').join(',')} FROM meta WHERE id=1 AND revision=? ON CONFLICT(idempotency_key) DO NOTHING`).bind(...Object.values(fields),cat.revision)];
 for(const i of order.items)statements.push(env.DB.prepare(`INSERT INTO order_items(order_id,dish_id,name_it,name_en,description_it,description_en,allergens,price_cents,quantity,note) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=?)`).bind(id,i.id,i.name_it,i.name_en,i.description_it,i.description_en,i.allergens,i.price_cents,i.quantity,i.note,id));
 for(const channel of ['restaurant_email','customer_email','telegram'])statements.push(env.DB.prepare('INSERT INTO notifications(id,order_id,channel) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=?)').bind(id+'_'+channel,id,channel,id));
 await env.DB.batch(statements);
 const saved=await env.DB.prepare('SELECT * FROM orders WHERE idempotency_key=?').bind(key).first();
 assert(saved,'MENU_CHANGED','Menu o orari cambiati durante l’invio: rivedi il carrello / menu or schedule changed: review your cart',409);
 assert(saved.request_hash===requestHash,'IDEMPOTENCY_CONFLICT','Tentativo con dati diversi',409);
 ctx.waitUntil(drain(env,saved.id));
 return json({order:await receipt(env,saved)},201);
}
async function mutate(env,revision,statements) {
 assert(Number.isInteger(revision),'VALIDATION','Versione menu mancante');
 const token=crypto.randomUUID();
 const batch=[env.DB.prepare('UPDATE meta SET revision=revision+1,mutation=? WHERE id=1 AND revision=?').bind(token,revision)];
 for(const [sql,params]of statements)batch.push(env.DB.prepare(sql+' AND EXISTS(SELECT 1 FROM meta WHERE id=1 AND mutation=?)').bind(...params,token));
 batch.push(env.DB.prepare('SELECT mutation FROM meta WHERE id=1'));
 const results=await env.DB.batch(batch);
 assert(results.at(-1).results[0].mutation===token,'EDIT_CONFLICT','Un collega ha modificato i dati: ricarica e riprova',409);
 publicMenus.delete(env.DB);
}
const safeId=(id)=>assert(typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(id),'VALIDATION','Identificativo non valido');
async function saveCatalogue(request,env,kind) {
 const b=await body(request),v=b.value;assert(v&&typeof v==='object','VALIDATION','Dati mancanti');safeId(v.id);
 const old=await env.DB.prepare(`SELECT id FROM ${kind} WHERE id=?`).bind(v.id).first();
 const fields=kind==='categories'?{
  name_it:textField(v.name_it,'Nome IT',160),name_en:textField(v.name_en,'Nome EN',160),position:v.position,archived:v.archived
 }:{category_id:v.category_id,name_it:textField(v.name_it,'Nome IT',160),name_en:textField(v.name_en,'Nome EN',160),description_it:textField(v.description_it??'','Descrizione IT',2000,false),description_en:textField(v.description_en??'','Descrizione EN',2000,false),price_cents:v.price_cents,allergens:textField(v.allergens??'','Allergeni',500,false),image_url:textField(v.image_url??'','Foto',300,false),position:v.position,available:v.available,archived:v.archived};
 assert(Number.isInteger(fields.position)&&fields.position>=0&&fields.position<=10000&&[0,1].includes(fields.archived),'VALIDATION','Ordinamento o archivio non valido');
 if(kind==='dishes'){
  safeId(fields.category_id);
  assert(await env.DB.prepare('SELECT id FROM categories WHERE id=? AND archived=0').bind(fields.category_id).first(),'VALIDATION','Categoria mancante o archiviata');
  assert(Number.isInteger(fields.price_cents)&&fields.price_cents>0&&fields.price_cents<=100000&&[0,1].includes(fields.available),'VALIDATION','Prezzo (centesimi) o disponibilità non valida');
  assert(!fields.image_url||/^\/(?:img|assets|media)\/[a-zA-Z0-9/_-]+\.(?:png|jpe?g|webp)$/.test(fields.image_url),'VALIDATION','Foto: caricare JPG, PNG o WebP');
 }
 const keys=Object.keys(fields);
 await mutate(env,b.revision,[[old?`UPDATE ${kind} SET ${keys.map(k=>k+'=?').join(',')} WHERE id=?`:`INSERT INTO ${kind}(${keys.join(',')},id) SELECT ${[...keys,'id'].map(()=>'?').join(',')} WHERE 1=1`,[...Object.values(fields),v.id]]]);
 return json({ok:true});
}
async function upload(request,env) {
 assert(env.IMAGES,'IMAGES_CONFIG','Archiviazione immagini non configurata',503);
 assert(Number(request.headers.get('Content-Length')||0)<=5*1024*1024,'TOO_LARGE','Foto: massimo 5 MB',413);
 const bytes=await readLimited(request,5*1024*1024);assert(bytes.length>12,'VALIDATION','File immagine non valido');
 const mime=request.headers.get('Content-Type');
 const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v):mime==='image/webp'?new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP':false;
 assert(valid,'VALIDATION','File non riconosciuto: usare JPG, PNG o WebP');
 const key=crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime]);
 await env.IMAGES.put(key,bytes,{httpMetadata:{contentType:mime}});
 return json({url:'/media/'+key},201);
}
async function orders(request,env) {
 const u=new URL(request.url),since=u.searchParams.get('since');
 if(since!==null){
  assert(/^\d{1,15}$/.test(since),'VALIDATION','Cursore non valido');
  const events=(await env.DB.prepare('SELECT seq,order_id FROM order_events WHERE seq>? ORDER BY seq LIMIT 100').bind(Number(since)).all()).results;
  if(!events.length)return json({orders:[],cursor:Number(since),more:false});
  const ids=[...new Set(events.map(e=>e.order_id))];
  const list=(await env.DB.prepare(`SELECT id,number,created_at,mode,requested_date,requested_time,choice,customer_name,total_cents,seen_at,seen_by,COALESCE(json_extract(rules_json,'$.demo'),0) AS is_demo FROM orders WHERE id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all()).results;
  return json({orders:list,cursor:events.at(-1).seq,more:events.length===100});
 }
 const from=u.searchParams.get('from')||rome().date,to=u.searchParams.get('to')||addDays(from,30),after=u.searchParams.get('after')||'';
 assert(/^\d{4}-\d{2}-\d{2}$/.test(from)&&/^\d{4}-\d{2}-\d{2}$/.test(to)&&from<=to&&to<=addDays(from,31),'VALIDATION','Intervallo massimo 31 giorni');
 const result=await env.DB.batch([env.DB.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM order_events'),env.DB.prepare(`SELECT id,number,created_at,mode,requested_date,requested_time,choice,customer_name,total_cents,seen_at,seen_by,COALESCE(json_extract(rules_json,'$.demo'),0) AS is_demo FROM orders WHERE requested_date>=? AND requested_date<=? AND (requested_date||created_at||id)>? ORDER BY requested_date,created_at,id LIMIT 101`).bind(from,to,after)]);
 const list=result[1].results,more=list.length>100;list.length=Math.min(100,list.length);
 return json({orders:list,cursor:result[0].results[0].seq,next:more?list.at(-1).requested_date+list.at(-1).created_at+list.at(-1).id:null});
}
export async function handleOrders(request,env,ctx) {
 const u=new URL(request.url),p=u.pathname;
 const staff=p==='/staff'||p.startsWith('/staff/')||p==='/staff.html'||p==='/api/staff'||p.startsWith('/api/staff/');
 if(!staff&&!p.startsWith('/api/')&&!p.startsWith('/media/'))return null;
 try{
  if(staff){
   const identity=await authenticate(request,env);
   if(!['GET','HEAD'].includes(request.method))sameOrigin(request,env);
   if(!p.startsWith('/api/')){
    assert(request.method==='GET'||request.method==='HEAD','METHOD','Metodo non consentito',405);
    const r=new Response(request.method==='HEAD'?null:staffPage,{headers:{'Content-Type':'text/html; charset=utf-8'}});
    const headers=new Headers(r.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Frame-Options','DENY');headers.set('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");return new Response(r.body,{status:r.status,headers});
   }
   assert(env.DB,'DB_CONFIG','Database non configurato',503);
   if(p==='/api/staff/session'&&request.method==='GET')return json(identity);
   if(p==='/api/staff/catalogue'&&request.method==='GET')return json(await catalogue(env));
   if(p==='/api/staff/categories'&&request.method==='PUT')return await saveCatalogue(request,env,'categories');
   if(p==='/api/staff/dishes'&&request.method==='PUT')return await saveCatalogue(request,env,'dishes');
   if(p==='/api/staff/settings'&&request.method==='PUT'){
    const b=await body(request);validateSettings(b.value);
    if(b.value.confirmed&&b.value.delivery.enabled)assert(env.GEOAPIFY_API_KEY,'DELIVERY_CONFIG','Configurare GEOAPIFY_API_KEY oppure disabilitare la consegna');
    await mutate(env,b.revision,[['UPDATE settings SET json=? WHERE id=1',[JSON.stringify(b.value)]]]);return json({ok:true});
   }
   if(p==='/api/staff/images'&&request.method==='POST')return await upload(request,env);
   if(p==='/api/staff/orders'&&request.method==='GET')return await orders(request,env);
   const m=p.match(/^\/api\/staff\/orders\/([a-f0-9-]{36})(\/seen)?$/);
   if(m){
    const order=await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(m[1]).first();assert(order,'NOT_FOUND','Ordine non trovato',404);
    if(m[2]&&request.method==='POST'){
     await env.DB.prepare('UPDATE orders SET seen_at=?,seen_by=? WHERE id=? AND seen_at IS NULL').bind(new Date().toISOString(),identity.email,m[1]).run();return json({ok:true});
    }
    if(!m[2]&&request.method==='GET'){
     const notifications=(await env.DB.prepare('SELECT id,channel,status,attempts,last_error,updated_at,delivery_status,event_at FROM notifications WHERE order_id=?').bind(order.id).all()).results;
     return json({order:{...await receipt(env,order),seen_at:order.seen_at,seen_by:order.seen_by},notifications});
    }
   }
   if(p==='/api/staff/notifications'&&request.method==='GET'){
    const issues=(await env.DB.prepare(`SELECT n.id,n.order_id,n.channel,n.status,n.attempts,n.last_error,n.delivery_status,o.number FROM notifications n JOIN orders o ON o.id=n.order_id WHERE n.status IN ('failed','blocked','unknown') OR n.delivery_status IN ('delivery_delayed','bounced','failed','complained','suppressed') ORDER BY o.created_at DESC LIMIT 100`).all()).results;
    return json({issues});
   }
   if(p==='/api/staff/notifications/retry'&&request.method==='POST'){
    const b=await body(request);assert(typeof b.id==='string'&&b.id.length<100,'VALIDATION','Notifica non valida');
    const eligible=await env.DB.prepare(`UPDATE notifications SET status='retry',next_attempt=0,attempts=0 WHERE id=? AND status IN ('failed','blocked') AND (first_attempt IS NULL OR first_attempt>?) RETURNING id`).bind(b.id,Date.now()-23*3600000).first();
    assert(eligible,'RETRY_UNSAFE','Reinvio sospeso: verificare prima l’esito sul provider (notifica già inviata o finestra di sicurezza scaduta)',409);
    ctx.waitUntil(drain(env));return json({ok:true});
   }
   return json({code:'NOT_FOUND',message:'Endpoint non trovato'},404);
  }
  if(p.startsWith('/media/')&&['GET','HEAD'].includes(request.method)){
   assert(env.IMAGES,'IMAGES_CONFIG','Immagine non disponibile',503);
   const key=p.slice(7);assert(/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key),'NOT_FOUND','Immagine non trovata',404);
   const object=await env.IMAGES.get(key);assert(object,'NOT_FOUND','Immagine non trovata',404);
   return new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':object.httpMetadata.contentType,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}});
  }
  assert(env.DB,'DB_CONFIG','Ordini temporaneamente non disponibili / ordering temporarily unavailable',503);
  if(p==='/api/menu'&&request.method==='GET'){
   const cached=publicMenus.get(env.DB);if(cached&&cached.until>Date.now())return json({...cached.value,demo:demoEnabled(env)});
   const c=await catalogue(env);
   const value={revision:c.revision,categories:c.categories.filter(c=>!c.archived),dishes:c.dishes.filter(d=>!d.archived&&c.categories.some(cat=>cat.id===d.category_id&&!cat.archived)),rules:{minimumCents:c.settings.delivery.minimumCents,feeCents:c.settings.delivery.feeCents,deliveryEnabled:c.settings.delivery.enabled},orderingEnabled:c.settings.confirmed,demo:demoEnabled(env)};
   publicMenus.set(env.DB,{until:Date.now()+15000,value});return json(value);
  }
  if(p==='/api/availability'&&request.method==='GET'){
   const s=JSON.parse((await env.DB.prepare('SELECT json FROM settings WHERE id=1').first()).json);
   return json(availability(s,u.searchParams.get('mode')||'pickup'));
  }
  if(p==='/api/delivery/check'&&request.method==='POST'){
   sameOrigin(request,env);
   const input=await body(request,2000),address=textField(input?.address,'Indirizzo',300);
   const s=JSON.parse((await env.DB.prepare('SELECT json FROM settings WHERE id=1').first()).json);
   assert(s.confirmed,'ORDERING_DISABLED','Ordini temporaneamente non disponibili / ordering temporarily unavailable',503);
   assert(s.delivery.enabled,'DELIVERY_DISABLED','Consegna non disponibile. Scegli il ritiro / delivery unavailable, choose pickup',409);
   const result=await deliveryCheck({mode:'delivery',customer:{address}},s,env);
   return json({deliverable:true,address:result.formatted});
  }
  if(p==='/api/orders'&&request.method==='POST')return await createOrder(request,env,ctx);
  if(p==='/api/webhooks/resend'&&request.method==='POST')return await resendWebhook(request,env);
  return json({code:'NOT_FOUND',message:'Endpoint non trovato'},404);
 }catch(error){
  if(!(error instanceof HttpError))console.error('Order service error',error.name); // No customer data or provider tokens in logs.
  return json({code:error.code||'SERVICE_UNAVAILABLE',message:error instanceof HttpError?error.message:'Servizio temporaneamente non disponibile. Dati conservati: riprova / service unavailable, your details are preserved: retry'},error.status||503);
 }
}
export {drain};
