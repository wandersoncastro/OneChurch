import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('agenda: publication, privacy, recurrence and assignment history',async t=>{
  const db=new PGlite();
  const ids={admin:'00000000-0000-4000-8000-000000000011',secretary:'00000000-0000-4000-8000-000000000012',treasurer:'00000000-0000-4000-8000-000000000013',viewer:'00000000-0000-4000-8000-000000000014'};
  const identity=async(id,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
  const rpc=(sql,args=[])=>db.query(sql,args);
  let branch,other,member,replacement,otherMember,event,conflict,assignment,data;
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
      create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`);
    const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort();
    for(const file of files)await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
    for(const [name,id] of Object.entries(ids))await db.query('insert into auth.users(id,email) values($1,$2)',[id,name+'@example.test']);
    await identity(ids.admin);await rpc("select public.bootstrap_church('Sede de teste','Admin')");
    branch=(await rpc('select id from public.congregations')).rows[0].id;
    await db.exec('reset role');
    other=(await db.query("insert into public.congregations(name,kind) values('Outra','congregacao') returning id")).rows[0].id;
    for(const [role,id] of [['secretaria',ids.secretary],['tesoureiro',ids.treasurer],['consulta',ids.viewer]])await db.query('insert into public.profiles(id,name,email,role,congregation_id) values($1,$2,$3,$2,$4)',[id,role,role+'@example.test',branch]);
    member=(await db.query("insert into public.members(name,congregation_id,phone) values('Dirigente Original',$1,'PRIVADO') returning id",[branch])).rows[0].id;
    replacement=(await db.query("insert into public.members(name,congregation_id) values('Quem Efetivamente Atuou',$1) returning id",[branch])).rows[0].id;
    otherMember=(await db.query("insert into public.members(name,congregation_id) values('Membro de Outra',$1) returning id",[other])).rows[0].id;
    const tomorrow=(await db.query("select (current_date+1)::text date")).rows[0].date;
    data={congregation_id:branch,title:'Culto da Família',date:tomorrow,start_time:'18:30',end_time:'20:30',weeks:3,public_description:'Descrição que pode ser publicada',internal_notes:'NUNCA PUBLICAR',location:'Templo principal',porters_needed:2,show_leader:false};
    await identity(ids.admin);
    await t.test('weekly occurrences are independent and invalid data rolls back',async()=>{
      event=(await rpc('select public.save_church_event(null,$1) id',[data])).rows[0].id;
      const rows=(await rpc('select * from public.church_events order by starts_at')).rows;
      assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.series_id)).size,1);
      const second=rows[1];await rpc('select public.save_church_event($1,$2)',[second.id,{...data,title:'Somente a segunda ocorrência',weeks:1,date:second.starts_at.toISOString().slice(0,10)}]);
      assert.equal((await rpc('select title from public.church_events where id=$1',[event])).rows[0].title,data.title);
      assert.equal((await rpc('select title from public.church_events where id=$1',[second.id])).rows[0].title,'Somente a segunda ocorrência');
      await assert.rejects(()=>rpc('select public.save_church_event(null,$1)',[{...data,end_time:'17:00'}]));
      await assert.rejects(()=>rpc('select public.save_church_event(null,$1)',[{...data,weeks:13}]));
      await assert.rejects(()=>rpc("insert into public.church_events(congregation_id,title,starts_at,ends_at,created_by) values($1,'Bypass',now(),now()+interval '1 hour',$2)",[branch,ids.admin]));
    });
    await t.test('assignment enforces congregation and cross-event conflicts',async()=>{
      assignment=(await rpc("select public.assign_event_member($1,'dirigente',$2) id",[event,member])).rows[0].id;
      await assert.rejects(()=>rpc("select public.assign_event_member($1,'portaria',$2)",[event,otherMember]));
      conflict=(await rpc('select public.save_church_event(null,$1) id',[{...data,weeks:1,start_time:'19:00',end_time:'21:00'}])).rows[0].id;
      await assert.rejects(()=>rpc("select public.assign_event_member($1,'dirigente',$2)",[conflict,member]),/conflitante/);
      await assert.rejects(()=>rpc("select public.assign_event_member($1,'portaria',$2)",[event,member]),/conflitante/);
    });
    await t.test('anonymous sees only the explicit publication and never internal fields',async()=>{
      await identity(null,'anon');assert.equal((await rpc('select * from public.public_agenda_entries')).rows.length,0);
      for(const table of ['church_events','event_assignments','event_assignment_history','members','entries'])await assert.rejects(()=>rpc('select * from public.'+table));
      await assert.rejects(()=>rpc('select public.set_event_publication($1,true,false)',[event]));
      await identity(ids.admin);await rpc('select public.set_event_publication($1,true,false)',[event]);
      await identity(null,'anon');const publication=(await rpc('select * from public.public_agenda_entries')).rows[0];
      assert.equal(publication.title,data.title);assert.equal(publication.description,data.public_description);assert.equal(publication.leader_name,null);
      assert.doesNotMatch(JSON.stringify(publication),/NUNCA PUBLICAR|PRIVADO|planned_member_id|actual_member_id|internal_notes|phone|cpf/);
      await assert.rejects(()=>rpc("update public.public_agenda_entries set title='Bypass'"));
    });
    await t.test('secretariat treasury and consultation retain their existing permissions',async()=>{
      for(const id of [ids.secretary,ids.treasurer,ids.viewer]){
        await identity(id);for(const table of ['church_events','event_assignments','event_assignment_history'])assert.equal((await rpc('select * from public.'+table)).rows.length,0);
        await assert.rejects(()=>rpc('select public.save_church_event(null,$1)',[data]),/perfil/);
        await assert.rejects(()=>rpc('select public.set_event_publication($1,false,false)',[event]),/perfil/);
        await assert.rejects(()=>rpc("select public.assign_event_member($1,'portaria',$2)",[event,replacement]),/perfil/);
        await assert.rejects(()=>rpc("select public.update_event_assignment($1,'confirmed',$2,'Bypass')",[assignment,replacement]),/perfil/);
        assert.equal((await rpc('select * from public.public_agenda_entries')).rows.length,1);
      }
    });
    await t.test('substitution preserves the original assignment and updates optional public name',async()=>{
      await identity(ids.admin);await rpc('select public.save_church_event($1,$2)',[event,{...data,weeks:1,show_leader:true}]);
      assert.equal((await rpc('select leader_name from public.public_agenda_entries')).rows[0].leader_name,'DIRIGENTE ORIGINAL');
      await assert.rejects(()=>rpc("select public.update_event_assignment($1,'confirmed',$2,'')",[assignment,replacement]),/motivo/);
      await rpc("select public.update_event_assignment($1,'confirmed',$2,'Substituição combinada')",[assignment,replacement]);
      const record=(await rpc('select * from public.event_assignments where id=$1',[assignment])).rows[0];assert.equal(record.planned_member_id,member);assert.equal(record.actual_member_id,replacement);
      assert.equal((await rpc('select leader_name from public.public_agenda_entries')).rows[0].leader_name,'QUEM EFETIVAMENTE ATUOU');
      assert.equal((await rpc('select * from public.event_assignment_history where assignment_id=$1',[assignment])).rows.length,2);
      await assert.rejects(()=>rpc("select public.update_event_assignment($1,'completed',$2,'Atuação')",[assignment,replacement]),/início/);
      const yesterday=(await rpc('select (current_date-1)::text date')).rows[0].date;
      await rpc('select public.save_church_event($1,$2)',[event,{...data,weeks:1,date:yesterday,show_leader:true}]);
      await rpc("select public.update_event_assignment($1,'completed',$2,'Atuação registrada')",[assignment,replacement]);
      const completed=(await rpc('select * from public.event_assignments where id=$1',[assignment])).rows[0];assert.equal(completed.actual_member_id,replacement);assert.ok(completed.completed_at);
    });
    await t.test('a designated substitute can take the main role without losing the original plan',async()=>{
      const third=(await rpc('select * from public.church_events where series_id is not null order by starts_at desc limit 1')).rows[0];
      const primary=(await rpc("select public.assign_event_member($1,'dirigente',$2) id",[third.id,member])).rows[0].id;
      await rpc("select public.assign_event_member($1,'substituto',$2)",[third.id,replacement]);
      await rpc("select public.update_event_assignment($1,'confirmed',$2,'Substituto assumiu')",[primary,replacement]);
      await rpc('select public.save_church_event($1,$2)',[third.id,{...data,weeks:1,date:third.starts_at.toISOString().slice(0,10),start_time:'18:00'}]);
      const record=(await rpc('select * from public.event_assignments where id=$1',[primary])).rows[0];assert.equal(record.planned_member_id,member);assert.equal(record.actual_member_id,replacement);
    });
    await t.test('published changes and unpublishing are reflected atomically',async()=>{
      await rpc('select public.set_event_publication($1,true,true)',[event]);await identity(null,'anon');
      assert.equal((await rpc('select status from public.public_agenda_entries')).rows[0].status,'cancelled');
      await identity(ids.admin);await rpc('select public.set_event_publication($1,false,true)',[event]);await identity(null,'anon');assert.equal((await rpc('select * from public.public_agenda_entries')).rows.length,0);
      await db.exec('reset role');assert.ok((await db.query('select * from public.event_assignment_history')).rows.length>=3);
    });
  }finally{await db.close();}
});
