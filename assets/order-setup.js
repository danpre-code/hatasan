/* Optional order preferences, shared by the Italian and English storefronts. */
let orderSetupAvailability=null,orderSetupRequest=0,orderSetupAttempt=0,orderSetupChecking=false,orderSetupReturnToCheckout=false,orderSetupTrigger=null;
const orderSetupMode=()=>document.getElementById('order-setup-form').elements.mode.value;

function trapOrderSetupFocus(event){
 if(event.key!=='Tab')return;
 const modal=document.getElementById('order-setup-modal');
 const focusable=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]')].filter(el=>el.getClientRects().length&&(!el.matches('input[type=radio]')||el.checked));
 const first=focusable[0],last=focusable.at(-1);
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
}
function updateOrderAddressSummary(){
 const el=document.getElementById('order-address-summary'),address=document.getElementById('cust-address').value.trim();
 el.hidden=serviceMode!=='delivery'||!address;
 el.textContent=el.hidden?'':orderT('Consegna a: ','Deliver to: ')+address;
}
function setOrderSetupButton(){
 const button=document.getElementById('order-setup-continue');
 button.disabled=orderSetupChecking||!orderSetupAvailability?.enabled||!document.getElementById('setup-time').value;
 button.textContent=orderSetupChecking?orderT('Verifica in corso…','Checking…'):orderSetupReturnToCheckout?orderT('Salva modifiche','Save changes'):orderT('Continua al menu','Continue to menu');
}
function populateOrderSetupSlots(preferredTime){
 const time=document.getElementById('setup-time'),old=preferredTime||time.value;
 time.innerHTML=orderTimeOptions(orderSetupAvailability,document.getElementById('setup-date').value,true)||'<option value="">'+orderT('Nessuna fascia disponibile','No times available')+'</option>';
 if([...time.options].some(o=>o.value===old))time.value=old;
 time.disabled=!orderSetupAvailability?.enabled||!time.value;
 setOrderSetupButton();
}
function applyOrderSetupAvailability(a,selection){
 orderSetupAvailability=a;
 const date=document.getElementById('setup-date'),old=selection?.date||date.value;
 date.innerHTML=orderDateOptions(a)||'<option value="">'+orderT('Nessun giorno disponibile','No dates available')+'</option>';
 if(a.days.some(d=>d.date===old))date.value=old;
 date.disabled=!a.enabled||!date.value;
 populateOrderSetupSlots(selection?.time);
}
async function loadOrderSetupAvailability(selection){
 const request=++orderSetupRequest,mode=orderSetupMode();
 const delivery=mode==='delivery',address=document.getElementById('setup-address');
 document.getElementById('setup-address-fields').hidden=!delivery;address.required=delivery;
 document.getElementById('setup-pickup-note').hidden=delivery;
 document.getElementById('order-setup-error').textContent='';
 document.getElementById('order-setup-status').textContent=orderT('Caricamento disponibilità…','Loading available times…');
 orderSetupAvailability=null;
 for(const id of ['setup-date','setup-time'])document.getElementById(id).disabled=true;
 setOrderSetupButton();
 try{
  const a=await orderApi('/api/availability?mode='+mode);
  if(request!==orderSetupRequest||!document.getElementById('order-setup-modal').open)return;
  applyOrderSetupAvailability(a,selection);
  document.getElementById('order-setup-status').textContent='';
  if(!a.enabled||!document.getElementById('setup-time').value)document.getElementById('order-setup-error').textContent=delivery?orderT('Consegna non disponibile per queste date. Puoi scegliere il ritiro o dare solo un’occhiata.','Delivery is unavailable for these dates. Choose pickup or just browse.'):orderT('Nessun orario disponibile. Puoi comunque dare un’occhiata al menu.','No times available. You can still browse the menu.');
 }catch{
  if(request!==orderSetupRequest||!document.getElementById('order-setup-modal').open)return;
  document.getElementById('order-setup-status').textContent='';
  document.getElementById('order-setup-error').textContent=orderT('Disponibilità temporaneamente non disponibile. Riprova scegliendo ritiro o consegna, oppure dai solo un’occhiata.','Available times could not be loaded. Select pickup or delivery to retry, or just browse.');
 }
}
function openOrderSetup(fromCheckout=false){
 if(orderPending){if(!orderBusy)openCheckoutModal();return;}
 const modal=document.getElementById('order-setup-modal');if(modal.open)return;
 orderSetupTrigger=document.activeElement;orderSetupReturnToCheckout=fromCheckout;
 if(fromCheckout)closeCheckoutModal();
 document.getElementById('order-setup-fields').disabled=false;orderSetupChecking=false;
 document.getElementById('order-setup-form').elements.mode.value=serviceMode;
 document.getElementById('setup-address').value=document.getElementById('cust-address').value;
 document.getElementById('order-setup-browse').textContent=fromCheckout?orderT('Annulla','Cancel'):orderT('Do solo un’occhiata','Just browsing');
 modal.showModal();document.body.classList.add('order-setup-open');
 loadOrderSetupAvailability(orderPreferredSelection||selectionFromForm());
}
function closeOrderSetup(){
 orderSetupAttempt++;orderSetupRequest++;
 document.getElementById('order-setup-modal').close();document.body.classList.remove('order-setup-open');
 document.getElementById('order-setup-fields').disabled=false;orderSetupChecking=false;
 if(orderSetupReturnToCheckout)openCheckoutModal();
 else if(orderSetupTrigger?.isConnected&&orderSetupTrigger!==document.body)orderSetupTrigger.focus();
 else document.getElementById('btn-pickup').focus();
}
async function submitOrderSetup(event){
 event.preventDefault();if(orderSetupChecking)return;
 const mode=orderSetupMode(),date=document.getElementById('setup-date').value,time=document.getElementById('setup-time').value,address=document.getElementById('setup-address').value.trim();
 const selection={date,time,choice:time==='asap'?'asap':'scheduled'},attempt=++orderSetupAttempt;
 orderSetupChecking=true;document.getElementById('order-setup-fields').disabled=true;setOrderSetupButton();
 document.getElementById('order-setup-error').textContent='';
 document.getElementById('order-setup-status').textContent=mode==='delivery'?orderT('Verifichiamo che il tuo indirizzo sia nella zona di consegna…','Checking that your address is in our delivery area…'):orderT('Verifica disponibilità…','Checking available times…');
 try{
  if(mode==='delivery')await orderApi('/api/delivery/check',{method:'POST',body:JSON.stringify({address})});
  if(attempt!==orderSetupAttempt)return;
  const a=await orderApi('/api/availability?mode='+mode);
  if(attempt!==orderSetupAttempt)return;
  const day=a.days.find(d=>d.date===date),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date(a.serverTime));
  if(!a.enabled||!day||(time==='asap'?!(a.asap&&date===today):!day.slots.includes(time))){
   applyOrderSetupAvailability(a,selection);
   throw Error(orderT('L’orario scelto non è più disponibile. Scegli un altro giorno o orario.','That time is no longer available. Choose another date or time.'));
  }
  document.getElementById('cust-address').value=address;
  orderPreferredSelection=selection;setServiceMode(mode,a);persistOrderDraft();
  closeOrderSetup();
 }catch(error){
  if(attempt===orderSetupAttempt){
   const messages={
    OUTSIDE_DELIVERY:orderT('Questo indirizzo è fuori dalla zona di consegna (5 km). Puoi scegliere il ritiro o dare solo un’occhiata.','This address is outside our delivery area (5 km). Choose pickup or just browse.'),
    ADDRESS_UNCERTAIN:orderT('Non riusciamo a individuare l’indirizzo. Inserisci via, numero civico e città.','We could not find this address. Enter the street, house number and city.'),
    DELIVERY_DISABLED:orderT('Consegna non disponibile. Puoi scegliere il ritiro o dare solo un’occhiata.','Delivery is unavailable. Choose pickup or just browse.'),
    DELIVERY_UNVERIFIABLE:orderT('Non riusciamo a verificare l’indirizzo in questo momento. Riprova, scegli il ritiro o dai solo un’occhiata.','We cannot check your address right now. Try again, choose pickup or just browse.')
   };
   document.getElementById('order-setup-error').textContent=messages[error.code]||error.message;
  }
 }finally{
  if(attempt===orderSetupAttempt){
   orderSetupChecking=false;document.getElementById('order-setup-fields').disabled=false;
   document.getElementById('order-setup-status').textContent='';setOrderSetupButton();
  }
 }
}
