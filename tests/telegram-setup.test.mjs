import test from 'node:test';
import assert from 'node:assert/strict';
import {findTelegramGroups} from '../scripts/telegram-chat-id.mjs';
const token='123456789:token_value_never_printed';
const username='hatasan_bologna_ordini_bot';
const me=()=>Response.json({ok:true,result:{username,is_bot:true,id:123456789}});
test('setup helper reads and deduplicates groups without returning private messages or credentials',async()=>{
 const calls=[];
 const fetchImpl=async(url,options)=>{
  calls.push({url,options});
  return url.endsWith('/getMe')?me():Response.json({ok:true,result:[
   {message:{chat:{id:123,type:'private',first_name:'Private person'},text:'private content'}},
   {message:{chat:{id:-123,type:'group',title:'Ordini Demo'},text:'private order data'}},
   {my_chat_member:{chat:{id:-123,type:'group',title:'Ordini Demo'}}},
   {message:{chat:{id:-1001234567890,type:'supergroup',title:'Altro gruppo'}}},
  ]});
 };
 const result=await findTelegramGroups(token,{expectedUsername:username,fetchImpl});
 assert.equal(result.groups.length,2);assert.equal(result.groups[0].id,'-123');
 assert.ok(!JSON.stringify(result).includes('private content'));assert.ok(!JSON.stringify(result).includes('private order data'));assert.ok(!JSON.stringify(result).includes(token));
 assert.deepEqual(calls.map(c=>c.url.split('/').at(-1)),['getMe','getUpdates']);
 assert.deepEqual(JSON.parse(calls[1].options.body),{limit:100,timeout:20,allowed_updates:[]});
});
test('setup helper rejects a different bot before reading any updates',async()=>{
 let calls=0;
 await assert.rejects(findTelegramGroups(token,{expectedUsername:'wrong_bot',fetchImpl:async()=>{calls++;return me();}}),/bot diverso/);
 assert.equal(calls,1);
});
test('setup helper hides token-bearing network errors',async()=>{
 await assert.rejects(findTelegramGroups(token,{fetchImpl:async()=>{throw new Error('Failed request https://api.telegram.org/bot'+token+'/getMe');}}),e=>!e.message.includes(token)&&!e.message.includes('https://'));
});
test('setup helper does not remove a webhook when Telegram denies getUpdates',async()=>{
 const methods=[];
 await assert.rejects(findTelegramGroups(token,{fetchImpl:async url=>{
  methods.push(url.split('/').at(-1));return url.endsWith('/getMe')?me():Response.json({ok:false,error_code:409},{status:409});
 }}),/409/);
 assert.deepEqual(methods,['getMe','getUpdates']);
});
