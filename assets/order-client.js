/* Shared customer checkout; personal details stay in this tab's session storage. */
const orderEnglish=document.documentElement.lang.startsWith('en');
const orderT=(it,en)=>orderEnglish?en:it;
function escapeOrderHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let orderCatalogue=null,orderOnline=false,orderAvailability=null,orderBusy=false,orderPending=null,orderDraftReady=false,checkoutSelection=null,menuRequest=0,availabilityRequest=0,orderPreferredSelection=null;
const orderStorage={get(k){try{return JSON.parse(sessionStorage.getItem(k));}catch{return null;}},set(k,v){try{sessionStorage.setItem(k,JSON.stringify(v));}catch{}}};
async function orderApi(path,options={}){
 const r=await fetch(path,{...options,headers:{'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(20000),cache:'no-store'});
 let result;try{result=await r.json();}catch{throw Object.assign(Error(orderT('Servizio non disponibile. Riprova.','Service unavailable. Please retry.')),{status:r.status});}
 if(!r.ok)throw Object.assign(Error(result.message||'Errore / Error'),{status:r.status,code:result.code});return result;
}
function persistOrderDraft(){
 if(!orderDraftReady)return;
 const fields={};for(const id of ['cust-name','cust-email','cust-phone','cust-address','cust-directions','cust-notes'])fields[id]=document.getElementById(id)?.value||'';
 const selection=selectionFromForm();
 orderStorage.set('hs-draft',{cart,fields,mode:serviceMode,selection:selection.date&&selection.time?selection:orderPreferredSelection});
 updateOrderAddressSummary();
}
function buildOrderMenu(c){
 return c.categories.filter(cat=>/^[a-z0-9-]+$/.test(cat.id)).map(cat=>({id:cat.id,title:cat['name_'+(orderEnglish?'en':'it')],items:c.dishes.filter(d=>d.category_id===cat.id&&/^[a-z0-9-]+$/.test(d.id)).map(d=>({...d,name:d['name_'+(orderEnglish?'en':'it')],desc:d['description_'+(orderEnglish?'en':'it')],price:d.price_cents/100}))}));
}
async function loadOrderMenu(){
 const requestId=++menuRequest;
 try{
  const c=await orderApi('/api/menu');if(requestId!==menuRequest)return;orderCatalogue=c;orderOnline=true;menuData=buildOrderMenu(c);
  DELIVERY_FEE=c.rules.feeCents/100;MIN_DELIVERY_ORDER=c.rules.minimumCents/100;
  try{localStorage.setItem('hs-last-menu',JSON.stringify(c));}catch{}
  document.getElementById('catalogue-status').textContent=(c.demo?orderT('DEMO · Solo ordini di prova con l’email concordata. ','DEMO · Test orders only, using the agreed email address. '):'')+(c.orderingEnabled?orderT('Ordini online · Orari richiesti, soggetti a eventuali modifiche comunicate dal ristorante.','Online ordering · Requested times; the restaurant will contact you if changes are needed.'):orderT('Menu consultabile. Gli ordini saranno attivati dopo la conferma delle impostazioni da parte del ristorante.','Browse the menu. Ordering will open once the restaurant confirms its settings.'));
 }catch{
  if(requestId!==menuRequest)return;orderOnline=false;
  if(!orderCatalogue){try{orderCatalogue=JSON.parse(localStorage.getItem('hs-last-menu'));if(orderCatalogue)menuData=buildOrderMenu(orderCatalogue);}catch{}}
  document.getElementById('catalogue-status').textContent=orderT('Connessione non disponibile: ultimo menu salvato, solo consultazione. Carrello e dati conservati.','Connection unavailable: last saved menu, browsing only. Cart and details preserved.');
 }
 renderCategoryNav();renderMenu();renderCart();
}
function orderDateOptions(a){
 return a.days.map(d=>`<option value="${d.date}">${escapeOrderHtml(new Intl.DateTimeFormat(orderEnglish?'en-GB':'it-IT',{dateStyle:'full',timeZone:'Europe/Rome'}).format(new Date(d.date+'T12:00:00Z')))}</option>`).join('');
}
function orderTimeOptions(a,date,compact=false){
 const d=a?.days.find(d=>d.date===date);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date(a?.serverTime||Date.now()));
 return (a?.asap&&date===today?'<option value="asap">'+(compact?orderT('Il prima possibile','As soon as possible'):orderT('Il prima possibile · nessuna stima garantita','As soon as possible · no guaranteed estimate'))+'</option>':'')+(d?.slots||[]).map(t=>`<option value="${t}">${t}</option>`).join('');
}
function applyOrderAvailability(a){
 const day=document.getElementById('order-date'),date=orderPreferredSelection?.date||day.value;
 orderAvailability=a;day.innerHTML=orderDateOptions(a);
 if(a.days.some(d=>d.date===date))day.value=date;
 populateOrderSlots(orderPreferredSelection?.time);orderPreferredSelection=null;
}
async function loadAvailability(){
 const requestId=++availabilityRequest,mode=serviceMode;
 try{
  const a=await orderApi('/api/availability?mode='+mode);
  if(requestId!==availabilityRequest||mode!==serviceMode)return;
  applyOrderAvailability(a);
 }catch{if(requestId!==availabilityRequest||mode!==serviceMode)return;orderAvailability=null;document.getElementById('time-slot-select').innerHTML='<option value="">'+orderT('Orari non disponibili','Times unavailable')+'</option>';}
}
function populateOrderSlots(preferredTime){
 const select=document.getElementById('time-slot-select'),date=document.getElementById('order-date').value,old=select.value;
 select.innerHTML=orderTimeOptions(orderAvailability,date);
 const time=preferredTime||old;
 if([...select.options].some(o=>o.value===time))select.value=time;
 if(!select.options.length)select.innerHTML='<option value="">'+orderT('Nessuna fascia disponibile','No times available')+'</option>';
 selectedTime=(date?date+' · ':'')+(select.selectedOptions[0]?.textContent||'');renderCart();
}
function selectionFromForm(){const time=document.getElementById('time-slot-select').value;return {choice:time==='asap'?'asap':'scheduled',date:document.getElementById('order-date').value,time};}
function selectionLabel(s){return `${serviceMode==='delivery'?orderT('Consegna','Delivery'):orderT('Ritiro in Via Augusto Murri, 77','Pickup at Via Augusto Murri, 77')} · ${s.date} · ${s.choice==='asap'?orderT('Il prima possibile (nessuna stima)','As soon as possible (no estimate)'):s.time+' '+orderT('(richiesto)','(requested)')}`;}
function checkoutReview(){
 const items=Object.values(cart),subtotal=items.reduce((sum,c)=>sum+Math.round(c.item.price*100)*c.qty,0),fee=serviceMode==='delivery'?Math.round(DELIVERY_FEE*100):0;
 document.getElementById('checkout-review').textContent=[...(orderCatalogue?.demo?[orderT('DEMO — ordine di prova, nessuna preparazione reale','DEMO — test order, no real preparation')]:[]),selectionLabel(checkoutSelection),...items.map(c=>`${c.qty} × ${c.item.name} — ${formatPrice(c.item.price*c.qty)}${c.note?'\n  '+c.note:''}`),orderT('Subtotale: ','Subtotal: ')+formatPrice(subtotal/100),orderT('Consegna: ','Delivery: ')+formatPrice(fee/100),orderT('Totale: ','Total: ')+formatPrice((subtotal+fee)/100)].join('\n');
 document.getElementById('checkout-modal-total').textContent=formatPrice((subtotal+fee)/100);
}
async function openCheckoutModal(){
 if(!Object.keys(cart).length)return;
 if(!orderPending)await loadAvailability();
 checkoutSelection=orderPending?.selection||selectionFromForm();
 document.getElementById('choose-new-time').hidden=true;
 document.getElementById('delivery-address-fields').classList.toggle('hidden',serviceMode!=='delivery');
 document.getElementById('cust-address').required=serviceMode==='delivery';
 document.getElementById('directions-field').hidden=serviceMode!=='delivery';
 document.getElementById('checkout-summary-tag').textContent=selectionLabel(checkoutSelection);
 checkoutReview();
 const modal=document.getElementById('checkout-modal');modal.classList.remove('hidden');modal.classList.add('flex');
 document.getElementById('checkout-error').textContent=orderPending?orderT('Invio precedente da verificare. Riprova: lo stesso tentativo non crea un duplicato.','Previous submission needs checking. Retry: the same attempt will not create a duplicate.'):'';
 document.getElementById('cust-name').focus();
 lockPendingForm();
}
function lockPendingForm(){
 const pending=!!orderPending;
 for(const field of document.querySelectorAll('#checkout-form input,#checkout-form textarea'))field.disabled=pending;
 document.getElementById('edit-checkout-setup').disabled=pending||orderBusy;
 const btn=document.querySelector('#checkout-form button[type=submit]');btn.disabled=orderBusy;btn.textContent=orderBusy?orderT('Invio…','Sending…'):pending?orderT('Verifica / ritenta lo stesso ordine','Check / retry the same order'):orderT('Conferma e invia ordine','Confirm and place order');
}
async function submitOrder(event){
 event.preventDefault();if(orderBusy)return;
 const errorEl=document.getElementById('checkout-error');
 if(!orderPending){
  if(!orderOnline||!orderCatalogue?.orderingEnabled){errorEl.textContent=orderT('Ordini non disponibili. Carrello e dati conservati.','Ordering unavailable. Cart and details preserved.');return;}
  const get=id=>document.getElementById(id).value.trim(),items=Object.values(cart).map(c=>({id:c.item.id,quantity:c.qty,priceCents:Math.round(c.item.price*100),note:c.note}));
  orderPending={key:crypto.randomUUID(),language:orderEnglish?'en':'it',revision:orderCatalogue.revision,mode:serviceMode,selection:checkoutSelection,customer:{name:get('cust-name'),email:get('cust-email'),phone:get('cust-phone'),address:get('cust-address'),directions:get('cust-directions')},notes:get('cust-notes'),items,totalCents:items.reduce((sum,i)=>sum+i.quantity*i.priceCents,0)+(serviceMode==='delivery'?Math.round(DELIVERY_FEE*100):0)};
  orderStorage.set('hs-pending',orderPending);
 }
 orderBusy=true;lockPendingForm();errorEl.textContent='';
 try{
  const {key,...payload}=orderPending;
  const result=await orderApi('/api/orders',{method:'POST',headers:{'Idempotency-Key':key},body:JSON.stringify(payload)});
  orderPending=null;orderStorage.set('hs-pending',null);orderStorage.set('hs-receipt',result.order);
  cart={};persistOrderDraft();renderMenu();renderCart();closeCheckoutModal();showOrderConfirmation(result.order);
 }catch(error){
  if((error.status>=400&&error.status<500&&error.code!=='IDEMPOTENCY_CONFLICT')||['ORDERING_DISABLED','DELIVERY_UNVERIFIABLE','DELIVERY_CONFIG','DB_CONFIG','DEMO_CONFIG'].includes(error.code)){
   orderPending=null;orderStorage.set('hs-pending',null);
   if(error.code==='MENU_CHANGED'){document.getElementById('review-cart').hidden=false;await loadOrderMenu();}
   if(error.code==='SLOT_CHANGED'){await loadAvailability();document.getElementById('choose-new-time').hidden=false;}
  }
  errorEl.textContent=error.message+'\n'+orderT('Carrello e dati conservati.','Cart and details preserved.');
 }finally{orderBusy=false;lockPendingForm();}
}
async function reviewChangedCart(){
 await loadOrderMenu();if(!orderOnline)return;
 for(const [id,c]of Object.entries(cart)){const d=findDishById(id);if(!d?.available)delete cart[id];else c.item=d;}
 document.getElementById('review-cart').hidden=true;document.getElementById('checkout-error').textContent=orderT('Carrello aggiornato. Controlla il riepilogo prima di inviare.','Cart updated. Review the summary before submitting.');
 renderMenu();renderCart();checkoutReview();
}
function showOrderConfirmation(o){
 const el=document.getElementById('order-confirmation');el.replaceChildren();el.hidden=false;
 const title=document.createElement('h2');title.textContent=(o.is_demo?orderT('Ordine di prova: ','Test order: '):orderT('Ordine ricevuto: ','Order received: '))+o.number;el.append(title);
 const p=document.createElement('p');p.textContent=o.is_demo?orderT('Dimostrazione completata. Nessun ordine reale verrà preparato.','Demonstration complete. No real order will be prepared.'):orderT('Accettato automaticamente. Il ristorante ti contatterà in caso di problemi o modifiche.','Automatically accepted. The restaurant will contact you if changes are needed.');el.append(p);
 const pre=document.createElement('div');pre.style.whiteSpace='pre-line';pre.textContent=[o.customer_name,o.email,o.phone,o.address,o.directions,`${o.mode==='delivery'?orderT('Consegna','Delivery'):orderT('Ritiro','Pickup')} · ${o.requested_date} · ${o.choice==='asap'?orderT('Il prima possibile (nessuna stima)','As soon as possible (no estimate)'):o.requested_time+orderT(' (richiesto)',' (requested)')}`,...o.items.map(i=>`${i.quantity} × ${i[orderEnglish?'name_en':'name_it']} · ${formatPrice(i.price_cents*i.quantity/100)}${i.note?'\n'+i.note:''}`),o.notes,orderT('Consegna: ','Delivery: ')+formatPrice(o.delivery_cents/100),orderT('Totale: ','Total: ')+formatPrice(o.total_cents/100)].filter(Boolean).join('\n');el.append(pre);
 const a=document.createElement('a');a.textContent=orderT('Informazioni e assistenza su WhatsApp','Information and help on WhatsApp');a.href='https://wa.me/393758067748?text='+encodeURIComponent(orderT('Informazioni sull’ordine ','Information about order ')+o.number);a.target='_blank';a.rel='noopener';if(!o.is_demo)el.append(a);
 const close=document.createElement('button');close.type='button';close.className='order-button';close.textContent=orderT('Chiudi','Close');close.onclick=()=>{el.hidden=true;orderStorage.set('hs-receipt',null);};el.append(document.createElement('br'),close);el.focus();
}

function guardOrderChange(){
 if(!orderPending)return false;
 closeDishModal();if(!orderBusy)openCheckoutModal();return true;
}
function chooseNewOrderTime(){closeCheckoutModal();document.getElementById('order-date').focus();document.getElementById('order-date').scrollIntoView({block:'center',behavior:'smooth'});}
