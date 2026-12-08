import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function database(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
 const db={prepare(sql){return {sql,params:[],bind(...params){return {...this,params};},async first(){return sqlite.prepare(sql).get(...this.params)||null;},async all(){return {results:sqlite.prepare(sql).all(...this.params)};},async run(){return {meta:sqlite.prepare(sql).run(...this.params)};}};},async batch(statements){sqlite.exec('BEGIN');try{const results=statements.map(s=>({results:sqlite.prepare(s.sql).all(...s.params)}));sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}},sqlite};
 for(const name of fs.readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('migrations/'+name,'utf8'));
 return db;
}
export function settings(db,changes={}){
 const s=JSON.parse(db.sqlite.prepare('SELECT json FROM settings WHERE id=1').get().json);
 Object.assign(s,{confirmed:true,weekly:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['00:00','23:59']]])),leadMinutes:{pickup:5,delivery:5},maxDays:7,...changes});
 db.sqlite.prepare('UPDATE settings SET json=? WHERE id=1').run(JSON.stringify(s));return s;
}
export async function identity(){
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test-key';
 const base=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 return {jwk,async token(overrides={}){const a=base({alg:'RS256',kid:jwk.kid}),b=base({iss:'https://test.cloudflareaccess.com',aud:['test-aud'],exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),sub:'staff-id',email:'staff@example.com',...overrides});return a+'.'+b+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(a+'.'+b))).toString('base64url');}};
}
export function environment(db){
 const objects=new Map();
 return {DB:db,ACCESS_ISSUER:'https://test.cloudflareaccess.com',ACCESS_AUD:'test-aud',STAFF_EMAILS:'staff@example.com',RESEND_API_KEY:'test',RESEND_FROM:'Hata San <orders@example.com>',RESTAURANT_EMAIL:'restaurant@example.com',TELEGRAM_BOT_TOKEN:'test-token',TELEGRAM_CHAT_ID:'test-group',PUBLIC_ORIGIN:'http://localhost:4199',GEOAPIFY_API_KEY:'test',IMAGES:{async put(key,bytes,options){objects.set(key,{bytes,...options});},async get(key){const o=objects.get(key);return o?{body:o.bytes,httpMetadata:o.httpMetadata}:null;}}};
}
