import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCloudflareAccess} from '../scripts/check-cloudflare-access.mjs';
const config={account_id:'project-account',d1_databases:[{binding:'DB',database_id:'database-id'}]};
const env={CLOUDFLARE_ACCOUNT_ID:'project-account',CLOUDFLARE_API_TOKEN:'sensitive-token-must-never-be-logged'};
const tokenId='a'.repeat(32);

test('wrong account is detected before any API call, without printing its secret value',async()=>{
  const logs=[];let calls=0;
  await assert.rejects(checkCloudflareAccess({config,env:{...env,CLOUDFLARE_ACCOUNT_ID:'wrong-account'},log:s=>logs.push(s),fetchImpl:async()=>{calls++;}}),/ACCOUNT_MISMATCH/);
  assert.equal(calls,0);assert.ok(!logs.join().includes('wrong-account'));assert.ok(!logs.join().includes(env.CLOUDFLARE_API_TOKEN));
});
test('D1 denial reports the provider code and public token ID without revealing credentials',async()=>{
  const logs=[];
  const fetchImpl=async url=>url.endsWith('/verify')?Response.json({success:true,result:{id:tokenId,status:'active'}}):Response.json({success:false,errors:[{code:7403,message:'denied'}]},{status:403});
  await assert.rejects(checkCloudflareAccess({config,env,log:s=>logs.push(s),fetchImpl}),/7403/);
  assert.ok(logs.some(s=>s.includes(tokenId)));assert.ok(!logs.join().includes(env.CLOUDFLARE_API_TOKEN));
});
test('successful probe uses a read-only query and supports account-owned tokens',async()=>{
  const calls=[],logs=[];
  const fetchImpl=async(url,options)=>{
    calls.push({url,options});
    return url.endsWith('/verify')?Response.json({success:false,errors:[{code:1000}]},{status:400}):Response.json({success:true,result:[{success:true,results:[{access_check:1}]}]});
  };
  await checkCloudflareAccess({config,env,log:s=>logs.push(s),fetchImpl});
  assert.equal(calls.length,2);assert.equal(JSON.parse(calls[1].options.body).sql,'SELECT 1 AS access_check');
  assert.ok(logs.some(s=>s.includes('riuscito')));assert.ok(!logs.join().includes(env.CLOUDFLARE_API_TOKEN));
});
