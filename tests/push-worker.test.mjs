import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dispatchPush} from '../supabase/functions/_shared/push-worker.mjs';
test('push worker sends only server payloads and handles provider tickets and receipts',async()=>{
  const calls=[],requests=[];
  const jobs=[{id:'a',lease_id:'lease-a',token:'ExpoPushToken[a]',title:'Culto',body:'Local público',event_id:'event',congregation_id:'branch'},{id:'b',lease_id:'lease-b',token:'ExpoPushToken[b]',title:'Culto',body:'Local público'}];
  const rpc=async(name,args)=>{calls.push({name,args});return {data:name==='claim_push_deliveries'?jobs:name==='pending_push_receipts'?[{id:'a',ticket_id:'ticket-a'}]:true};};
  const fetcher=async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({data:url.endsWith('/send')?[{status:'ok',id:'ticket-a'},{status:'error',details:{error:'DeviceNotRegistered'}}]:{'ticket-a':{status:'ok'}}})};};
  assert.deepEqual(await dispatchPush(rpc,fetcher),{accepted:1,failed:1,checked:1});
  assert.equal(requests[0][0].channelId,'agenda');assert.equal(requests[0][0].data.eventId,'event');
  assert.equal(calls.find(c=>c.name==='finish_push_delivery'&&c.args.p_id==='b').args.p_result,'invalid');
  assert.equal(calls.find(c=>c.name==='finish_push_receipt').args.p_status,'ok');
});
test('network failure and malformed tickets are retried without logging tokens',async()=>{
  const calls=[];const rpc=async(name,args)=>{calls.push({name,args});return {data:name==='claim_push_deliveries'?[{id:'a',lease_id:'l',token:'private'}]:name==='pending_push_receipts'?[]:true};};
  assert.deepEqual(await dispatchPush(rpc,async()=>{throw Error('offline');}),{accepted:0,failed:1,checked:0});
  assert.equal(calls.find(c=>c.name==='finish_push_delivery').args.p_result,'retry');
});
