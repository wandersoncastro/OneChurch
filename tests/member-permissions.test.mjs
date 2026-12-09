import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaDatabase} from './helpers/agenda-db.mjs';

test('local member management is scoped and preserves linked history',async t=>{
 const f=await agendaDatabase(),{db,rpc,identity,secretary,branch,other,members}=f;
 const create=async(c=branch)=>(await rpc("insert into public.members(name,congregation_id) values('Novo membro',$1) returning id",[c])).rows[0].id;
 const remove=id=>rpc('select public.delete_member($1)',[id]);
 async function verifyLocal(){
  const id=await create();await rpc("update public.members set name='Nome corrigido' where id=$1",[id]);assert.equal((await rpc('select name from public.members where id=$1',[id])).rows[0].name,'NOME CORRIGIDO');
  await assert.rejects(()=>create(other),/row-level security/);
  await assert.rejects(()=>rpc('update public.members set congregation_id=$1 where id=$2',[other,id]),/row-level security/);
  assert.equal((await rpc("update public.members set name='Tentativa' where id=$1 returning id",[members[3]])).rows.length,0);
  await assert.rejects(()=>remove(members[3]),/sua congregação/);
  await remove(id);assert.equal((await rpc('select id from public.members where id=$1',[id])).rows.length,0);
 }
 try{
 await t.test('secretary creates, edits and deletes only local members without financial access',async()=>{
  await identity(secretary);await verifyLocal();assert.equal((await rpc('select * from public.entries')).rows.length,0);
  await assert.rejects(()=>rpc("select public.create_entry('oferta',$1,null,null,100,'2026-12-08','','pix')",[branch]),/perfil/);
 });
 let director;
 await t.test('director has the same local member operations; expired responsibility revokes them',async()=>{
  await identity();await rpc("select public.record_ministry_change($1,'auxiliar','2020-01-01','')",[members[0]]);
  const term=(await rpc("select public.save_leadership(null,'congregation',$1,null,$2,'dirigente','2020-01-01',null) id",[branch,members[0]])).rows[0].id;
  await db.exec('reset role');director='00000000-0000-4000-8000-000000000055';await db.query("insert into auth.users(id,email) values($1,'director@example.test')",[director]);await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Dirigente','director@example.test','dirigente',$2,$3,$4)",[director,branch,members[0],term]);
  await identity(director);await verifyLocal();
  await identity();await rpc("select public.void_org_record('leadership',$1,'Encerrado')",[term]);await identity(director);await assert.rejects(()=>remove(members[1]),/perfil/);await assert.rejects(()=>create(),/row-level security/);
 });
 await t.test('linked members cannot be deleted and may instead be inactivated without losing entries',async()=>{
  await identity();const entry=(await rpc("select public.create_entry('dizimo',$1,$2,null,100,'2026-12-08','','pix') id",[branch,members[1]])).rows[0].id;
  await identity(secretary);await assert.rejects(()=>remove(members[1]),/Inativo/);await rpc('update public.members set active=false where id=$1',[members[1]]);
  await identity();assert.equal((await rpc('select member_id from public.entries where id=$1',[entry])).rows[0].member_id,members[1]);
  const audit=(await rpc("select * from public.audit where entity='members' and action='delete'")).rows;assert.equal(audit.length,2);
 });
 await t.test('general administrator retains church-wide member management',async()=>{
  await identity();const id=await create(other);await remove(id);assert.equal((await rpc('select id from public.members where id=$1',[id])).rows.length,0);
 });
 await t.test('read-only, inactive and anonymous users cannot delete; direct DELETE stays forbidden',async()=>{
  await db.exec('reset role');await db.query("update public.profiles set role='consulta' where id=$1",[secretary]);await identity(secretary);await assert.rejects(()=>remove(members[2]),/perfil/);
  await assert.rejects(()=>rpc('delete from public.members where id=$1',[members[2]]),/permission denied/);
  await db.exec('reset role');await db.query("update public.profiles set role='secretaria',active=false where id=$1",[secretary]);await identity(secretary);await assert.rejects(()=>remove(members[2]),/perfil/);
  await identity(null,'anon');await assert.rejects(()=>remove(members[2]),/permission denied/);
 });
 }finally{await db.close();}
});
