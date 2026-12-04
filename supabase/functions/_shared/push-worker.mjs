// Only the public projection supplies notification contents. No request payload is forwarded.
export async function dispatchPush(rpc,fetcher=fetch,accessToken=''){
  const headers={'Content-Type':'application/json',...(accessToken?{Authorization:`Bearer ${accessToken}`}:{})};
  const call=async(name,args={})=>{const r=await rpc(name,args);if(r.error)throw Error('Notification database operation failed');return r.data;};
  const jobs=await call('claim_push_deliveries');let accepted=0,failed=0;
  if(jobs.length){
    let tickets=[];
    try{const response=await fetcher('https://exp.host/--/api/v2/push/send',{method:'POST',headers,body:JSON.stringify(jobs.map(j=>({to:j.token,title:j.title,body:j.body,sound:'default',channelId:'agenda',data:{eventId:j.event_id,congregationId:j.congregation_id}}))),signal:AbortSignal.timeout(20000)});if(response.ok){const payload=await response.json();if(Array.isArray(payload.data))tickets=payload.data;}}catch{}
    for(let i=0;i<jobs.length;i++){
      const j=jobs[i],ticket=tickets[i];const ok=ticket?.status==='ok'&&typeof ticket.id==='string';const invalid=ticket?.details?.error==='DeviceNotRegistered';
      await call('finish_push_delivery',{p_id:j.id,p_lease:j.lease_id,p_result:ok?'accepted':invalid?'invalid':'retry',p_ticket:ok?ticket.id:null,p_error:ok?null:invalid?'DeviceNotRegistered':'SendFailed'});
      if(ok)accepted++;else failed++;
    }
  }
  const receipts=await call('pending_push_receipts');let checked=0;
  if(receipts.length){
    try{const response=await fetcher('https://exp.host/--/api/v2/push/getReceipts',{method:'POST',headers,body:JSON.stringify({ids:receipts.map(r=>r.ticket_id)}),signal:AbortSignal.timeout(20000)});
      if(response.ok){const payload=await response.json();for(const r of receipts){const item=payload.data?.[r.ticket_id];await call('finish_push_receipt',{p_id:r.id,p_ticket:r.ticket_id,p_status:item?.status==='ok'?'ok':item?.status==='error'?'error':'pending',p_error:item?.details?.error==='DeviceNotRegistered'?'DeviceNotRegistered':item?.status==='error'?'ReceiptFailed':null});checked++;}}
    }catch{}
  }
  return {accepted,failed,checked};
}
