import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {agendaDatabase} from './helpers/agenda-db.mjs';
test('church-wide month closing, reopening and signed carry balances',async t=>{
 const f=await agendaDatabase(),{rpc,db,identity,admin,secretary,branch,other}=f;
 const post=async(date,amount,kind='oferta',congregation=branch)=>(await rpc("select public.create_entry($1,$2,null,$3,$4,$5,'Teste','pix') id",[kind,congregation,kind==='despesa'?expense:null,amount,date])).rows[0].id;
 const overview=async(c=null)=>(await rpc('select public.accounting_overview($1) r',[c])).rows[0].r;
 const report=async(from,to,c=null)=>(await rpc('select public.financial_report($1,$2,$3) r',[from,to,c])).rows[0].r;
 let expense,octIncome,novIncome,decIncome;
 try{
 expense=(await rpc('select id from public.expense_types order by id limit 1')).rows[0].id;
 await t.test('legacy ledger remains usable before explicit first opening',async()=>{
  octIncome=await post('2026-10-05',10000);await post('2026-10-06',13000,'despesa');novIncome=await post('2026-11-10',1000);
  assert.equal((await overview()).total,0);assert.equal((await overview()).suggested_first_month,'2026-10-01');
  await assert.rejects(()=>rpc("select public.open_first_accounting_month('2026-11-01')"),/anteriores/);
  await rpc("select public.open_first_accounting_month('2026-10-01')");await assert.rejects(()=>rpc("select public.open_first_accounting_month('2026-10-01')"),/iniciado/);
 });
 await t.test('closing negative month preserves ledger and opens next month without a fixed weekday',async()=>{
  await rpc("select public.close_accounting_month('2026-10-01',1,'Conferido')");const state=await overview();assert.equal(state.total,2);assert.equal(state.rows[0].month,'2026-11-01');assert.equal(state.rows[0].status,'aberto');
  const oct=state.rows.find(r=>r.month==='2026-10-01');assert.equal(oct.status,'fechado');assert.equal(oct.totals.opening_balance,0);assert.equal(oct.totals.closing_balance,-3000);
  const nov=state.rows[0];assert.equal(nov.totals.opening_balance,-3000);assert.equal(nov.totals.net,1000);assert.equal(nov.totals.closing_balance,-2000);
  const period=(await report('2026-11-01','2026-11-30')).total;assert.equal(period.gross,1000);assert.equal(period.opening_balance,-3000);assert.equal(period.closing_balance,-2000);
  await assert.rejects(()=>rpc("select public.close_accounting_month('2026-10-01',1,'Repetido')"),/Atualize/);
 });
 await t.test('all financial mutations are blocked in closed or unopened months, including department flows',async()=>{
  await assert.rejects(()=>post('2026-10-10',100),/fechada/);await assert.rejects(()=>rpc('select public.void_entry($1,$2)',[octIncome,'Estorno bloqueado']),/fechada/);await assert.rejects(()=>post('2026-12-01',100),/aberta/);
  const dep=(await rpc("select public.save_department(null,'Departamento',null,null,'',true) id")).rows[0].id;
  await assert.rejects(()=>rpc("select public.create_department_entry($1,'oferta',$2,null,100,'2026-10-05','Oferta','pix')",[dep,branch]),/fechada/);
  await assert.rejects(()=>rpc("select public.create_department_entry($1,'oferta',$2,null,100,'2026-10-05','Oferta','pix')",[dep,other]),/fechada/);
 });
 await t.test('only the latest closed month can reopen; newer open balances immediately reflect corrections',async()=>{
  await rpc("select public.close_accounting_month('2026-11-01',1,'Conferido')");decIncome=await post('2026-12-05',2000);
  await assert.rejects(()=>rpc("select public.reopen_accounting_month('2026-10-01',2,'Corrigir mês antigo')"),/último/);
  await assert.rejects(()=>rpc("select public.reopen_accounting_month('2026-11-01',2,'')"),/motivo/);
  await rpc("select public.reopen_accounting_month('2026-11-01',2,'Conferir despesa ausente')");await rpc('select public.void_entry($1,$2)',[novIncome,'Receita incorreta']);await post('2026-11-15',500,'despesa');
  let state=await overview();assert.equal(state.rows.find(r=>r.month==='2026-12-01').totals.opening_balance,-3500);assert.equal(state.rows.find(r=>r.month==='2026-12-01').totals.closing_balance,-1500);
  await assert.rejects(()=>rpc("select public.close_accounting_month('2026-12-01',1,'')"),/primeiro/);
  await rpc("select public.close_accounting_month('2026-11-01',3,'Conferido novamente')");state=await overview();assert.equal(state.total,3);assert.equal(state.rows.filter(r=>r.month==='2026-12-01').length,1);
  const history=(await rpc("select * from public.accounting_period_history where month='2026-11-01' order by recorded_at,id")).rows;assert.equal(history.filter(h=>h.action==='fechamento').length,2);assert.equal(history.filter(h=>h.action==='reabertura').length,1);
  assert.equal((await report('2026-12-01','2026-12-31')).total.net,2000);
 });
 await t.test('scoped treasury reads local accumulated balances but cannot see global snapshots or close',async()=>{
  await post('2026-12-05',50000,'oferta',other);const user=randomUUID();await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[user,user+'@example.test']);await db.query("insert into public.profiles(id,name,email,role,congregation_id) values($1,'Tesouraria','t@example.test','tesoureiro',$2)",[user,branch]);await identity(user);
  const state=await overview();assert.equal(state.can_manage,false);assert.equal(state.rows[0].totals.closing_balance,-1500);assert.equal((await report('2026-12-01','2026-12-31')).total.closing_balance,-1500);
  await assert.rejects(()=>overview(other),/restrito/);await assert.rejects(()=>rpc("select public.close_accounting_month('2026-12-01',1,'')"),/administrador/);await assert.rejects(()=>rpc("select public.reopen_accounting_month('2026-11-01',4,'Corrigir')"),/administrador/);
  await assert.rejects(()=>rpc('select * from public.accounting_periods'),/permission denied/);assert.equal((await rpc('select * from public.accounting_period_history')).rows.length,0);
 });
 await t.test('secretariat and anonymous cannot read accounting reports or transition periods',async()=>{
  await identity(secretary);await assert.rejects(()=>overview(),/autorizada/);await assert.rejects(()=>rpc("select public.close_accounting_month('2026-12-01',1,'')"),/administrador/);
  await identity(null,'anon');await assert.rejects(()=>overview(),/permission denied/);await assert.rejects(()=>rpc('select * from public.accounting_period_history'),/permission denied/);
 });
 await t.test('December rolls into January without resetting balances; department cash also carries negatives',async()=>{
  await identity(admin);await rpc("select public.close_accounting_month('2026-12-01',1,'Fechamento anual')");const state=await overview();assert.equal(state.rows[0].month,'2027-01-01');assert.equal(state.rows[0].totals.opening_balance,48500);
  const dep=(await rpc("select public.save_department(null,'Caixa com saldo',null,null,'',true) id")).rows[0].id;
  await rpc("select public.create_department_entry($1,'oferta',$2,null,500,'2027-01-01','Oferta','pix')",[dep,branch]);await rpc("select public.create_department_entry($1,'despesa',$2,$3,700,'2027-01-02','Despesa','pix')",[dep,branch,expense]);
  const cash=(await rpc("select public.department_cash_report($1,'2027-02-01','2027-02-28') r",[dep])).rows[0].r;assert.equal(cash.opening_balance,-200);assert.equal(cash.closing_balance,-200);
  const reportJan=await report('2027-01-01','2027-01-31');assert.equal(reportJan.total.closing_balance,48300);
 });
 }finally{await db.close();}
});
