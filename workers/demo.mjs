import {assert} from './order-core.mjs';
const emailOK=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
export const demoEnabled=env=>env.DEMO_MODE==='true';
export function demoRulesForOrder(env,order){
 if(!demoEnabled(env))return {demo:false};
 const email=env.DEMO_EMAIL?.trim().toLowerCase();
 assert(emailOK(email),'DEMO_CONFIG','Email di dimostrazione non configurata / demonstration email not configured',503);
 assert(order.customer.email===email,'DEMO_EMAIL_ONLY','Modalità DEMO: usa l’email concordata per le prove / DEMO mode: use the agreed test email address',403);
 return {demo:true,demoEmail:email};
}
export function storedDemo(order){
 const rules=JSON.parse(order.rules_json||'{}');
 if(rules.demo!==true)return {demo:false};
 assert(emailOK(rules.demoEmail),'DEMO_CONFIG','Destinatario demo storico mancante',503);
 return {demo:true,demoEmail:rules.demoEmail};
}
