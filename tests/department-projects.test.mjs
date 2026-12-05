import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {agendaDatabase} from './helpers/agenda-db.mjs';

test('department projects, cash and monthly installment payments',async t=>{
 const f=await agendaDatabase(),{db,rpc,identity,admin,secretary,branch,other,members}=f;
 const project=async(department,type='lanches',extra={})=>(await rpc('select public.save_department_project(null,$1,$2) id',[department,{name:'Projeto teste',type,starts_on:'2026-01-01',status:'ativo',...extra}])).rows[0].id;
 const post=async(p,amount=10000,extra={})=>{const d={kind:'oferta',congregation:branch,expense:null,date:'2026-02-01',description:'Venda teste',method:'pix',request:randomUUID(),...extra};return (await rpc('select public.create_project_entry($1,$2,$3,$4,$5,$6,$7,$8,$9) id',[p,d.kind,d.congregation,d.expense,amount,d.date,d.description,d.method,d.request])).rows[0].id;};
 let root,local,foreign,sales,carne,pledge,installments,expenseType,payment;
 try{
 await t.test('projects validate departments, optional event, dates and goals',async()=>{
  root=(await rpc("select public.save_department(null,'Geral',null,null,'',true) id")).rows[0].id;
  local=(await rpc("select public.save_department(null,'Local',$1,$2,'',true) id",[branch,root])).rows[0].id;
  foreign=(await rpc("select public.save_department(null,'Outro',$1,$2,'',true) id",[other,root])).rows[0].id;
  const e=await f.event({department_id:local});sales=await project(local,'lanches',{event_id:e,goal_cents:50000});
  await assert.rejects(()=>project(foreign,'bazar',{event_id:e}),/evento/);
  await assert.rejects(()=>project(local,'invalid'),/check constraint/);
  await assert.rejects(()=>project(local,'bazar',{ends_on:'2025-01-01'}),/check constraint/);
  await assert.rejects(()=>project(local,'bazar',{goal_cents:-1}),/check constraint/);
  assert.equal((await rpc('select * from public.department_project_events($1)',[local])).rows.length,1);
 });
 await t.test('project revenues, expenses and separate offers enter congregation totals exactly once',async()=>{
  expenseType=(await rpc("insert into public.expense_types(name) values('Materiais') returning id")).rows[0].id;
  await post(sales,10000);await post(sales,2500,{kind:'despesa',expense:expenseType});
  await rpc("select public.create_department_entry($1,'oferta',$2,null,3000,'2026-02-01','Oferta avulsa','dinheiro')",[local,branch]);
  const totals=(await rpc('select * from public.department_project_totals($1)',[local])).rows[0];assert.equal(Number(totals.income),10000);assert.equal(Number(totals.expenses),2500);assert.equal(Number(totals.net),7500);
  const report=(await rpc("select public.financial_report('2026-01-01','2026-12-31',null) r")).rows[0].r;assert.equal(report.total.gross,13000);assert.equal(report.total.net,10500);
  const request=randomUUID(),a=await post(sales,500,{request});assert.equal(await post(sales,500,{request}),a);await assert.rejects(()=>post(sales,600,{request}),/Identificador/);
 });
 await t.test('secretariat organizes projects without posting money or reading installment identities',async()=>{
  await identity(secretary);await project(local,'bazar');await assert.rejects(()=>project(foreign),/perfil/);
  await assert.rejects(()=>post(sales),/indisponível/);assert.equal((await rpc('select * from public.department_project_totals($1)',[local])).rows.length,0);
  assert.equal((await rpc('select * from public.project_pledges')).rows.length,0);
  await identity(admin);
 });
 await t.test('monthly carnês use calendar month ends, never create cash before payment',async()=>{
  carne=await project(local,'carne');const count=(await rpc('select count(*)::int n from public.entries')).rows[0].n;
  const request=randomUUID();pledge=(await rpc("select public.create_project_pledge($1,'Participante teste',3,1000,'2026-01-31',$2) id",[carne,request])).rows[0].id;
  assert.equal((await rpc("select public.create_project_pledge($1,'Participante teste',3,1000,'2026-01-31',$2) id",[carne,request])).rows[0].id,pledge);
  installments=(await rpc('select * from public.project_installment_balances($1)',[carne])).rows;assert.deepEqual(installments.map(i=>new Date(i.due_date).toISOString().slice(0,10)),['2026-01-31','2026-02-28','2026-03-31']);
  assert.equal((await rpc('select count(*)::int n from public.entries')).rows[0].n,count);
  await assert.rejects(()=>rpc('select public.save_department_project($1,$2,$3)',[carne,local,{name:'Alteração',type:'lanches',starts_on:'2026-01-01',status:'ativo'}]),/manter seu tipo/);
  await assert.rejects(()=>rpc("select public.create_project_pledge($1,'Teste',0,100,'2026-01-01',$2)",[carne,randomUUID()]),/parcelas/);
  await assert.rejects(()=>rpc("select public.create_project_pledge($1,'Teste',1,100,'2026-01-01',$2)",[sales,randomUUID()]),/carnê ativo/);
 });
 await t.test('partial payments prevent overpayment and retries, and estorno reopens the debt',async()=>{
  const i=installments[0].id,request=randomUUID();const pay=(amount=400,key=request)=>rpc("select public.pay_project_installment($1,$2,$3,'2026-02-01','pix',$4) id",[i,branch,amount,key]);
  payment=(await pay()).rows[0].id;assert.equal((await pay()).rows[0].id,payment);await assert.rejects(()=>pay(500),/identificador/);await assert.rejects(()=>pay(601,randomUUID()),/saldo pendente/);
  assert.equal(Number((await rpc('select * from public.project_installment_balances($1)',[carne])).rows[0].paid_cents),400);
  await assert.rejects(()=>rpc("select public.cancel_project_pledge($1,'Cancelamento solicitado')",[pledge]),/pagamentos/);
  await rpc("select public.void_department_entry($1,'Recebimento incorreto')",[payment]);assert.equal(Number((await rpc('select * from public.project_installment_balances($1)',[carne])).rows[0].paid_cents),0);
  await rpc("select public.cancel_project_pledge($1,'Cancelamento solicitado')",[pledge]);await assert.rejects(()=>pay(100,randomUUID()),/cancelado/);
 });
 await t.test('department treasurer cannot inspect or post another department or general finance',async()=>{
  const user=randomUUID(),term=(await rpc("select public.save_leadership(null,'department',null,$1,$2,'tesoureiro','2020-01-01',null) id",[local,members[1]])).rows[0].id;
  await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[user,user+'@example.test']);await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Tesoureiro','teste@example.test','departamento',$2,$3,$4)",[user,branch,members[1],term]);await identity(user);
  assert.ok((await rpc('select * from public.department_projects')).rows.every(p=>p.department_id===local));
  await post(sales,200);await assert.rejects(()=>post(sales,200,{congregation:other}),/Congregação/);
  const foreignId=await (async()=>{await identity(admin);const id=await project(foreign);await identity(user);return id;})();
  await assert.rejects(()=>post(foreignId),/indisponível/);await assert.rejects(()=>rpc("select public.financial_report('2026-01-01','2026-12-31',null)"),/autorizado/);
  await assert.rejects(()=>rpc("update public.entries set amount_cents=1 where id=$1",[payment]),/permission denied/);
 });
 await t.test('anonymous cannot see projects, participants, balances or payment RPCs',async()=>{
  await identity(null,'anon');for(const table of ['department_projects','project_pledges','project_installments'])await assert.rejects(()=>rpc('select * from public.'+table),/permission denied/);
  await assert.rejects(()=>rpc('select * from public.project_installment_balances($1)',[carne]),/permission denied/);
 });
 await t.test('congregation treasury can enter project cash but cannot edit leadership',async()=>{
  const user=randomUUID();await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[user,user+'@example.test']);await db.query("insert into public.profiles(id,name,email,role,congregation_id) values($1,'Tesouraria','tes@example.test','tesoureiro',$2)",[user,branch]);await identity(user);
  const directory=(await rpc('select public.organization_directory() d')).rows[0].d;
  assert.ok(directory.departments.some(d=>d.id===local&&d.can_finance&&d.can_post_finance&&!d.can_manage));
  assert.ok(!directory.departments.some(d=>d.id===foreign));await post(sales,100);
  await assert.rejects(()=>rpc("select public.save_leadership(null,'department',null,$1,$2,'coordenador','2020-01-01',null)",[local,members[1]]),/perfil/);
 });
 }finally{await db.close();}
});
