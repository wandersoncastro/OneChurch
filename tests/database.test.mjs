import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('Supabase migrations: real PostgreSQL policies and financial RPCs',async t=>{
  const db=new PGlite();
  const ids={admin:'00000000-0000-4000-8000-000000000001',treasurer:'00000000-0000-4000-8000-000000000002',secretary:'00000000-0000-4000-8000-000000000003',viewer:'00000000-0000-4000-8000-000000000004',other:'00000000-0000-4000-8000-000000000005',branch:'10000000-0000-4000-8000-000000000002',member:'20000000-0000-4000-8000-000000000002',expense:'30000000-0000-4000-8000-000000000001'};
  const identity=async user=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role authenticated');};
  const rpc=async(sql,args=[])=>db.query(sql,args);
  let headquarters,entryId;
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create schema auth;create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
      create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
      alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`);
    await t.test('migrations execute against PostgreSQL',async()=>{const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort();for(const name of files)await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));});
    await t.test('public API never exposes elevated implementations',async()=>{
      const exposed=await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute')");
      assert.equal(exposed.rows.length,0);
      assert.equal((await db.query("select has_schema_privilege('anon','private','usage') allowed")).rows[0].allowed,false);
    });
    for(const [role,id] of Object.entries(ids).filter(([name])=>['admin','treasurer','secretary','viewer','other'].includes(name)))await db.query('insert into auth.users(id,email) values($1,$2)',[id,role+'@example.test']);
    await t.test('bootstrap is authenticated and one-time only',async()=>{
      await identity(ids.admin);await rpc("select public.bootstrap_church('Sede de teste','Admin')");
      headquarters=(await rpc("select id from public.congregations where kind='sede'")).rows[0].id;
      await assert.rejects(()=>rpc("select public.bootstrap_church('Outra sede','Admin')"));
    });
    await db.exec('reset role');await db.query("insert into public.congregations(id,name,kind) values($1,'Filial Norte','congregacao')",[ids.branch]);
    for(const [role,uid] of [['tesoureiro',ids.treasurer],['secretaria',ids.secretary],['consulta',ids.viewer]])await db.query('insert into public.profiles(id,name,email,role,congregation_id) values($1,$2,$3,$4,$5)',[uid,role,role+'@example.test',role,ids.branch]);
    await db.query("insert into public.members(id,name,congregation_id) values($1,'Membro Norte',$2)",[ids.member,ids.branch]);await db.query("insert into public.expense_types(id,name) values($1,'Tipo de teste')",[ids.expense]);
    await t.test('profiles cannot elevate their own role and branches cannot read headquarters',async()=>{
      await identity(ids.treasurer);assert.equal((await rpc('select * from public.congregations')).rows.length,1);
      await assert.rejects(()=>rpc("update public.profiles set role='admin',congregation_id=null where id=$1",[ids.treasurer]));
      await assert.rejects(()=>rpc('select public.financial_report($1,$2,$3)',['2026-12-01','2026-12-31',headquarters]));
      await identity(ids.other);assert.equal((await rpc('select * from public.members')).rows.length,0);await assert.rejects(()=>rpc("select public.bootstrap_church('Outra igreja','Outro')"));
    });
    await t.test('member updates and media paths respect congregation scope',async()=>{
      await identity(ids.secretary);await rpc("update public.members set phone='teste' where id=$1",[ids.member]);
      await assert.rejects(()=>rpc("update public.members set congregation_id=$1 where id=$2",[headquarters,ids.member]));
      await assert.rejects(()=>rpc("update public.members set cpf='11111111111' where id=$1",[ids.member]));
      await assert.rejects(()=>rpc('update public.members set photo_path=$1 where id=$2',[`congregations/${headquarters}/photo.png`,ids.member]));
      await identity(ids.viewer);assert.equal((await rpc('update public.members set phone=$1 where id=$2 returning id',['proibido',ids.member])).rows.length,0);
      await identity(ids.treasurer);assert.equal((await rpc('select public.media_allowed($1,true) ok',[`users/${ids.treasurer}/assinatura.png`])).rows[0].ok,true);
      assert.equal((await rpc('select public.media_allowed($1,true) ok',[`users/${ids.admin}/assinatura.png`])).rows[0].ok,false);
      assert.equal((await rpc('select public.media_allowed($1,true) ok',[`congregations/${headquarters}/foto.png`])).rows[0].ok,false);
      assert.equal((await rpc("select public.media_allowed('global/pastor/assinatura.png',true) ok")).rows[0].ok,false);
    });
    const create=async(kind,amount,member=ids.member,expense=null,branch=ids.branch)=>rpc('select public.create_entry($1,$2,$3,$4,$5,$6,$7,$8) id',[kind,branch,member,expense,amount,'2026-12-01','','pix']);
    await t.test('financial constraints cannot be bypassed by direct API writes',async()=>{
      await identity(ids.viewer);await assert.rejects(()=>create('dizimo',100));await assert.rejects(()=>rpc("insert into public.entries(kind,congregation_id,amount_cents,date,method,created_by) values('oferta',$1,1,'2026-12-01','pix',$2)",[ids.branch,ids.viewer]));
      await identity(ids.treasurer);await assert.rejects(()=>create('dizimo',100,null));await assert.rejects(()=>create('despesa',100,null,null));await assert.rejects(()=>create('dizimo',-1));await assert.rejects(()=>create('oferta',100,null,null,headquarters));
      entryId=(await create('dizimo',10001)).rows[0].id;await create('oferta',2099,null);await create('despesa',3000,null,ids.expense);
      const summary=(await rpc('select public.financial_report($1,$2,null) report',['2026-12-01','2026-12-31'])).rows[0].report;
      assert.deepEqual(summary.total,{gross:12100,expenses:3000,net:9100,tithes:10001,offerings:2099,opening_balance:0,closing_balance:9100});
    });
    await t.test('receipt binds the real author and retains the original signature',async()=>{
      await identity(ids.treasurer);await assert.rejects(()=>rpc('select public.issue_receipt($1)',[entryId]));
      const path=`users/${ids.treasurer}/signature-original.png`;await rpc('select public.set_my_signature($1)',[path]);
      const first=(await rpc('select public.issue_receipt($1) receipt',[entryId])).rows[0].receipt;assert.equal(first.signature_path,path);assert.equal(first.treasurer_name,'tesoureiro');
      await rpc('select public.set_my_signature($1)',[`users/${ids.treasurer}/signature-new.png`]);
      assert.deepEqual((await rpc('select public.issue_receipt($1) receipt',[entryId])).rows[0].receipt,first);
      await assert.rejects(()=>rpc("update public.receipts set snapshot='{}'"));
    });
    await t.test('secretariat has member/card access but no financial data or RPCs',async()=>{
      await identity(ids.secretary);
      assert.equal((await rpc('select * from public.members')).rows.length,1);
      assert.equal((await rpc('select * from public.congregations')).rows.length,1);
      assert.equal((await rpc('select * from public.document_settings')).rows.length,1);
      for(const table of ['entries','receipts','expense_types'])assert.equal((await rpc('select * from public.'+table)).rows.length,0,table+' must be hidden');
      await assert.rejects(()=>rpc('select public.financial_report($1,$2,null)',['2026-12-01','2026-12-31']),/Acesso não autorizado/);
      await assert.rejects(()=>rpc('select private.financial_report($1,$2,null)',['2026-12-01','2026-12-31']),/Acesso não autorizado/);
      await assert.rejects(()=>create('oferta',100,null));
      await assert.rejects(()=>rpc('select public.issue_receipt($1)',[entryId]));
      await assert.rejects(()=>rpc('select public.void_entry($1,$2)',[entryId,'Proibido']));
      assert.equal((await rpc('select public.media_allowed($1,false) ok',['users/'+ids.treasurer+'/signature-original.png'])).rows[0].ok,false);
      assert.equal((await rpc('select public.media_allowed($1,true) ok',['congregations/'+ids.branch+'/member/photo.png'])).rows[0].ok,true);
      assert.equal((await rpc("select public.media_allowed('global/pastor/assinatura.png',false) ok")).rows[0].ok,true);
      // Even a secretariat profile with access to all congregations cannot read finance.
      await db.exec('reset role');await db.query('update public.profiles set congregation_id=null where id=$1',[ids.secretary]);await identity(ids.secretary);
      assert.equal((await rpc('select * from public.congregations')).rows.length,2);
      assert.equal((await rpc('select * from public.entries')).rows.length,0);
      await assert.rejects(()=>rpc('select public.financial_report($1,$2,null)',['2026-12-01','2026-12-31']));
      await identity(ids.viewer);assert.ok((await rpc('select * from public.entries')).rows.length>0);
      assert.ok((await rpc('select public.financial_report($1,$2,null) report',['2026-12-01','2026-12-31'])).rows[0].report.total.gross>0);
    });
    await t.test('voids exclude totals and prohibit receipt reissue',async()=>{
      await identity(ids.treasurer);await assert.rejects(()=>rpc('select public.void_entry($1,$2)',[entryId,'']));await rpc('select public.void_entry($1,$2)',[entryId,'Duplicidade']);
      const summary=(await rpc('select public.financial_report($1,$2,null) report',['2026-12-01','2026-12-31'])).rows[0].report;assert.equal(summary.total.net,-901);assert.equal(summary.total.gross,2099);
      await assert.rejects(()=>rpc('select public.issue_receipt($1)',[entryId]));await assert.rejects(()=>rpc('select public.void_entry($1,$2)',[entryId,'De novo']));
    });
    await t.test('reports aggregate beyond the client row limit',async()=>{
      await db.exec('reset role');await db.query("insert into public.entries(kind,congregation_id,amount_cents,date,method,created_by) select 'oferta',$1,1,'2026-12-01','pix',$2 from generate_series(1,1001)",[ids.branch,ids.treasurer]);
      await identity(ids.treasurer);const summary=(await rpc('select public.financial_report($1,$2,null) report',['2026-12-01','2026-12-31'])).rows[0].report;assert.equal(summary.total.gross,3100);
    });
    await t.test('inactive profiles immediately lose data and RPC access',async()=>{
      await db.exec('reset role');await db.query('update public.profiles set active=false where id=$1',[ids.treasurer]);await identity(ids.treasurer);
      assert.equal((await rpc('select * from public.entries')).rows.length,0);await assert.rejects(()=>create('oferta',100,null));await assert.rejects(()=>rpc('select public.financial_report($1,$2,null)',['2026-12-01','2026-12-31']));
      assert.equal((await rpc('select public.media_allowed($1,false) ok',[`users/${ids.treasurer}/signature-original.png`])).rows[0].ok,false);
    });
  }finally{await db.close();}
});
