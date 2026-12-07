import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaDatabase} from './helpers/agenda-db.mjs';
import {nextClosingDates} from '../apps/onechurch/src/lib/closing-dates.mjs';
test('monthly local reminders use first Saturday at 09:00 in Brasília, not device timezone',()=>{
 const dates=nextClosingDates(new Date('2026-11-01T00:00:00Z'));
 assert.equal(dates.length,12);assert.equal(dates[0].date.toISOString(),'2026-11-07T12:00:00.000Z');assert.equal(dates[1].date.toISOString(),'2026-12-05T12:00:00.000Z');assert.equal(new Set(dates.map(d=>d.key)).size,12);
 for(const d of dates){assert.equal(d.date.getUTCDay(),6);assert.ok(d.date.getUTCDate()<=7);}
 assert.equal(nextClosingDates(new Date('2026-11-07T12:00:00Z'))[0].key,'2026-12');
 assert.equal(nextClosingDates(new Date('2026-12-31T23:30:00-03:00'))[0].date.toISOString(),'2027-01-02T12:00:00.000Z');
});
test('closing alert is private, date-based and disappears after overdue months close',async()=>{
 const f=await agendaDatabase(),{db,rpc,identity,admin,secretary}=f;
 try{
  const get=async()=>(await rpc('select public.accounting_closing_alert() r')).rows[0].r;
  assert.equal((await get()).enabled,false);
  await db.exec('reset role');const due=(await db.query("select private.accounting_reminder_due('2026-10-01')::text d,private.accounting_reminder_due('2027-04-01')::text e")).rows[0];assert.equal(due.d,'2026-11-07');assert.equal(due.e,'2027-05-01');await identity(admin);
  const dates=(await rpc("select (date_trunc('month',now() at time zone 'America/Sao_Paulo')-interval '2 months')::date::text old,date_trunc('month',now() at time zone 'America/Sao_Paulo')::date::text current")).rows[0];
  await rpc('select public.open_first_accounting_month($1)',[dates.old]);let status=await get();assert.equal(status.is_due,true);assert.equal(status.pending_month,dates.old);assert.equal(status.current_is_open,false);
  for(let i=0;i<2;i++){const rows=(await rpc('select public.accounting_overview() r')).rows[0].r;const first=rows.rows.find(r=>r.month===rows.first_open);await rpc("select public.close_accounting_month($1,$2,'Teste')",[first.month,first.version]);}
  status=await get();assert.equal(status.is_due,false);assert.equal(status.open_past_count,0);assert.equal(status.current_is_open,true);
  await identity(secretary);await assert.rejects(()=>get(),/administrador/);await identity(null,'anon');await assert.rejects(()=>get(),/permission denied/);
 }finally{await db.close();}
});
