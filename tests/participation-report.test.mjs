import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {agendaDatabase} from './helpers/agenda-db.mjs';
test('opportunity report counts actual participations and prioritizes least recent members',async t=>{
 const f=await agendaDatabase(),{rpc,db,identity,admin,secretary,members,other}=f;
 const part=(member,kind='pregacao')=>({id:randomUUID(),member_id:member,name:member?'':'Convidado sem cadastro',kind,harp_number:kind==='harpa'?'15':'',book:'João',chapter:'3',verses:'16',time:'',title:'',notes:''});
 const report=async(extra={})=>{const p={from:'2026-01-01',to:'2026-12-07',congregation:null,kinds:null,active:true,search:'',offset:0,limit:100,...extra};return (await rpc('select public.participation_report($1,$2,$3,$4,$5,$6,$7,$8) r',Object.values(p))).rows[0].r;};
 const minute=async(date,items,finalize=true,extra={})=>{const e=await f.event({date,...extra});await rpc('select public.save_service_minutes($1,0,$2,$3,$4)',[e,'',items,finalize]);return e;};
 let recent;
 try{
 await t.test('members without records are listed; old history determines last date beyond the selected period',async()=>{
  await minute('2025-05-10',[part(members[0])]);recent=await minute('2026-02-10',[part(members[1]),part(members[1],'louvor'),part(null)]);
  const r=await report();assert.equal(r.total,4);assert.equal(r.rows[0].last_date,null);assert.equal(r.rows.find(x=>x.id===members[0]).last_date,'2025-05-10');assert.equal(r.rows.find(x=>x.id===members[0]).opportunities,0);
  const twice=r.rows.find(x=>x.id===members[1]);assert.equal(twice.opportunities,2);assert.equal(twice.services,1);assert.equal(r.rows.at(-1).id,members[1]);assert.equal(r.coverage_since,'2025-05-10');assert.equal(r.finalized_services,1);
 });
 await t.test('type filters, history cutoff, cancelled events and drafts do not distort rotation',async()=>{
  const draft=await minute('2026-03-01',[part(members[1])],false);const cancelled=await minute('2026-04-01',[part(members[1])]);await rpc('select public.set_event_publication($1,false,true)',[cancelled]);
  const preaching=await report({kinds:['pregacao']});assert.equal(preaching.rows.find(x=>x.id===members[1]).opportunities,1);assert.equal(preaching.draft_services,1);
  const cutoff=await report({from:'2025-01-01',to:'2025-12-31'});assert.equal(cutoff.rows.find(x=>x.id===members[1]).last_date,null);
  await rpc('select public.reopen_service_minutes($1,1,$2)',[recent,'Corrigir o registro duplicado']);let r=await report();assert.equal(r.rows.find(x=>x.id===members[1]).opportunities,0);
  await rpc('select public.save_service_minutes($1,2,$2,$3,true)',[recent,'',[part(members[1])]]);r=await report();assert.equal(r.rows.find(x=>x.id===members[1]).opportunities,1);
 });
 await t.test('the report uses saved service dates and counts latest final documents, not revision history',async()=>{
  await f.event({date:'2026-02-01'});await rpc('select public.save_church_event($1,$2)',[recent,{...f.base,date:'2026-06-01'}]);
  const r=await report();assert.equal(r.rows.find(x=>x.id===members[1]).last_date,'2026-02-10');assert.equal(r.rows.find(x=>x.id===members[1]).opportunities,1);
 });
 await t.test('secretariat cannot infer another congregation participation; empty and invalid filters are safe',async()=>{
  await minute('2026-02-10',[part(members[3])],true,{congregation_id:other});await identity(secretary);
  const r=await report();assert.equal(r.total,3);assert.ok(!r.rows.some(x=>x.id===members[3]));await assert.rejects(()=>report({congregation:other}),/restrito/);
  assert.equal((await report({search:'Pessoa 1'})).total,1);assert.equal((await report({search:'%'})).total,0);
  for(const f of [{from:'2027-01-01'},{to:'2999-01-01'},{kinds:[]},{kinds:['invalid']},{limit:201},{offset:-1}])await assert.rejects(()=>report(f));
 });
 await t.test('pagination preserves zero opportunity members beyond the API row limit',async()=>{
  await identity(admin);await db.exec('reset role');await db.query("insert into public.members(name,congregation_id) select 'Novo '||lpad(n::text,4,'0'),$1 from generate_series(1,1005) n",[f.branch]);await identity(secretary);
  let seen=[];for(let offset=0;;offset+=200){const r=await report({search:'Novo ',offset,limit:200});assert.equal(r.total,1005);seen.push(...r.rows.map(x=>x.id));if(seen.length>=r.total)break;}
  assert.equal(new Set(seen).size,1005);
 });
 await t.test('treasury and anonymous cannot call the report',async()=>{
  const id=randomUUID();await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[id,id+'@example.test']);await db.query("insert into public.profiles(id,name,email,role) values($1,'Tesouro','tes@example.test','tesoureiro')",[id]);await identity(id);await assert.rejects(()=>report(),/autorizado/);await identity(null,'anon');await assert.rejects(()=>report(),/permission denied/);
 });
 }finally{await db.close();}
});
