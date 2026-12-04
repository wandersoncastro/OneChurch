import test from 'node:test';
import assert from 'node:assert/strict';
import {agendaDatabase} from './helpers/agenda-db.mjs';

test('rotation uses actual service and respects availability, conflicts and permissions',async t=>{
  const f=await agendaDatabase();const {db,rpc,identity,branch,other,members:[a,b,c,foreign],dates}=f;let future,unavailable;
  try{
    for(const id of [a,b,c])await rpc('select public.set_porter_team($1,$2,true)',[branch,id]);
    await db.exec('reset role');for(const [i,id] of [a,b,c].entries())await db.query("update public.porter_team set joined_at=now()-make_interval(days=>$1) where member_id=$2",[30-i,id]);await identity();
    future=await f.event();
    await t.test('new people use registration order and real replacements receive credit',async()=>{
      let q=(await rpc('select public.suggest_event_porters($1) value',[future])).rows[0].value;assert.deepEqual(q.candidates.map(x=>x.member_id),[a,b,c]);
      const past=await f.event({date:dates.yesterday});const slot=(await rpc("select public.assign_event_member($1,'portaria',$2) id",[past,a])).rows[0].id;
      await rpc("select public.update_event_assignment($1,'completed',$2,'Substituição realizada')",[slot,b]);
      const older=await f.event({date:dates.older});const oldSlot=(await rpc("select public.assign_event_member($1,'portaria',$2) id",[older,c])).rows[0].id;
      await rpc("select public.update_event_assignment($1,'completed',$2,'Serviço realizado')",[oldSlot,c]);
      q=(await rpc('select public.suggest_event_porters($1) value',[future])).rows[0].value;
      assert.deepEqual(q.candidates.map(x=>x.member_id),[a,c,b]);assert.equal(q.candidates[0].last_service_at,null);assert.ok(q.candidates[2].last_service_at);
    });
    await t.test('unavailable and busy people are excluded; vacancies stay explicit',async()=>{
      const e=(await rpc('select * from public.church_events where id=$1',[future])).rows[0];
      unavailable=(await rpc('select public.save_unavailability(null,$1,$2,$3,$4,true) value',[a,e.starts_at,e.ends_at,'Motivo interno'])).rows[0].value.id;
      await assert.rejects(()=>rpc("select public.assign_event_member($1,'portaria',$2)",[future,a]),/indisponível/);
      const overlapping=await f.event({start_time:'19:00',end_time:'21:00'});await rpc("select public.assign_event_member($1,'dirigente',$2)",[overlapping,c]);
      const q=(await rpc('select public.suggest_event_porters($1) value',[future])).rows[0].value;assert.deepEqual(q.candidates.map(x=>x.member_id),[b]);assert.equal(q.vacancies,2);assert.equal(q.excluded.length,2);
      assert.equal((await rpc('select public.fill_event_porters($1) value',[future])).rows[0].value.added,1);
      assert.equal((await rpc('select public.fill_event_porters($1) value',[future])).rows[0].value.added,0);
      assert.equal((await rpc('select * from public.event_assignments where event_id=$1',[future])).rows.length,1);
      const updated=await rpc('select public.save_unavailability($1,$2,$3,$4,$5,false)',[unavailable,a,e.starts_at,e.ends_at,'Liberado']);
      assert.ok(updated);const manual=(await rpc("select public.assign_event_member($1,'portaria',$2) id",[future,a])).rows[0].id;
      const filled=(await rpc('select public.fill_event_porters($1) value',[future])).rows[0].value;assert.equal(filled.added,0);assert.equal(filled.vacancies,1);
      assert.equal((await rpc('select planned_member_id from public.event_assignments where id=$1',[manual])).rows[0].planned_member_id,a);
    });
    await t.test('new unavailability reports conflicts and restricted users cannot change the queue',async()=>{
      const e=(await rpc('select * from public.church_events where id=$1',[future])).rows[0];const result=(await rpc('select public.save_unavailability(null,$1,$2,$3,$4,true) value',[b,e.starts_at,e.ends_at,'Revisar escala'])).rows[0].value;assert.equal(result.conflicts,1);
      await assert.rejects(()=>rpc('select public.set_porter_team($1,$2,true)',[branch,foreign]));
      await identity(f.secretary);for(const table of ['porter_team','member_unavailability'])assert.equal((await rpc('select * from public.'+table)).rows.length,0);
      await assert.rejects(()=>rpc('select public.fill_event_porters($1)',[future]),/perfil/);await assert.rejects(()=>rpc('select public.set_porter_team($1,$2,true)',[branch,a]),/perfil/);
      await identity(null,'anon');await assert.rejects(()=>rpc('select * from public.member_unavailability'));await assert.rejects(()=>rpc('select public.suggest_event_porters($1)',[future]));
    });
  }finally{await db.close();}
});

test('notifications disclose only published events and secure each device and delivery',async t=>{
  const f=await agendaDatabase();const {db,rpc,identity,branch,other,base}=f;
  const device='90000000-0000-4000-8000-000000000001',otherDevice='90000000-0000-4000-8000-000000000002',secret='a'.repeat(64);let event,job;
  const worker=()=>identity(null,'service_role');
  try{
    await t.test('device registration is server-only and capability-protected',async()=>{
      await assert.rejects(()=>rpc('select public.register_push_device($1,$2,$3,$4,true)',[device,secret,'ExpoPushToken[deviceA]',[branch]]));
      await worker();await rpc('select public.register_push_device($1,$2,$3,$4,true)',[device,secret,'ExpoPushToken[deviceA]',[branch]]);
      await rpc('select public.register_push_device($1,$2,$3,$4,true)',[otherDevice,'b'.repeat(64),'ExpoPushToken[deviceB]',[other]]);
      await assert.rejects(()=>rpc('select public.register_push_device($1,$2,$3,$4,true)',[device,'c'.repeat(64),'ExpoPushToken[attacker]',[other]]),/Vínculo/);
    });
    await t.test('only material public changes create notices and match followers',async()=>{
      await identity();event=await f.event();assert.equal((await rpc('select * from public.public_notifications')).rows.length,0);
      await rpc('select public.set_event_publication($1,true,false)',[event]);
      const notices=(await rpc('select * from public.public_notifications')).rows;assert.equal(notices.length,1);assert.doesNotMatch(JSON.stringify(notices),/PRIVADO|secret_hash|planned_member_id/);
      await rpc('select public.save_church_event($1,$2)',[event,{...base,internal_notes:'Outra nota interna'}]);assert.equal((await rpc('select * from public.public_notifications')).rows.length,1);
      await worker();const jobs=(await rpc('select * from public.claim_push_deliveries()')).rows;assert.equal(jobs.length,1);job=jobs[0];assert.equal(job.token,'ExpoPushToken[deviceA]');assert.equal((await rpc('select * from public.claim_push_deliveries()')).rows.length,0);
    });
    await t.test('leases prevent stale completion and receipts revoke invalid devices',async()=>{
      const wrong='90000000-0000-4000-8000-000000000099';assert.equal((await rpc("select public.finish_push_delivery($1,$2,'accepted','ticket-1',null) ok",[job.id,wrong])).rows[0].ok,false);
      assert.equal((await rpc("select public.finish_push_delivery($1,$2,'accepted','ticket-1',null) ok",[job.id,job.lease_id])).rows[0].ok,true);
      assert.equal((await rpc('select * from public.pending_push_receipts()')).rows.length,0);
      await db.exec('reset role');await db.query("update public.push_deliveries set accepted_at=now()-interval '16 minutes'");await worker();assert.equal((await rpc('select * from public.pending_push_receipts()')).rows.length,1);
      await rpc("select public.finish_push_receipt($1,'ticket-1','error','DeviceNotRegistered')",[job.id]);
      await identity();await rpc('select public.save_church_event($1,$2)',[event,{...base,start_time:'19:00'}]);await worker();assert.equal((await rpc('select * from public.claim_push_deliveries()')).rows.length,0);
    });
    await t.test('unpublishing removes the public feed and pending payloads; private tables never leak',async()=>{
      await identity();await rpc('select public.set_event_publication($1,false,false)',[event]);assert.equal((await rpc('select * from public.public_notifications')).rows.length,0);
      await identity(null,'anon');for(const table of ['push_devices','push_subscriptions','push_deliveries'])await assert.rejects(()=>rpc('select * from public.'+table));
      await assert.rejects(()=>rpc('select * from public.claim_push_deliveries()'));assert.equal((await rpc('select * from public.public_notifications')).rows.length,0);
      await db.exec('reset role');assert.equal((await db.query('select * from public.push_deliveries')).rows.length,0);
    });
  }finally{await db.close();}
});
