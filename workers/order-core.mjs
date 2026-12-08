export class HttpError extends Error {
 constructor(status, code, message=code) { super(message); this.status=status; this.code=code; }
}
export function assert(ok, code, message, status=400) { if(!ok) throw new HttpError(status,code,message); }
export function textField(v, label, max=200, required=true) {
 assert(typeof v==='string' && v.length<=max && (!required||v.trim().length>0), 'VALIDATION', `${label}: valore mancante o troppo lungo / missing or too long`);
 assert(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v),'VALIDATION',`${label}: caratteri non validi`);
 return v.trim();
}
export const money = n => new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(n/100);
const formatter = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function rome(now=new Date()) {
 const p=Object.fromEntries(formatter.formatToParts(now).map(p=>[p.type,p.value]));
 return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
}
export function validDate(s) {return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
export function addDays(s,n) {return new Date(Date.parse(s+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);}
export const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
export const clock=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const timeOK=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function services(settings,date) {
 return settings.exceptions[date] ?? settings.weekly[new Date(date+'T12:00:00Z').getUTCDay()] ?? [];
}
export function validateSettings(s) {
 assert(s && typeof s==='object','VALIDATION','Impostazioni mancanti');
 assert(typeof s.confirmed==='boolean'&&typeof s.asap==='boolean','VALIDATION','Conferma e prima possibile: sì/no');
 for(const [key,min,max]of [['maxDays',0,30],['slotMinutes',5,120]]) assert(Number.isInteger(s[key])&&s[key]>=min&&s[key]<=max,'VALIDATION',`${key}: ${min}–${max}`);
 for(const mode of ['pickup','delivery']) assert(Number.isInteger(s.leadMinutes?.[mode])&&s.leadMinutes[mode]>=5&&s.leadMinutes[mode]<=1440,'VALIDATION','Anticipo: 5–1440 minuti');
 assert(s.weekly&&Object.keys(s.weekly).every(k=>/^[0-6]$/.test(k))&&s.exceptions&&Object.keys(s.exceptions).length<=366,'VALIDATION','Calendario non valido');
 for(const k of Object.keys(s.exceptions)) assert(validDate(k),'VALIDATION','Data eccezione non valida');
 for(const periods of [...Object.values(s.weekly),...Object.values(s.exceptions)]){
  assert(Array.isArray(periods)&&periods.length<=5,'VALIDATION','Massimo 5 servizi al giorno');
  let end=-1;
  for(const period of periods){
   assert(Array.isArray(period)&&period.length===2&&period.every(timeOK),'VALIDATION','Usare HH:MM');
   assert(minutes(period[0])<minutes(period[1])&&minutes(period[0])>=end,'VALIDATION','Servizi ordinati, senza sovrapposizioni e nello stesso giorno');end=minutes(period[1]);
  }
 }
 const d=s.delivery;
 assert(d&&typeof d.enabled==='boolean'&&d.minimumCents===3000&&d.feeCents===0&&d.radiusKm===5,'VALIDATION','Regole attuali: minimo 30 €, consegna gratuita entro 5 km');
 assert((d.latitude===null&&d.longitude===null)||(Number.isFinite(d.latitude)&&Math.abs(d.latitude)<=90&&Number.isFinite(d.longitude)&&Math.abs(d.longitude)<=180),'VALIDATION','Coordinate del ristorante non valide');
 if(s.confirmed&&d.enabled) assert(d.latitude!==null,'VALIDATION','Confermare le coordinate del ristorante per la consegna');
 return s;
}
// Returns all instants for a Rome wall time: zero in the DST gap, two in the fold.
export function instants(date,time) {
 const nominal=Date.parse(`${date}T${time}:00Z`);
 return [nominal-7200000,nominal-3600000].filter(t=>{const r=rome(new Date(t));return r.date===date&&r.time===time;});
}
export function availability(s,mode,now=new Date()) {
 assert(['pickup','delivery'].includes(mode),'VALIDATION','Modalità non valida');
 const current=rome(now), earliest=now.getTime()+s.leadMinutes[mode]*60000, threshold=rome(new Date(Math.ceil(earliest/60000)*60000));
 const days=[];
 for(let n=0;n<=s.maxDays;n++){
  const date=addDays(current.date,n), slots=[];
  for(const [start,end]of services(s,date)){
   for(let m=minutes(start);m<minutes(end);m+=s.slotMinutes){
    const time=clock(m);
    const transition=Number(date.slice(8))>=25&&new Date(date+'T12:00:00Z').getUTCDay()===0&&['03','10'].includes(date.slice(5,7));
    if(transition&&time>='01:00'&&time<'04:00'){if(instants(date,time).some(t=>t>=earliest))slots.push(time);}
    else if(date>threshold.date||(date===threshold.date&&time>=threshold.time)) slots.push(time);
   }
  }
  if(slots.length)days.push({date,slots});
 }
 const asapThreshold=rome(new Date(earliest));
 const inService=services(s,current.date).some(([start,end])=>current.time>=start&&current.time<end&&asapThreshold.date===current.date&&asapThreshold.time<end);
 if(s.asap&&inService&&!days.some(d=>d.date===current.date))days.unshift({date:current.date,slots:[]});
 return {enabled:s.confirmed&&(mode!=='delivery'||s.delivery.enabled),days,asap:s.asap&&inService,asapEstimate:null,timezone:'Europe/Rome',serverTime:now.toISOString()};
}
export function validateSelection(s,mode,selection,now=new Date()) {
 assert(s.confirmed,'ORDERING_DISABLED','Orari da confermare: ordini temporaneamente disabilitati / ordering not yet enabled',503);
 assert(mode!=='delivery'||s.delivery.enabled,'DELIVERY_DISABLED','Consegna non disponibile',409);
 assert(selection&&['scheduled','asap'].includes(selection.choice),'SLOT_CHANGED','Scegli giorno e orario / choose a date and time',409);
 const a=availability(s,mode,now),today=rome(now).date;
 if(selection.choice==='asap'){
  assert(a.asap,'SLOT_CHANGED','Il prima possibile non è più disponibile / ASAP is no longer available',409);
  return {choice:'asap',date:today,time:'asap',estimate:a.asapEstimate};
 }
 assert(a.days.some(d=>d.date===selection.date&&d.slots.includes(selection.time)),'SLOT_CHANGED','Orario non più disponibile: scegli nuovamente / choose another time',409);
 assert(instants(selection.date,selection.time).some(t=>t>=now.getTime()+s.leadMinutes[mode]*60000),'SLOT_CHANGED','Orario non valido o anticipo insufficiente / invalid time or insufficient notice',409);
 return {choice:'scheduled',date:selection.date,time:selection.time,estimate:null};
}
export function calculateOrder(input,catalogue,settings,now=new Date()) {
 assert(input&&['it','en'].includes(input.language)&&['pickup','delivery'].includes(input.mode),'VALIDATION','Lingua o modalità non valida');
 assert(Number.isInteger(input.revision)&&input.revision===catalogue.revision,'MENU_CHANGED','Menu aggiornato: rivedi il carrello / menu changed: review your cart',409);
 assert(Array.isArray(input.items)&&input.items.length>0&&input.items.length<=100,'VALIDATION','Carrello non valido');
 const ids=new Set();let subtotal=0;
 const items=input.items.map(i=>{
  assert(i&&typeof i.id==='string'&&!ids.has(i.id)&&Number.isInteger(i.quantity)&&i.quantity>=1&&i.quantity<=50,'VALIDATION','Quantità non valida (1–50) o piatto duplicato');ids.add(i.id);
  const d=catalogue.dishes.find(d=>d.id===i.id);
  assert(d&&d.available&&!d.archived&&catalogue.categories.some(c=>c.id===d.category_id&&!c.archived),'MENU_CHANGED','Un piatto non è più disponibile: rivedi il carrello / item unavailable: review your cart',409);
  assert(i.priceCents===d.price_cents,'MENU_CHANGED','Prezzo aggiornato: rivedi il carrello / price changed: review your cart',409);
  subtotal+=d.price_cents*i.quantity;
  return {...d,quantity:i.quantity,note:textField(i.note??'','Nota piatto',500,false)};
 });
 assert(subtotal<=1000000,'VALIDATION','Importo massimo 10.000 €');
 const c=input.customer;
 assert(c&&typeof c==='object','VALIDATION','Dati cliente mancanti');
 const customer={name:textField(c.name,'Nome',100),email:textField(c.email,'Email',254).toLowerCase(),phone:textField(c.phone,'Telefono',30),address:textField(c.address??'','Indirizzo',300,input.mode==='delivery'),directions:textField(c.directions??'','Indicazioni',500,false)};
 assert(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(customer.email),'VALIDATION','Email non valida / invalid email');
 assert(/^[+\d ()-]{6,30}$/.test(customer.phone),'VALIDATION','Telefono non valido / invalid phone');
 const selection=validateSelection(settings,input.mode,input.selection,now);
 if(input.mode==='delivery') assert(subtotal>=settings.delivery.minimumCents,'DELIVERY_MINIMUM','Minimo consegna 30 € / delivery minimum €30');
 const delivery=input.mode==='delivery'?settings.delivery.feeCents:0;
 assert(input.totalCents===subtotal+delivery,'MENU_CHANGED','Totale cambiato: rivedi il carrello / total changed: review your cart',409);
 return {language:input.language,mode:input.mode,customer,items,selection,subtotal,delivery,total:subtotal+delivery,notes:textField(input.notes??'','Note',2000,false)};
}
export function distanceKm(a,b) {
 const rad=x=>x*Math.PI/180,dlat=rad(a.latitude-b.latitude),dlon=rad(a.longitude-b.longitude);
 return 6371*2*Math.asin(Math.sqrt(Math.sin(dlat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dlon/2)**2));
}
