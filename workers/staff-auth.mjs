import {assert, HttpError} from './order-core.mjs';
const decoder=new TextDecoder();
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
let cache={};
export async function authenticate(request,env) {
 const issuer=env.ACCESS_ISSUER, audience=env.ACCESS_AUD;
 assert(/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')&&audience&&env.STAFF_EMAILS,'AUTH_UNCONFIGURED','Accesso staff non configurato',503);
 try{
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token||token.length>12000)throw Error();
  const parts=token.split('.');if(parts.length!==3)throw Error();
  const h=JSON.parse(decoder.decode(decode(parts[0]))),p=JSON.parse(decoder.decode(decode(parts[1])));
  const now=Date.now()/1000;
  if(h.alg!=='RS256'||p.iss!==issuer||!Array.isArray(p.aud)||!p.aud.includes(audience)||!Number.isFinite(p.exp)||p.exp<=now||!Number.isFinite(p.iat)||p.iat>now+60||(p.nbf&&p.nbf>now+60)||!p.sub||!p.email)throw Error();
  if(cache.issuer!==issuer||cache.expires<Date.now()||!cache.keys?.some(k=>k.kid===h.kid)){
   const response=await fetch(issuer+'/cdn-cgi/access/certs',{signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error();
   const jwks=await response.json();cache={issuer,expires:Date.now()+300000,keys:jwks.keys};
  }
  const jwk=cache.keys.find(k=>k.kid===h.kid&&k.kty==='RSA');if(!jwk)throw Error();
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error();
  const email=p.email.toLowerCase();
  if(!env.STAFF_EMAILS.split(',').map(s=>s.trim().toLowerCase()).includes(email))throw Error();
  return {email,expires:p.exp};
 }catch{throw new HttpError(401,'UNAUTHORIZED','Sessione scaduta o accesso non autorizzato / sign in required');}
}
