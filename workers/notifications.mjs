import {storedDemo} from './demo.mjs';
import {readLimited} from './request-body.mjs';
import {money,assert} from './order-core.mjs';
const enc=new TextEncoder();
const iso=()=>new Date().toISOString();
export function summary(order,items,lang='it') {
 const en=lang==='en';
 const time=order.choice==='asap'?(en?'As soon as possible (requested; no time estimate)':'Il prima possibile (richiesto; nessuna stima)'):`${order.requested_time} (${en?'requested':'richiesto'})`;
 return [
  `${en?'Order':'Ordine'} ${order.number} · ${order.mode==='delivery'?(en?'Delivery':'Consegna'):(en?'Pickup':'Ritiro')}`,
  `${order.requested_date} · ${time} · Europe/Rome`,
  `${order.customer_name} · ${order.phone} · ${order.email}`,
  order.address,order.directions,
  ...items.map(i=>`${i.quantity} × ${i['name_'+lang]} · ${money(i.price_cents*i.quantity)}${i.note?'\n  '+i.note:''}${i.allergens?'\n  '+(en?'Allergens: ':'Allergeni: ')+i.allergens:''}`),
  `${en?'Notes / allergies':'Note / allergie'}: ${order.notes||'—'}`,
  `${en?'Subtotal':'Subtotale'}: ${money(order.subtotal_cents)}`,
  `${en?'Delivery':'Consegna'}: ${money(order.delivery_cents)}`,
  `${en?'Total':'Totale'}: ${money(order.total_cents)}`,
 ].filter(Boolean).join('\n');
}
export function notificationPayload(channel,order,items,env) {
 const internal=channel==='restaurant_email', lang=internal?'it':order.language;
 const {demo,demoEmail}=storedDemo(order),prefix=demo?'[DEMO] ':'';
 if(channel==='telegram'){
  assert(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID&&/^https:\/\//.test(env.PUBLIC_ORIGIN||''),'NOTIFICATION_CONFIG','Configurare Telegram e PUBLIC_ORIGIN',503);
  const lines=items.map(i=>`${i.quantity} × ${i.name_it}`).join('\n');
  const message=`${prefix}Ordine ${order.number} · ${order.mode==='delivery'?'Consegna':'Ritiro'}\n${order.requested_date} · ${order.choice==='asap'?'Il prima possibile (richiesto)':order.requested_time+' (richiesto)'}\n${order.customer_name}\n${lines.length>2600?lines.slice(0,2600)+'\n… riepilogo completo nel dettaglio':lines}\nTotale: ${money(order.total_cents)}\n${env.PUBLIC_ORIGIN.replace(/\/$/,'')}/staff/?order=${order.id}`;
  return {chat_id:env.TELEGRAM_CHAT_ID,text:message.slice(0,4000),link_preview_options:{is_disabled:true}};
 }
 assert(env.RESEND_API_KEY&&env.RESEND_FROM&&env.RESTAURANT_EMAIL,'NOTIFICATION_CONFIG','Configurare Resend, mittente e destinatario interno',503);
 return {from:env.RESEND_FROM,to:[demo?demoEmail:internal?env.RESTAURANT_EMAIL:order.email],
  subject:prefix+(internal?`[${order.number}] ${order.mode==='delivery'?'Consegna':'Ritiro'} ${order.requested_date} ${order.choice==='asap'?'Prima possibile':order.requested_time}`:(lang==='en'?`Hata San · Order ${order.number} received`:`Hata San · Ordine ${order.number} ricevuto`)),
  text:(demo?(lang==='en'?'DEMONSTRATION ONLY. No real order will be prepared.\n\n':'SOLO DIMOSTRAZIONE. Nessun ordine reale verrà preparato.\n\n'):internal?'':lang==='en'?'Your order has been received and automatically accepted. We will contact you if changes are needed. The time is your request, not a guaranteed estimate.\n\n':'Ordine ricevuto e accettato automaticamente. Ti contatteremo in caso di problemi o modifiche. L’orario è una richiesta, non una stima garantita.\n\n')+summary(order,items,lang),
  tags:[{name:'notification_id',value:order.id+'_'+channel}]};
}
async function record(env,n,status,error='',extra={}) {
 const statements=[env.DB.prepare(`UPDATE notifications SET status=?,last_error=?,lease_until=0,updated_at=?,provider_id=COALESCE(?,provider_id),next_attempt=?,delivery_status=COALESCE(delivery_status,?) WHERE id=? AND claim=?`).bind(status,error.slice(0,300),iso(),extra.providerId||null,extra.next||0,extra.deliveryStatus||null,n.id,n.claim),env.DB.prepare('INSERT INTO notification_attempts(notification_id,attempted_at,result,detail) VALUES(?,?,?,?)').bind(n.id,iso(),status,error.slice(0,300))];
 await env.DB.batch(statements);
}
export async function dispatchOne(env,id) {
 const now=Date.now(),claim=crypto.randomUUID();
 // A lost Telegram acknowledgement cannot safely be retried: Bot API has no idempotency key.
 await env.DB.prepare(`UPDATE notifications SET status='unknown',last_error='Esito ambiguo: verificare sul provider prima di qualsiasi reinvio',updated_at=? WHERE id=? AND status='processing' AND lease_until<? AND (channel='telegram' OR first_attempt<?)`).bind(iso(),id,now,now-23*3600000).run();
 const n=await env.DB.prepare(`UPDATE notifications SET status='processing',claim=?,lease_until=?,updated_at=? WHERE id=? AND ((status IN ('pending','retry','blocked') AND next_attempt<=?) OR (status='processing' AND lease_until<?)) RETURNING *`).bind(claim,now+60000,iso(),id,now,now).first();
 if(!n)return;
 if(n.first_attempt&&n.first_attempt<now-23*3600000){await record(env,n,'unknown','Finestra di idempotenza scaduta: verificare il provider');return;}
 let payload;
 try {
  if(n.payload)payload=JSON.parse(n.payload);
  else{
   const order=await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(n.order_id).first();
   const items=(await env.DB.prepare('SELECT * FROM order_items WHERE order_id=?').bind(n.order_id).all()).results;
   payload=notificationPayload(n.channel,order,items,env);
   await env.DB.prepare('UPDATE notifications SET payload=? WHERE id=? AND claim=?').bind(JSON.stringify(payload),id,claim).run();
  }
  assert(n.channel==='telegram'?env.TELEGRAM_BOT_TOKEN:env.RESEND_API_KEY,'NOTIFICATION_CONFIG','Segreto notifica mancante',503);
 }catch{await record(env,n,'blocked','Configurazione notifica incompleta',{next:now+300000});return;}
 const attempt=await env.DB.prepare('UPDATE notifications SET first_attempt=COALESCE(first_attempt,?),attempts=attempts+1 WHERE id=? AND claim=? RETURNING first_attempt,attempts').bind(now,n.id,n.claim).first();
 if(!attempt)return;Object.assign(n,attempt);
 const telegram=n.channel==='telegram';
 let response,data;
 try{
  response=await fetch(telegram?`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`:'https://api.resend.com/emails',{
   method:'POST',headers:{'Content-Type':'application/json',...(!telegram?{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Idempotency-Key':n.id}:{})},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)
  });
  data=await response.json();
 }catch{
  await record(env,n,telegram?'unknown':n.attempts>=8?'failed':'retry','Connessione interrotta; esito del provider incerto',{next:now+60000});return;
 }
 if(response.ok&&(!telegram||data.ok)&&((telegram?data.result?.message_id:data.id))){
  const providerId=String(telegram?data.result.message_id:data.id);
  await record(env,n,'sent','',{providerId});
  // Reconcile events that arrived before the send acknowledgement was persisted.
  if(!telegram)await reconcile(env,providerId);
 }else{
  const status=telegram?data.error_code:response.status;
  const temporary=status===429||status>=500;
  const next=now+Math.max(Number(response.headers.get('Retry-After'))*1000||0,Number(data.parameters?.retry_after)*1000||0,Math.min(3600000,15000*2**n.attempts));
  await record(env,n,telegram&&status>=500?'unknown':temporary&&n.attempts<8?'retry':'failed',`Provider HTTP ${status}`,{next});
 }
}
export async function drain(env,orderId) {
 const query=orderId?env.DB.prepare('SELECT id FROM notifications WHERE order_id=?').bind(orderId):env.DB.prepare(`SELECT id FROM notifications WHERE (status IN ('pending','retry','blocked') AND next_attempt<=?) OR (status='processing' AND lease_until<?) ORDER BY next_attempt LIMIT 3`).bind(Date.now(),Date.now());
 const results=await Promise.allSettled((await query.all()).results.map(row=>dispatchOne(env,row.id)));
 if(results.some(r=>r.status==='rejected'))console.error('Notification dispatch interrupted; persisted leases will be recovered');
}
export async function reconcile(env,providerId) {
 // Delivery is terminal success; later delay/sent events must not downgrade it.
 const events=(await env.DB.prepare('SELECT type,created_at FROM provider_events WHERE provider_id=? ORDER BY created_at').bind(providerId).all()).results;
 let state=null,at=null;
 for(const e of events){
  const type=e.type.replace('email.','');
  if(['sent','delivered','delivery_delayed','bounced','failed','complained','suppressed'].includes(type)){
   if(state==='delivered'&&['sent','delivery_delayed'].includes(type))continue;
   state=type;at=e.created_at;
  }
 }
 if(state)await env.DB.prepare('UPDATE notifications SET delivery_status=?,event_at=?,updated_at=? WHERE provider_id=? AND channel!=?').bind(state,at,iso(),providerId,'telegram').run();
}
export async function resendWebhook(request,env) {
 assert(env.RESEND_WEBHOOK_SECRET,'WEBHOOK_CONFIG','Webhook non configurato',503);
 const raw=new TextDecoder().decode(await readLimited(request,65536));
 const id=request.headers.get('svix-id'),timestamp=request.headers.get('svix-timestamp'),signatures=request.headers.get('svix-signature')||'';
 assert(id&&id.length<200&&/^\d+$/.test(timestamp||'')&&Math.abs(Date.now()/1000-Number(timestamp))<=300,'BAD_SIGNATURE','Firma non valida',401);
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 let valid=false;
 try{
  const key=await crypto.subtle.importKey('raw',bytes(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/,'')),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  for(const s of signatures.split(' '))if(s.startsWith('v1,')&&await crypto.subtle.verify('HMAC',key,bytes(s.slice(3)),enc.encode(`${id}.${timestamp}.${raw}`)))valid=true;
 }catch{}
 assert(valid,'BAD_SIGNATURE','Firma non valida',401);
 const e=JSON.parse(raw);assert(typeof e.data?.email_id==='string'&&typeof e.type==='string'&&Number.isFinite(Date.parse(e.created_at)),'VALIDATION','Evento non valido');
 const tag=e.data.tags?.notification_id||(Array.isArray(e.data.tags)?e.data.tags.find(t=>t.name==='notification_id')?.value:null);
 const statements=[env.DB.prepare('INSERT OR IGNORE INTO provider_events(id,provider_id,type,created_at) VALUES(?,?,?,?)').bind(id,e.data.email_id,e.type,new Date(e.created_at).toISOString())];
 if(tag)statements.push(env.DB.prepare('UPDATE notifications SET provider_id=COALESCE(provider_id,?) WHERE id=? AND channel!=?').bind(e.data.email_id,tag,'telegram'));
 await env.DB.batch(statements);await reconcile(env,e.data.email_id);
 return new Response('ok');
}
