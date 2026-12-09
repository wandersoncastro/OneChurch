import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaDatabase} from './helpers/agenda-db.mjs';
test('server pagination, uppercase names, complete aggregates and scoped selectors',async t=>{
 const f=await agendaDatabase(),{db,rpc,identity,admin,secretary,branch,other,members}=f;
 const page=async(kind,filter={},offset=0,limit=25)=>(await rpc('select public.list_page($1,$2,$3,$4) data',[kind,filter,offset,limit])).rows[0].data;
 let department,project,event;
 try{
 await t.test('normalizes accented names at insert and update without changing contact fields',async()=>{
  const r=(await rpc("insert into public.members(name,father,mother,email,congregation_id) values('José da Conceição','João','Márcia','CaseSensitive@example.test',$1) returning *",[branch])).rows[0];assert.equal(r.name,'JOSÉ DA CONCEIÇÃO');assert.equal(r.father,'JOÃO');assert.equal(r.mother,'MÁRCIA');assert.equal(r.email,'CaseSensitive@example.test');
  await rpc("update public.members set name='ana lúcia' where id=$1",[r.id]);assert.equal((await rpc('select name from public.members where id=$1',[r.id])).rows[0].name,'ANA LÚCIA');
 });
 await t.test('pages beyond 1000 retain exact counts, stable tie ordering and server-wide search',async()=>{
  await rpc("insert into public.members(name,congregation_id) select 'Pessoa de teste '||lpad(n::text,5,'0'),$1 from generate_series(1,1207) n",[branch]);
  const first=await page('members'),second=await page('members',{},25),later=await page('members',{},1000);assert.equal(first.rows.length,25);assert.equal(first.total,1212);assert.equal(later.rows.length,25);assert(!first.rows.some(a=>second.rows.some(b=>a.id===b.id)));assert.deepEqual((await page('members',{},25)).rows.map(r=>r.id),second.rows.map(r=>r.id));
  const search=await page('members',{search:'01207'});assert.equal(search.total,1);assert.equal(search.rows[0].name,'PESSOA DE TESTE 01207');assert.equal((await page('members',{search:"%' OR 1=1 --"})).total,0);
  await assert.rejects(()=>page('members',{},0,51),/Paginação/);await assert.rejects(()=>page('members',{},0,null),/Paginação/);await assert.rejects(()=>page('members',{},-1),/Paginação/);await assert.rejects(()=>page('members;drop table public.members'),/desconhecida/);
 });
 await t.test('every operational collection has a bounded query; totals cover the full period',async()=>{
  department=(await rpc("select public.save_department(null,'Louvor',null,null,'',true) id")).rows[0].id;
  project=(await rpc('select public.save_department_project(null,$1,$2) id',[department,{name:'Projeto',type:'carne',starts_on:'2026-01-01',status:'ativo'}])).rows[0].id;
  event=await f.event({department_id:department});
  await rpc("select public.create_entry('oferta',$1,null,null,100,'2026-01-10','Teste','pix') from generate_series(1,63)",[branch]);
  const rows=await page('entries',{from:'2026-01-01',to:'2026-01-31'});assert.equal(rows.rows.length,25);assert.equal(rows.total,63);
  const trend=(await rpc("select public.financial_trend('2026-01-01','2026-01-31') t")).rows[0].t;assert.equal(trend[0].gross,6300);
  const filter={department,project,event,member:members[0],from:'2026-01-01',to:'2027-01-01',scope:'church'};
  for(const kind of ['member_options','congregations','profiles','audit','expense_types','departments','events','public_events','public_notices','public_congregations','assignments','assignment_history','minute_events','minute_history','accounting_history','ministry_history','team','unavailability','projects','project_events','installments','memberships','leadership']){
   const result=await page(kind,filter);assert(result.rows.length<=25,kind);assert.equal(typeof result.total,'number',kind);
  }
 });
 await t.test('local secretariat cannot read another congregation through count, search or IDs',async()=>{
  await identity(secretary);const all=await page('members');assert.equal(all.total,1211);assert(all.rows.every(r=>r.congregation_id===branch));assert.equal((await page('members',{congregation:other})).total,0);assert.equal((await page('member_options',{ids:[members[3]]})).total,0);assert.equal((await page('entries')).total,0);
  const summary=(await rpc('select public.ministry_summary($1) s',[members[0]])).rows[0].s;assert.equal(summary.position,'Membro');await assert.rejects(()=>rpc('select public.ministry_summary($1)',[members[3]]),/abrangência/);
 });
 await t.test('anonymous users receive only explicitly public projections',async()=>{
  await identity(null,'anon');for(const kind of ['public_events','public_notices','public_congregations'])assert((await page(kind)).rows.length<=25);
  await assert.rejects(()=>page('members'),/permission denied|Entre/);await assert.rejects(()=>page('member_options'),/permission denied|Entre/);await assert.rejects(()=>rpc('select * from public.member_candidates()'),/permission denied/);
 });
 }finally{await db.close();}
});
