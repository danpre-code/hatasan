'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),price=n=>(n/100).toLocaleString('it-IT',{style:'currency',currency:'EUR'});
const dateRome=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date());
const plus=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
let cat=null,exceptions={},orderMap=new Map(),cursor=0,polling=false,sessionExpired=false,detailId=null,sound=null,soundEnabled=false,activeTab='orders',lastIssues=0,reloadRequested=false;
async function api(path,options={}){
 const r=await fetch('/api/staff/'+path,{...options,headers:{'Content-Type':'application/json',...options.headers},cache:'no-store',signal:AbortSignal.timeout(15000),redirect:'error'});
 if(r.status===401||r.status===403){sessionExpired=true;$('login').hidden=false;throw Error('Sessione scaduta. Accedi nuovamente.');}
 let data;try{data=await r.json();}catch{throw Error('Risposta non valida. Riprova.');}
 if(!r.ok)throw Error(data.message||'Errore del servizio');return data;
}
function report(e){$('error').textContent=e.message;}
function range(){const today=dateRome(),p=$('period').value;return p==='date'?{from:$('filter-date').value||today,to:$('filter-date').value||today}:p==='today'?{from:today,to:today}:p==='future'?{from:plus(today,1),to:plus(today,30)}:{from:today,to:plus(today,30)};}
function inRange(o){const r=range();return o.requested_date>=r.from&&o.requested_date<=r.to;}
async function initialOrders(){
 if(polling){reloadRequested=true;return;}polling=true;
 try{
  const r=range();let after='',initialCursor=null,nextMap=new Map();
  do{const data=await api('orders?'+new URLSearchParams({...r,...(after?{after}:{})}));if(initialCursor===null)initialCursor=data.cursor;for(const o of data.orders)nextMap.set(o.id,o);after=data.next;}while(after);
  orderMap=nextMap;cursor=initialCursor;renderOrders();connected();
 }catch(e){disconnected(e);}finally{polling=false;if(reloadRequested){reloadRequested=false;initialOrders();}}
}
function connected(){$('status').textContent='Connesso · ultimo aggiornamento riuscito: '+new Date().toLocaleTimeString('it-IT');$('error').textContent='';}
function disconnected(e){$('status').textContent='Connessione interrotta · riprovo automaticamente. Gli ordini visualizzati potrebbero non essere aggiornati.';report(e);}
async function poll(){
 if(polling||sessionExpired)return;polling=true;
 try{
  let more;do{const data=await api('orders?since='+cursor);let beep=false;
   for(const o of data.orders){if(inRange(o)){if(!orderMap.has(o.id)&&!o.seen_at)beep=true;orderMap.set(o.id,o);}else orderMap.delete(o.id);}
   cursor=data.cursor;more=data.more;if(beep)playSound();
  }while(more);
  renderOrders();connected();if(detailId&&$('order-detail').open)await showDetail(detailId,false);
  if(Date.now()-lastIssues>30000){await loadIssues();lastIssues=Date.now();}
 }catch(e){disconnected(e);}finally{polling=false;if(reloadRequested){reloadRequested=false;initialOrders();}}
}
function renderOrders(){
 const mode=$('filter-mode').value,seen=$('filter-seen').value;
 const list=[...orderMap.values()].filter(o=>inRange(o)&&(!mode||mode===o.mode)&&(!seen||(seen==='seen')===!!o.seen_at)).sort((a,b)=>(a.requested_date+a.requested_time+a.created_at).localeCompare(b.requested_date+b.requested_time+b.created_at));
 let day='';$('orders-list').innerHTML=list.map(o=>{
  const heading=day!==o.requested_date?`<h2>${o.requested_date===dateRome()?'Oggi':'Programmati · '+esc(o.requested_date)}</h2>`:'';day=o.requested_date;
  return `${heading}<article class="order-card ${o.seen_at?'':'unseen'}"><div class="line"><span class="number">${esc(o.number)} ${o.is_demo?'<span class="badge">DEMO</span>':''}</span><strong>${price(o.total_cents)}</strong></div><p class="meta">${o.mode==='delivery'?'Consegna':'Ritiro'} · ${esc(o.requested_date)} · ${o.choice==='asap'?'Il prima possibile (richiesto)':esc(o.requested_time)+' (richiesto)'}</p><p>${esc(o.customer_name)}</p><div class="line"><span>${o.seen_at?'Visto da '+esc(o.seen_by)+' · '+esc(new Date(o.seen_at).toLocaleTimeString('it-IT')):'Nuovo · da vedere'}</span><div><button data-detail="${o.id}">Dettaglio</button> ${o.seen_at?'':`<button data-seen="${o.id}">Visto</button>`}</div></div></article>`;
 }).join('')||'<p>Nessun ordine per questi filtri.</p>';
}
async function seen(id){try{await api('orders/'+id+'/seen',{method:'POST',body:'{}'});await poll();}catch(e){report(e);}}
async function showDetail(id,open=true){
 try{
  const {order:o,notifications}=await api('orders/'+id);detailId=id;
  $('detail-body').innerHTML=`<h2>${esc(o.number)}</h2>${o.is_demo?'<p class="badge">DEMO — nessun ordine reale da preparare</p>':''}<p>${o.mode==='delivery'?'Consegna':'Ritiro'} · ${esc(o.requested_date)} · ${o.choice==='asap'?'Il prima possibile · nessuna stima':esc(o.requested_time)+' (richiesto)'}</p><p>${esc(o.customer_name)}<br><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a><br><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></p><p class="detail-text">${esc(o.address)}\n${esc(o.directions)}</p><div>${o.items.map(i=>`<div class="menu-row"><span><strong>${i.quantity} × ${esc(i.name_it)}</strong><br>${esc(i.note)}${i.allergens?'<br>Allergeni: '+esc(i.allergens):''}</span><strong>${price(i.price_cents*i.quantity)}</strong></div>`).join('')}</div><p class="detail-text">Note / allergie indicate dal cliente: ${esc(o.notes||'—')}</p><p>Subtotale ${price(o.subtotal_cents)} · Consegna ${price(o.delivery_cents)}<br><strong>Totale ${price(o.total_cents)}</strong></p><p>${o.seen_at?'Visto da '+esc(o.seen_by)+' · '+esc(o.seen_at):`<button data-seen="${o.id}">Visto</button>`}</p><h3>Notifiche</h3>${notifications.map(n=>`<p>${esc(n.channel)}: ${esc(n.status)} · tentativi ${n.attempts} · evento email: ${esc(n.delivery_status||'in attesa')}<br>${esc(n.last_error||'')}</p>`).join('')}`;
  if(open&&!$('order-detail').open)$('order-detail').showModal();
 }catch(e){report(e);}
}
function playSound(){if(!soundEnabled||!sound)return;const osc=sound.createOscillator(),gain=sound.createGain();osc.connect(gain);gain.connect(sound.destination);gain.gain.value=.12;osc.frequency.value=740;osc.start();osc.stop(sound.currentTime+.25);}
$('sound').onclick=async()=>{if(!sound)sound=new AudioContext();await sound.resume();soundEnabled=!soundEnabled;$('sound').textContent=soundEnabled?'Disattiva avviso sonoro':'Attiva avviso sonoro';$('sound').setAttribute('aria-pressed',String(soundEnabled));playSound();};
async function loadCatalogue(){cat=await api('catalogue');renderMenu();}
function renderMenu(){
 const search=$('staff-search').value.toLowerCase(),archived=$('show-archived').checked;
 $('menu-list').innerHTML=cat.categories.filter(c=>archived||!c.archived).map(c=>`<h2>${esc(c.name_it)} ${c.archived?'(archiviata)':''} <button data-category="${c.id}">Modifica categoria</button></h2>`+cat.dishes.filter(d=>d.category_id===c.id&&(archived||!d.archived)&&(!search||(d.name_it+' '+d.name_en).toLowerCase().includes(search))).map(d=>`<div class="menu-row ${d.archived?'archived':''}"><span>${esc(d.name_it)} / ${esc(d.name_en)}<br>${price(d.price_cents)} · ${d.archived?'Archiviato':d.available?'Disponibile':'Esaurito'}</span><button data-available="${d.id}">${d.available?'Segna esaurito':'Segna disponibile'}</button><button data-dish="${d.id}">Modifica</button></div>`).join('')).join('');
}
let editing=null;
function field(name,label,value,type='text',extra=''){return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;}
function editor(kind,id){
 const category=kind==='categories';const value=structuredClone(cat[kind].find(d=>d.id===id)||{id:crypto.randomUUID(),name_it:'',name_en:'',position:0,archived:0,...(!category?{category_id:cat.categories.find(c=>!c.archived)?.id||'',description_it:'',description_en:'',price_cents:100,allergens:'',image_url:'',available:1}:{})});editing={kind,value,revision:cat.revision};
 $('editor-title').textContent=category?'Categoria':'Piatto';$('editor-error').textContent='';
 $('editor-fields').innerHTML=field('name_it','Nome italiano *',value.name_it,'text','required maxlength="160"')+field('name_en','Nome inglese *',value.name_en,'text','required maxlength="160"')+field('position','Ordinamento',value.position,'number','min="0" max="10000" required')+`<label class="check"><input name="archived" type="checkbox" ${value.archived?'checked':''}>Archiviato</label>`+(category?'':`<label>Categoria<select name="category_id">${cat.categories.filter(c=>!c.archived).map(c=>`<option value="${c.id}" ${c.id===value.category_id?'selected':''}>${esc(c.name_it)}</option>`).join('')}</select></label>`+field('price','Prezzo in euro *',(value.price_cents/100).toFixed(2),'number','min="0.01" max="1000" step="0.01" required')+`<label class="wide">Descrizione italiana<textarea name="description_it" maxlength="2000">${esc(value.description_it)}</textarea></label><label class="wide">Descrizione inglese<textarea name="description_en" maxlength="2000">${esc(value.description_en)}</textarea></label>`+field('allergens','Allergeni (dichiarati dal ristorante)',value.allergens,'text','maxlength="500"')+`<label class="check"><input name="available" type="checkbox" ${value.available?'checked':''}>Disponibile</label>`+field('image_url','Foto corrente (percorso)',value.image_url,'text','readonly')+`<label>Carica / sostituisci foto (max 5 MB)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>`);
 $('editor').showModal();
}
$('editor-close').onclick=()=>$('editor').close();
$('editor-form').onsubmit=async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;
 try{
  const f=new FormData(e.target),v={...editing.value,name_it:f.get('name_it'),name_en:f.get('name_en'),position:Number(f.get('position')),archived:f.has('archived')?1:0};
  if(editing.kind==='dishes'){
   Object.assign(v,{category_id:f.get('category_id'),price_cents:Math.round(Number(f.get('price'))*100),description_it:f.get('description_it'),description_en:f.get('description_en'),allergens:f.get('allergens'),available:f.has('available')?1:0});
   const photo=f.get('photo');if(photo?.size){if(photo.size>5*1024*1024)throw Error('Foto troppo grande: massimo 5 MB');v.image_url=(await api('images',{method:'POST',headers:{'Content-Type':photo.type},body:photo})).url;}
  }
  await api(editing.kind,{method:'PUT',body:JSON.stringify({revision:editing.revision,value:v})});await loadCatalogue();$('editor').close();
 }catch(e){$('editor-error').textContent=e.message;}finally{button.disabled=false;}
};
const weekdays=['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'];
function formatPeriods(p){return p.map(a=>a.join('-')).join(', ');}
function parsePeriods(s){return s.trim()?s.split(',').map(p=>{const pair=p.trim().split('-').map(t=>t.trim());if(pair.length!==2||pair.some(t=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))throw Error('Intervalli: usare HH:MM-HH:MM, separati da virgola');return pair;}):[];}
function renderSettings(){
 const s=cat.settings;exceptions=structuredClone(s.exceptions);
 $('weekly').innerHTML=weekdays.map((day,i)=>field('week-'+i,day,formatPeriods(s.weekly[i]||[]),'text','id="week-'+i+'"')).join('');
 for(const [id,value]of Object.entries({'lead-pickup':s.leadMinutes.pickup,'lead-delivery':s.leadMinutes.delivery,'max-days':s.maxDays,'slot-minutes':s.slotMinutes,'restaurant-lat':s.delivery.latitude??'','restaurant-lon':s.delivery.longitude??''}))$(id).value=value;
 $('asap').checked=s.asap;$('delivery-enabled').checked=s.delivery.enabled;$('settings-confirmed').checked=s.confirmed;renderExceptions();
}
function renderExceptions(){$('exceptions').innerHTML=Object.entries(exceptions).sort(([a],[b])=>a.localeCompare(b)).map(([d,p])=>`<div class="exception"><span>${d} · ${esc(formatPeriods(p)||'Chiuso')}</span><button type="button" data-remove-exception="${d}">Rimuovi eccezione</button></div>`).join('')||'<p>Nessuna eccezione.</p>';}
$('add-exception').onclick=()=>{
 try{const from=$('exception-from').value,to=$('exception-to').value||from,periods=parsePeriods($('exception-periods').value);if(!from||to<from||to>plus(from,365))throw Error('Scegli un intervallo valido, massimo un anno');for(let d=from;d<=to;d=plus(d,1))exceptions[d]=periods;renderExceptions();}catch(e){report(e);}
};
let settingsRevision=null;
$('settings-form').onsubmit=async e=>{
 e.preventDefault();e.submitter.disabled=true;
 try{const value={...cat.settings,weekly:Object.fromEntries(weekdays.map((_,i)=>[i,parsePeriods($('week-'+i).value)])),exceptions,leadMinutes:{pickup:Number($('lead-pickup').value),delivery:Number($('lead-delivery').value)},maxDays:Number($('max-days').value),slotMinutes:Number($('slot-minutes').value),asap:$('asap').checked,confirmed:$('settings-confirmed').checked,delivery:{...cat.settings.delivery,enabled:$('delivery-enabled').checked,latitude:$('restaurant-lat').value===''?null:Number($('restaurant-lat').value),longitude:$('restaurant-lon').value===''?null:Number($('restaurant-lon').value)}};
  await api('settings',{method:'PUT',body:JSON.stringify({revision:settingsRevision,value})});await loadCatalogue();settingsRevision=cat.revision;renderSettings();$('settings-result').textContent='Impostazioni salvate e pubblicate.';
 }catch(e){$('settings-result').textContent=e.message;}finally{e.submitter.disabled=false;}
};
async function loadIssues(){const data=await api('notifications');$('issue-count').textContent=data.issues.length?'('+data.issues.length+')':'';$('issues-list').innerHTML=data.issues.map(n=>`<article class="issue"><h3>${esc(n.number)} · ${esc(n.channel)}</h3><p>${esc(n.status)} · ${esc(n.delivery_status||'')} · tentativi ${n.attempts}<br>${esc(n.last_error||'')}</p><button data-detail="${n.order_id}">Apri ordine</button> ${['failed','blocked'].includes(n.status)?`<button data-retry="${esc(n.id)}">Riprova invio</button>`:''}</article>`).join('')||'<p>Nessun problema persistente rilevato.</p>';}
async function tab(name){
 activeTab=name;for(const section of document.querySelectorAll('main>section'))section.hidden=section.id!=='tab-'+name;for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===name);
 try{if(name==='menu'||name==='settings'){await loadCatalogue();if(name==='settings'){settingsRevision=cat.revision;renderSettings();}}if(name==='notifications')await loadIssues();}catch(e){report(e);}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 try{
  if(b.dataset.tab)await tab(b.dataset.tab);
  if(b.dataset.detail)await showDetail(b.dataset.detail);
  if(b.dataset.seen)await seen(b.dataset.seen);
  if(b.dataset.dish)editor('dishes',b.dataset.dish);
  if(b.dataset.category)editor('categories',b.dataset.category);
  if(b.dataset.available){const d=cat.dishes.find(d=>d.id===b.dataset.available);await api('dishes',{method:'PUT',body:JSON.stringify({revision:cat.revision,value:{...d,available:d.available?0:1}})});await loadCatalogue();}
  if(b.dataset.removeException){delete exceptions[b.dataset.removeException];renderExceptions();}
  if(b.dataset.retry){b.disabled=true;await api('notifications/retry',{method:'POST',body:JSON.stringify({id:b.dataset.retry})});await loadIssues();}
 }catch(e){report(e);}finally{b.disabled=false;}
});
$('new-dish').onclick=()=>editor('dishes');$('new-category').onclick=()=>editor('categories');$('refresh-menu').onclick=()=>loadCatalogue().catch(report);$('staff-search').oninput=renderMenu;$('show-archived').onchange=renderMenu;
$('detail-close').onclick=()=>{$('order-detail').close();detailId=null;};$('order-detail').addEventListener('close',()=>{detailId=null;});
for(const id of ['period','filter-date'])$(id).onchange=initialOrders;for(const id of ['filter-mode','filter-seen'])$(id).onchange=renderOrders;
window.addEventListener('online',poll);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
(async()=>{
 try{const identity=await api('session');$('identity').textContent=identity.email+' · sessione fino alle '+new Date(identity.expires*1000).toLocaleTimeString('it-IT');$('filter-date').value=dateRome();await initialOrders();await loadIssues();const order=new URL(location.href).searchParams.get('order');if(order)await showDetail(order);}catch(e){report(e);}
 async function tick(){await poll();setTimeout(tick,document.hidden?30000:8000);}setTimeout(tick,8000);
})();
