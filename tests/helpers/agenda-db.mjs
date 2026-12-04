import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
export async function agendaDatabase(){
  const db=new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
    create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`);
  for(const file of (await readdir(new URL('../../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  const admin='00000000-0000-4000-8000-000000000091',secretary='00000000-0000-4000-8000-000000000092';
  const identity=async(id=admin,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
  for(const id of [admin,secretary])await db.query('insert into auth.users(id,email) values($1,$2)',[id,id+'@example.test']);
  await identity();await db.query("select public.bootstrap_church('Sede','Admin')");const branch=(await db.query('select id from public.congregations')).rows[0].id;
  await db.exec('reset role');const other=(await db.query("insert into public.congregations(name,kind) values('Outra','congregacao') returning id")).rows[0].id;
  await db.query("insert into public.profiles(id,name,email,role,congregation_id) values($1,'Secretaria','secretary@example.test','secretaria',$2)",[secretary,branch]);
  const members=[];for(let i=0;i<4;i++)members.push((await db.query('insert into public.members(name,congregation_id) values($1,$2) returning id',['Pessoa '+i,i===3?other:branch])).rows[0].id);
  const dates=(await db.query("select (current_date+1)::text future,(current_date-1)::text yesterday,(current_date-7)::text older")).rows[0];
  const base={congregation_id:branch,title:'Culto',date:dates.future,start_time:'18:30',end_time:'20:30',weeks:1,porters_needed:3,show_leader:false,public_description:'Informação pública',internal_notes:'PRIVADO',location:'Templo'};
  const event=async(extra={})=>(await db.query('select public.save_church_event(null,$1) id',[{...base,...extra}])).rows[0].id;
  await identity();return {db,admin,secretary,branch,other,members,dates,base,event,identity,rpc:(sql,args=[])=>db.query(sql,args)};
}
