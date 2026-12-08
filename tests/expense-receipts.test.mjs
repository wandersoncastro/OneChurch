import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {agendaDatabase} from './helpers/agenda-db.mjs';
test('optional expense receipts stay private, atomic and respect closed months',async t=>{
 const f=await agendaDatabase(),{db,rpc,identity,admin,secretary,branch,other,members}=f;
 const expense=(await rpc('select id from public.expense_types limit 1')).rows[0].id;
 const data={congregation_id:branch,expense_type_id:expense,amount:1500,date:'2026-12-05',description:'Materiais',method:'pix'};
 const create=async(payload=data,file=null,request=randomUUID())=>(await rpc('select public.create_expense_with_receipt($1,$2,$3) id',[request,payload,file])).rows[0].id;
 const info=async(id)=>(await rpc('select public.expense_receipt_info($1) r',[id])).rows[0].r;
 const upload=async(owner=admin)=>{const file={path:owner+'/'+randomUUID()+'.pdf',name:'Nota fiscal.pdf',mime:'application/pdf',size:100};await rpc('insert into storage.objects(bucket_id,name) values($1,$2)',['expense-receipts',file.path]);return file;};
 let without,withFile,proof,late;
 try{
 await t.test('expense may be saved without file, and retries create only one ledger entry',async()=>{
  const request=randomUUID();without=await create(data,null,request);assert.equal(await create(data,null,request),without);assert.equal((await info(without)).attachment,null);assert.equal((await info(without)).can_attach,true);
  await assert.rejects(()=>create({...data,amount:1600},null,request),/Identificador/);
 });
 await t.test('file and expense commit together; invalid attachment rolls back the financial record',async()=>{
  proof=await upload();const before=(await rpc('select count(*)::int n from public.entries')).rows[0].n;
  await assert.rejects(()=>create(data,{...proof,size:10485761}),/check constraint/);assert.equal((await rpc('select count(*)::int n from public.entries')).rows[0].n,before);
  await assert.rejects(()=>create(data,{...proof,path:admin+'/'+randomUUID()+'.pdf'}),/Envie/);
  withFile=await create(data,proof);assert.equal((await info(withFile)).attachment.path,proof.path);assert.equal((await info(withFile)).can_attach,false);
  await assert.rejects(()=>rpc('select public.attach_expense_receipt($1,$2)',[without,proof]),/Envie/);
  assert.equal((await rpc('select count(*)::int n from public.entries')).rows[0].n,before+1);
 });
 await t.test('only unlinked staging files can be deleted; saved proof is immutable and remains after estorno',async()=>{
  await rpc('delete from storage.objects where name=$1',[proof.path]);assert.equal((await rpc('select * from storage.objects where name=$1',[proof.path])).rows.length,1);
  const unused=await upload();await rpc('delete from storage.objects where name=$1',[unused.path]);assert.equal((await rpc('select * from storage.objects where name=$1',[unused.path])).rows.length,0);
  await assert.rejects(()=>rpc("update public.expense_receipts set filename='Trocar' where entry_id=$1",[withFile]),/permission denied/);
  await rpc('select public.void_entry($1,$2)',[withFile,'Despesa incorreta']);assert.equal((await info(withFile)).attachment.path,proof.path);
 });
 await t.test('late upload works only in an open month; file never changes amounts or closing snapshots',async()=>{
  late=await upload();await rpc('select public.attach_expense_receipt($1,$2)',[without,late]);assert.equal((await info(without)).attachment.path,late.path);
  const bare=await create();const staged=await upload();await rpc("select public.open_first_accounting_month('2026-12-01')");await rpc("select public.close_accounting_month('2026-12-01',1,'Conferido')");assert.equal((await info(bare)).can_attach,false);
  await assert.rejects(()=>rpc('select public.attach_expense_receipt($1,$2)',[bare,staged]),/fechado/);assert.equal((await info(without)).attachment.path,late.path);
  await rpc("select public.reopen_accounting_month('2026-12-01',2,'Incluir comprovante')");await rpc('select public.attach_expense_receipt($1,$2)',[bare,staged]);assert.equal((await info(bare)).attachment.path,staged.path);
 });
 await t.test('department treasury cannot access another department or general expense files',async()=>{
  const root=(await rpc("select public.save_department(null,'Geral',null,null,'',true) id")).rows[0].id,dep=(await rpc("select public.save_department(null,'Local',$1,$2,'',true) id",[branch,root])).rows[0].id;
  const term=(await rpc("select public.save_leadership(null,'department',null,$1,$2,'tesoureiro','2020-01-01',null) id",[dep,members[1]])).rows[0].id,user=randomUUID();
  await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[user,user+'@example.test']);await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Tesouro','t@example.test','departamento',$2,$3,$4)",[user,branch,members[1],term]);await identity(user);
  assert.equal((await rpc('select * from public.expense_receipts')).rows.length,0);assert.equal((await rpc('select * from storage.objects where name=$1',[proof.path])).rows.length,0);await assert.rejects(()=>info(without),/indisponível/);
  const own=await upload(user),id=await create({...data,department_id:dep},own);assert.equal((await info(id)).attachment.path,own.path);await assert.rejects(()=>create(data),/perfil/);
 });
 await t.test('secretariat and anonymous cannot read receipts or upload staging files',async()=>{
  await identity(secretary);assert.equal((await rpc('select * from public.expense_receipts')).rows.length,0);await assert.rejects(()=>info(without),/indisponível/);await assert.rejects(()=>upload(secretary),/row-level security/);
  await identity(null,'anon');await assert.rejects(()=>info(without),/permission denied/);await assert.rejects(()=>rpc('select * from public.expense_receipts'),/permission denied/);
 });
 }finally{await db.close();}
});
