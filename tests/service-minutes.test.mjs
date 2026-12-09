import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {agendaDatabase} from './helpers/agenda-db.mjs';

test('private service minutes record members, guests and historical corrections',async t=>{
 const f=await agendaDatabase(),{rpc,db,identity,admin,secretary,members,branch,other}=f;
 const item=(extra={})=>({id:randomUUID(),kind:'harpa',member_id:members[0],name:'Nome falsificado',harp_number:'15',title:'Hino',book:'',chapter:'',verses:'',time:'19:00',notes:'',...extra});
 const save=(id,version,items,finalize=false)=>rpc('select public.save_service_minutes($1,$2,$3,$4,$5) version',[id,version,'Observações internas',items,finalize]);
 let event,foreign,future,items;
 try{
 await t.test('secretariat sees a safe congregation event list, not the full private agenda',async()=>{
  event=await f.event({date:f.dates.yesterday,internal_notes:'Segredo da agenda'});foreign=await f.event({congregation_id:other,date:f.dates.yesterday});future=await f.event();
  await identity(secretary);const rows=(await rpc("select * from public.minutes_events(current_date-10,current_date+10)")).rows;
  assert.ok(rows.some(e=>e.id===event));assert.ok(!rows.some(e=>e.id===foreign));assert.ok(!('internal_notes' in rows[0]));
  assert.equal((await rpc('select * from public.church_events')).rows.length,0);
 });
 await t.test('member names come from the register while guests and ordered details are preserved',async()=>{
  items=[item(),item({kind:'leitura',member_id:null,name:'Convidado visitante',harp_number:'',book:'João',chapter:'3',verses:'16-18'})];
  await save(event,0,items);const d=(await rpc('select * from public.service_minutes where event_id=$1',[event])).rows[0];
  assert.equal(d.version,1);assert.equal(d.items[0].name,'PESSOA 0');assert.equal(d.items[1].name,'Convidado visitante');assert.equal(d.items[1].verses,'16-18');assert.ok(d.context.title);
  assert.equal((await rpc('select * from public.entries')).rows.length,0);
  await assert.rejects(()=>save(foreign,0,items),/indisponível/);
  await assert.rejects(()=>save(event,1,[item({member_id:members[3]})]),/abrangência/);
 });
 await t.test('invalid hino, person, reference, time and duplicate identifiers are rejected atomically',async()=>{
  for(const invalid of [item({harp_number:''}),item({member_id:null,name:''}),item({kind:'leitura',book:'',chapter:'3'}),item({time:'25:00'}),item({kind:'invalid'})])await assert.rejects(()=>save(event,1,[invalid]));
  const same=item();await assert.rejects(()=>save(event,1,[same,same]),/repetida/);
  assert.equal((await rpc('select version from public.service_minutes where event_id=$1',[event])).rows[0].version,1);
  await assert.rejects(()=>rpc('update public.service_minutes set notes=$1 where event_id=$2',['Alteração direta',event]),/permission denied/);
 });
 await t.test('concurrent edits do not silently overwrite another saved version',async()=>{
  await save(event,1,[...items].reverse());await assert.rejects(()=>save(event,1,items),/outra pessoa/);
  const h=(await rpc('select * from public.service_minutes_history where event_id=$1 order by version',[event])).rows;
  assert.equal(h.length,2);assert.equal(h[0].items[0].kind,'harpa');assert.equal(h[1].items[0].kind,'leitura');assert.equal(h[1].actor_name,'SECRETARIA');
 });
 await t.test('finalization freezes participation until a reasoned reopening, preserving all snapshots',async()=>{
  await save(event,2,items,true);await assert.rejects(()=>save(event,3,items),/Reabra/);
  await assert.rejects(()=>rpc('select public.reopen_service_minutes($1,3,$2)',[event,'']),/motivo/);
  await rpc('select public.reopen_service_minutes($1,3,$2)',[event,'Corrigir o hino informado']);
  await save(event,4,[item({harp_number:'212'})]);assert.equal((await rpc('select * from public.service_minutes_history where event_id=$1',[event])).rows.length,5);
  await assert.rejects(()=>save(future,0,items,true),/futuro/);await save(future,0,items);
  await identity(admin);await rpc('select public.set_event_publication($1,false,true)',[future]);await assert.rejects(()=>save(future,1,items),/Reative/);
 });
 await t.test('past snapshots retain member names after register changes and transfers',async()=>{
  await db.exec('reset role');await db.query("update public.members set name='Nome alterado',congregation_id=$1 where id=$2",[other,members[0]]);await identity(secretary);
  const d=(await rpc('select * from public.service_minutes where event_id=$1',[event])).rows[0];await save(event,d.version,d.items);
  assert.equal((await rpc('select items from public.service_minutes where event_id=$1',[event])).rows[0].items[0].name,'PESSOA 0');
 });
 await t.test('treasury and anonymous cannot read or write private service minutes',async()=>{
  const id=randomUUID();await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[id,id+'@example.test']);await db.query("insert into public.profiles(id,name,email,role) values($1,'Tesouro','t@example.test','tesoureiro')",[id]);await identity(id);
  assert.equal((await rpc('select * from public.service_minutes')).rows.length,0);assert.equal((await rpc('select * from public.service_minutes_history')).rows.length,0);await assert.rejects(()=>save(event,6,items),/indisponível/);
  await identity(null,'anon');await assert.rejects(()=>rpc('select * from public.service_minutes'),/permission denied/);await assert.rejects(()=>rpc('select * from public.service_minutes_history'),/permission denied/);await assert.rejects(()=>save(event,6,items),/permission denied/);
 });
 }finally{await db.close();}
});
