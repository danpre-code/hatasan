import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/video-range.mjs';
import {database,settings,environment} from './helpers.mjs';

const db=database(),env=environment(db),ctx={waitUntil(){throw Error('Address checks must not send notifications');}};
const delivery={enabled:true,minimumCents:3000,feeCents:0,radiusKm:5,latitude:44.48,longitude:11.36};
let place,providerStatus,lookupCount=0;
globalThis.fetch=async url=>{
 assert.equal(new URL(url).hostname,'api.geoapify.com');lookupCount++;
 if(providerStatus==='offline')throw Error('offline');
 return Response.json({results:place?[place]:[]},{status:providerStatus});
};
function reset(){
 settings(db,{delivery:{...delivery}});env.GEOAPIFY_API_KEY='test';providerStatus=200;
 place={result_type:'building',housenumber:'77',rank:{confidence:1},lat:44.48,lon:11.36,formatted:'Via Murri 77, Bologna'};
}
async function check(body={address:'Via Murri 77, Bologna'},headers={}){
 const response=await worker.fetch(new Request(env.PUBLIC_ORIGIN+'/api/delivery/check',{method:'POST',headers:{Origin:env.PUBLIC_ORIGIN,'Content-Type':'application/json',...headers},body:JSON.stringify(body)}),env,ctx);
 return {status:response.status,headers:response.headers,data:await response.json()};
}
test('preflight accepts a delivery address without a cart or customer details and stores nothing',async()=>{
 reset();const result=await check();assert.equal(result.status,200);assert.deepEqual(result.data,{deliverable:true,address:place.formatted});
 assert.equal(result.headers.get('Cache-Control'),'no-store');
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM notifications').get().n,0);
});
test('preflight rejects out-of-range and uncertain addresses using the checkout delivery rules',async()=>{
 reset();place.lat=45;let result=await check();assert.equal(result.status,409);assert.equal(result.data.code,'OUTSIDE_DELIVERY');
 for(const change of [{result_type:'street'},{housenumber:''},{rank:{confidence:.5}},{lat:null}]){
  reset();Object.assign(place,change);result=await check();assert.equal(result.status,409);assert.equal(result.data.code,'ADDRESS_UNCERTAIN');
 }
 reset();place=null;assert.equal((await check()).data.code,'ADDRESS_UNCERTAIN');
});
test('preflight checks origin and address shape before calling the geocoder',async()=>{
 reset();const before=lookupCount;
 for(const body of [null,{}, {address:''},{address:1},{address:'a'.repeat(301)},{address:'test\u0000'}])assert.equal((await check(body)).status,400);
 assert.equal((await check(undefined,{Origin:'https://other.example'})).status,403);
 assert.equal((await check(undefined,{'Content-Type':'text/plain'})).status,415);
 assert.equal((await check({address:'a'.repeat(2001)})).status,413);
 assert.equal(lookupCount,before);
});
test('preflight blocks disabled delivery and unavailable address verification',async()=>{
 reset();settings(db,{delivery:{...delivery,enabled:false}});assert.equal((await check()).data.code,'DELIVERY_DISABLED');
 reset();settings(db,{confirmed:false});assert.equal((await check()).data.code,'ORDERING_DISABLED');
 reset();delete env.GEOAPIFY_API_KEY;assert.equal((await check()).status,503);
 reset();providerStatus=503;assert.equal((await check()).data.code,'DELIVERY_UNVERIFIABLE');
 reset();providerStatus='offline';assert.equal((await check()).data.code,'DELIVERY_UNVERIFIABLE');
});
