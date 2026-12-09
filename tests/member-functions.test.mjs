import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaDatabase} from './helpers/agenda-db.mjs';
test('ministry, departments, mandates and responsibility-based access',async t=>{
 const f=await agendaDatabase();const {db,admin,secretary,branch,other,members,identity,rpc}=f;
 const change=async(m,role,date)=> (await rpc('select public.record_ministry_change($1,$2,$3,$4) id',[m,role,date,'Cadastro histórico'])).rows[0].id;
 const dep=async(name,c=null,parent=null)=>(await rpc('select public.save_department(null,$1,$2,$3,$4,true) id',[name,c,parent,'Descrição'])).rows[0].id;
 const lead=async(scope,c,d,m,role,start='2023-01-01',end=null)=>(await rpc('select public.save_leadership(null,$1,$2,$3,$4,$5,$6,$7) id',[scope,c,d,m,role,start,end])).rows[0].id;
 let root,local,foreign,president,director,departmentTreasurer,secondTreasurer;
 const dirUser='00000000-0000-4000-8000-000000000071',deptUser='00000000-0000-4000-8000-000000000072';
 try{
 await t.test('legacy members have no invented consecration date',async()=>{
  const report=(await rpc("select public.ministry_report('2026-01-01') report")).rows[0].report;
  assert.equal(report.total,4);assert.equal(report.rows[0].since_date,null);
  await assert.rejects(()=>rpc("update public.members set position='Pastor' where id=$1",[members[0]]),/histórico ministerial/);
 });
 await t.test('promotion may skip levels and backdated entries preserve the actual latest role',async()=>{
  await change(members[0],'auxiliar','2010-01-01');await change(members[0],'presbitero','2015-03-10');await change(members[0],'pastor','2020-05-01');await change(members[0],'diacono','2012-01-01');
  assert.equal((await rpc('select position from public.members where id=$1',[members[0]])).rows[0].position,'Pastor');
  const report=(await rpc("select public.ministry_report('2013-01-01',null,'diacono') report")).rows[0].report;
  assert.equal(report.total,1);assert.equal(report.rows[0].years,1);assert.equal(report.rows[0].since_date,'2012-01-01');
  await assert.rejects(()=>change(members[0],'auxiliar','2999-01-01'),/futura/);
  await assert.rejects(()=>change(members[0],'pastor','2012-01-01'),/Já há/);
 });
 await t.test('corrections retain voided history and update the current display',async()=>{
  const id=await change(members[2],'auxiliar','2020-01-01');await rpc('select public.void_ministry_change($1,$2)',[id,'Lançamento na pessoa errada']);
  assert.equal((await rpc('select position from public.members where id=$1',[members[2]])).rows[0].position,'Membro');
  assert.ok((await rpc('select voided_at from public.member_ministry_history where id=$1',[id])).rows[0].voided_at);
  await change(members[2],'auxiliar','2010-01-01');const middle=await change(members[2],'presbitero','2015-01-01');await change(members[2],'auxiliar','2021-01-01');
  await rpc('select public.void_ministry_change($1,$2)',[middle,'Registro intermediário incorreto']);
  const report=(await rpc("select public.ministry_report('2022-01-01') r")).rows[0].r;
  assert.equal(report.rows.find(r=>r.id===members[2]).since_date,'2010-01-01');
  await change(members[2],'membro','2022-01-01');
 });
 await t.test('local departments belong to the headquarters department and preserve their scope',async()=>{
  root=await dep('Louvor');local=await dep('Louvor local',branch,root);foreign=await dep('Louvor outra',other,root);
  assert.equal((await rpc('select * from public.departments')).rows.length,3);
  await assert.rejects(()=>dep('Filho inválido',branch,local),/departamento geral/);
  await assert.rejects(()=>rpc('select public.save_department($1,$2,$3,$4,$5,true)',[local,'Mover',other,root,'']),/permanentes/);
 });
 await t.test('ordinary members may lead departments; multiple coordinators and secretaries are allowed',async()=>{
  departmentTreasurer=await lead('department',null,local,members[2],'tesoureiro');
  await lead('department',null,local,members[1],'coordenador');await lead('department',null,local,members[2],'coordenador');
  await lead('department',null,local,members[1],'secretario');await lead('department',null,local,members[2],'secretario');
  await lead('department',null,local,members[1],'presidente');await assert.rejects(()=>lead('department',null,local,members[2],'presidente'),/ocupada/);
  assert.equal((await rpc('select * from public.department_memberships where department_id=$1',[local])).rows.length,2);
  await assert.rejects(()=>lead('department',null,local,members[3],'coordenador'),/Membro indisponível/);
 });
 await t.test('church president must be a pastor and congregation director must be a worker at the effective date',async()=>{
  await assert.rejects(()=>lead('church',null,null,members[2],'presidente'),/histórico primeiro/);
  president=await lead('church',null,null,members[0],'presidente');
  await assert.rejects(()=>lead('congregation',branch,null,members[1],'dirigente'),/histórico primeiro/);
  await change(members[1],'auxiliar','2020-01-01');director=await lead('congregation',branch,null,members[1],'dirigente');
  assert.equal((await rpc('select * from public.congregation_leaders() where congregation_id=$1',[branch])).rows[0].leader,'PESSOA 1');
  await assert.rejects(()=>change(members[0],'membro','2024-01-01'),/conflita/);
 });
 await t.test('department events reuse recurrence and cannot cross local congregation boundaries',async()=>{
  const id=await f.event({department_id:local,weeks:2});assert.equal((await rpc('select department_id from public.church_events where id=$1',[id])).rows[0].department_id,local);
  assert.equal((await rpc('select count(*)::int n from public.church_events where department_id=$1',[local])).rows[0].n,2);
  await rpc('select public.set_event_publication($1,true,false)',[id]);
  const published=(await rpc('select * from public.public_agenda_entries where id=$1',[id])).rows[0];assert.equal(published.department_name,'LOUVOR LOCAL');assert.equal('department_id' in published,false);
  await assert.rejects(()=>f.event({department_id:foreign}),/congregação do departamento/);
 });
 await t.test('congregation secretary manages local organization but cannot read other congregations or finance',async()=>{
  await identity(secretary);await dep('Jovens local',branch,await (async()=>{await identity();const r=await dep('Jovens');await identity(secretary);return r;})());
  await assert.rejects(()=>dep('Geral proibido'),/perfil/);await assert.rejects(()=>dep('Outra proibida',other,root),/perfil/);
  const data=(await rpc('select public.organization_directory() data')).rows[0].data;assert(!data.people.some(m=>m.id===members[3]));
  assert(!(await rpc('select * from public.departments')).rows.some(d=>d.id===foreign));
  assert.equal((await rpc('select * from public.entries')).rows.length,0);await identity();
 });
 await t.test('user scope must match its member and mandate',async()=>{
  await db.exec('reset role');for(const id of [dirUser,deptUser])await db.query('insert into auth.users(id,email) values($1,$2)',[id,id+'@example.test']);
  await assert.rejects(()=>db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Dirigente','dir@example.test','admin',null,$2,$3)",[dirUser,members[1],director]),/perfil e a abrangência/);
  await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Dirigente','dir@example.test','dirigente',$2,$3,$4)",[dirUser,branch,members[1],director]);
  await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Tesoureiro departamento','dept@example.test','departamento',$2,$3,$4)",[deptUser,branch,members[2],departmentTreasurer]);await identity();
 });
 let deptEntry;
 await t.test('department treasury sees only its own ledger and cannot operate general finance',async()=>{
  await rpc("select public.create_entry('oferta',$1,null,null,5000,'2026-01-01','Geral','pix')",[branch]);
  await identity(deptUser);assert.equal((await rpc('select * from public.members')).rows.length,0);
  const options=(await rpc("select public.list_page('member_options') p")).rows[0].p;assert(options.rows.every(r=>!('cpf' in r)&&!('phone' in r)&&!('email' in r)));assert(!options.rows.some(r=>r.id===members[3]));assert.equal((await rpc("select public.list_page('members') p")).rows[0].p.total,0);
  const metadata=(await rpc('select * from public.departments')).rows;assert(metadata.some(d=>d.id===local));assert(!metadata.some(d=>d.id===foreign));
  deptEntry=(await rpc("select public.create_department_entry($1,'oferta',$2,null,2000,'2026-01-01','Oferta departamento','pix') id",[local,branch])).rows[0].id;
  const entries=(await rpc('select * from public.entries')).rows;assert.equal(entries.length,1);assert.equal(entries[0].department_id,local);
  await assert.rejects(()=>rpc("select public.create_entry('oferta',$1,null,null,1,'2026-01-01','','pix')",[branch]),/perfil/);
  await assert.rejects(()=>rpc("select public.financial_report('2026-01-01','2026-01-31')"),/autorizado/);
  await assert.rejects(()=>rpc("select public.create_department_entry($1,'oferta',$2,null,1,'2026-01-01','','pix')",[foreign,other]),/perfil/);
  const directory=(await rpc('select public.organization_directory() d')).rows[0].d;assert(directory.people.length>0);assert(!('cpf' in directory.people[0]));assert.equal(directory.departments.length,1);
 });
 await t.test('director reads local finance and agenda but cannot launch finance',async()=>{
  await identity(dirUser);assert.equal((await rpc("select public.financial_report('2026-01-01','2026-01-31') r")).rows[0].r.total.gross,7000);
  await assert.rejects(()=>rpc("select public.create_entry('oferta',$1,null,null,1,'2026-01-01','','pix')",[branch]),/perfil/);
  await assert.rejects(()=>f.event({congregation_id:other}),/perfil/);assert.equal((await rpc('select id from public.members where congregation_id=$1',[other])).rows.length,0);
 });
 await t.test('ending or voiding a mandate immediately revokes its linked account',async()=>{
  await identity();const extraRoot=await dep('Ensino');const extraLocal=await dep('Ensino local',branch,extraRoot);secondTreasurer=await lead('department',null,extraLocal,members[2],'tesoureiro');
  await db.exec('reset role');await db.query('update public.profiles set leadership_term_id=$1 where id=$2',[secondTreasurer,deptUser]);
  await identity(deptUser);assert.equal((await rpc('select public.organization_directory() d')).rows[0].d.departments.length,2);
  await identity();await rpc('select public.void_org_record($1,$2,$3)',['leadership',departmentTreasurer,'Nomeação encerrada']);
  await identity(deptUser);assert.equal((await rpc('select public.current_role() role')).rows[0].role,'departamento');assert.equal((await rpc('select * from public.entries')).rows.length,0);
  await identity();await rpc('select public.void_org_record($1,$2,$3)',['leadership',secondTreasurer,'Última responsabilidade encerrada']);
  await identity(deptUser);assert.equal((await rpc('select public.current_role() role')).rows[0].role,null);assert.equal((await rpc('select * from public.entries')).rows.length,0);
  await assert.rejects(()=>rpc('select public.organization_directory()'),/indisponível/);
 });
 await t.test('department secretary cannot self-grant treasury access through a nomination',async()=>{
  await identity();const secretaryTerm=await lead('department',null,foreign,members[3],'secretario');const account='00000000-0000-4000-8000-000000000073';
  await db.exec('reset role');await db.query('insert into auth.users(id,email) values($1,$2)',[account,'dept-secretary@example.test']);
  await db.query("insert into public.profiles(id,name,email,role,congregation_id,member_id,leadership_term_id) values($1,'Secretário','dept-secretary@example.test','departamento',$2,$3,$4)",[account,other,members[3],secretaryTerm]);
  await identity(account);await lead('department',null,foreign,members[3],'tesoureiro');
  await assert.rejects(()=>rpc("select public.create_department_entry($1,'oferta',$2,null,1,'2026-01-01','','pix')",[foreign,other]),/perfil/);
  await assert.rejects(()=>rpc('insert into public.profile_responsibilities(profile_id,term_id) select $1,id from public.leadership_terms where member_id=$2',[account,members[3]]));
 });
 await t.test('anonymous cannot read private ministry or organizational tables',async()=>{
  await identity(null,'anon');for(const table of ['member_ministry_history','departments','department_memberships','leadership_terms'])await assert.rejects(()=>rpc('select * from public.'+table));
 });
 }finally{await db.close();}
});
