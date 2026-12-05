create table public.departments (
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 200),
 congregation_id uuid references public.congregations(id),parent_id uuid references public.departments(id),
 description text not null default '' check(length(description)<=2000),active boolean not null default true,
 created_at timestamptz not null default now(),check((congregation_id is null and parent_id is null) or (congregation_id is not null and parent_id is not null))
);
create unique index department_unique_root_name on public.departments(lower(name)) where parent_id is null;
create unique index department_unique_local on public.departments(parent_id,congregation_id) where parent_id is not null;
create table public.department_memberships (
 id uuid primary key default gen_random_uuid(),department_id uuid not null references public.departments(id),member_id uuid not null references public.members(id),
 starts_on date not null,ends_on date check(ends_on>=starts_on),created_by uuid not null references public.profiles(id),
 voided_at timestamptz,void_reason text not null default '',created_at timestamptz not null default now()
);
create table public.leadership_terms (
 id uuid primary key default gen_random_uuid(),scope text not null check(scope in ('church','congregation','department')),
 congregation_id uuid references public.congregations(id),department_id uuid references public.departments(id),
 member_id uuid not null references public.members(id),role text not null check(role in ('presidente','vice_1','vice_2','vice_3','coordenador','secretario','tesoureiro','dirigente')),
 starts_on date not null,ends_on date check(ends_on>=starts_on),created_by uuid not null references public.profiles(id),
 voided_at timestamptz,void_reason text not null default '',created_at timestamptz not null default now(),
 check((scope='church' and congregation_id is null and department_id is null and role<>'dirigente') or (scope='congregation' and congregation_id is not null and department_id is null) or (scope='department' and department_id is not null and congregation_id is null and role<>'dirigente'))
);
create index membership_department on public.department_memberships(department_id,member_id,starts_on);
create index leadership_member on public.leadership_terms(member_id,starts_on);
create function private.org_can_manage(c uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.current_role() in ('admin','secretaria','dirigente') and public.can_access(c),false)
$$;
create function private.org_authorize(c uuid) returns void language plpgsql security definer set search_path='' as $$
begin if not private.org_can_manage(c) then raise exception 'Seu perfil não permite administrar esta estrutura.';end if;end$$;
create function public.org_can_manage(c uuid) returns boolean language sql stable security invoker set search_path='' as $$select private.org_can_manage(c)$$;
alter table public.departments enable row level security;
alter table public.department_memberships enable row level security;
alter table public.leadership_terms enable row level security;
create policy departments_staff_read on public.departments for select to authenticated using(public.current_role() in ('admin','secretaria','dirigente') and (congregation_id is null or public.can_access(congregation_id)));
create policy memberships_scoped_read on public.department_memberships for select to authenticated using(exists(select 1 from public.departments d where d.id=department_id and public.org_can_manage(d.congregation_id)) and exists(select 1 from public.members m where m.id=member_id));
create policy leadership_scoped_read on public.leadership_terms for select to authenticated using(
 (scope='church' and public.org_can_manage(null)) or (scope='congregation' and public.org_can_manage(congregation_id)) or (scope='department' and exists(select 1 from public.departments d where d.id=department_id and public.org_can_manage(d.congregation_id)))
);
revoke all on public.departments,public.department_memberships,public.leadership_terms from public,anon,authenticated;
grant select on public.departments,public.department_memberships,public.leadership_terms to authenticated;
create trigger department_audit after insert or update on public.departments for each row execute function public.track_change();
create trigger membership_audit after insert or update on public.department_memberships for each row execute function public.track_change();
create trigger leadership_audit after insert or update on public.leadership_terms for each row execute function public.track_change();

create function private.save_department(p_id uuid,p_name text,p_congregation uuid,p_parent uuid,p_description text,p_active boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;previous public.departments;
begin
 perform private.org_authorize(p_congregation);
 if p_congregation is not null and not exists(select 1 from public.departments where id=p_parent and parent_id is null and congregation_id is null and active) then raise exception 'Vincule o departamento local a um departamento geral ativo da sede.'; end if;
 if p_id is not null then
  select * into previous from public.departments where id=p_id for update;
  if not found then raise exception 'Departamento não encontrado.';end if;
  perform private.org_authorize(previous.congregation_id);
  if previous.congregation_id is distinct from p_congregation or previous.parent_id is distinct from p_parent then raise exception 'O vínculo com a sede e a congregação são permanentes; cadastre outra unidade para uma nova estrutura.';end if;
  update public.departments set name=trim(p_name),description=coalesce(p_description,''),active=p_active where id=p_id returning id into result;
 else
  insert into public.departments(name,congregation_id,parent_id,description,active) values(trim(p_name),p_congregation,p_parent,coalesce(p_description,''),p_active) returning id into result;
 end if;return result;
end$$;
create function private.save_department_membership(p_id uuid,p_department uuid,p_member uuid,p_start date,p_end date) returns uuid language plpgsql security definer set search_path='' as $$
declare d public.departments;m public.members;previous public.department_memberships;result uuid;
begin
 select * into d from public.departments where id=p_department for update;
 if not found then raise exception 'Departamento não encontrado.';end if;
 perform private.org_authorize(d.congregation_id);
 select * into m from public.members where id=p_member for update;
 if not found or not public.can_access(m.congregation_id) or (d.congregation_id is not null and m.congregation_id<>d.congregation_id) then raise exception 'Selecione um membro desta congregação.';end if;
 if p_start is null or p_start>(now() at time zone 'America/Sao_Paulo')::date or (p_end is not null and p_end<p_start) then raise exception 'Período de participação inválido.';end if;
 if p_id is null and (not d.active or not m.active) then raise exception 'Departamento e membro precisam estar ativos.';end if;
 if exists(select 1 from public.department_memberships where department_id=p_department and member_id=p_member and id is distinct from p_id and voided_at is null and daterange(starts_on,ends_on,'[]')&&daterange(p_start,p_end,'[]')) then raise exception 'Já há participação desse membro nesse período.';end if;
 if p_id is null then
  insert into public.department_memberships(department_id,member_id,starts_on,ends_on,created_by) values(p_department,p_member,p_start,p_end,auth.uid()) returning id into result;
 else
  select * into previous from public.department_memberships where id=p_id;
  if not found or previous.department_id<>p_department or previous.member_id<>p_member or previous.starts_on<>p_start or previous.voided_at is not null then raise exception 'A participação original deve ser preservada.';end if;
  if exists(select 1 from public.leadership_terms t where t.department_id=p_department and t.member_id=p_member and t.voided_at is null and t.starts_on>=p_start and (p_end is not null and (t.ends_on is null or t.ends_on>p_end))) then raise exception 'Encerre a liderança antes de encerrar a participação no departamento.';end if;
  update public.department_memberships set ends_on=p_end where id=p_id returning id into result;
 end if;return result;
end$$;

create or replace function private.validate_member_leadership(p_member uuid) returns void language plpgsql security definer set search_path='' as $$
declare t public.leadership_terms;required_pastor boolean;r text;
begin
 for t in select * from public.leadership_terms where member_id=p_member and voided_at is null and ((scope='church' and role='presidente') or role='dirigente') loop
  required_pastor:=t.scope='church' and t.role='presidente';r:=private.ministry_at(p_member,t.starts_on);
  if r is null or (required_pastor and r<>'pastor') or (not required_pastor and r='membro') then raise exception 'A função ministerial não atende à liderança nessa data: pastor para a presidência da igreja e obreiro para dirigente. Registre o histórico primeiro.';end if;
  if exists(select 1 from public.member_ministry_history h where h.member_id=p_member and h.voided_at is null and h.effective_date>=t.starts_on and (t.ends_on is null or h.effective_date<=t.ends_on) and ((required_pastor and h.ministry<>'pastor') or (not required_pastor and h.ministry='membro'))) then raise exception 'A mudança ministerial conflita com uma liderança vigente. Encerre ou corrija a liderança primeiro.';end if;
 end loop;
end$$;
create function private.save_leadership(p_id uuid,p_scope text,p_congregation uuid,p_department uuid,p_member uuid,p_role text,p_start date,p_end date) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;d public.departments;m public.members;previous public.leadership_terms;result uuid;
begin
 if p_scope='department' then
  select * into d from public.departments where id=p_department for update;
  if not found or (not d.active and p_id is null) then raise exception 'Departamento indisponível.';end if;c:=d.congregation_id;
 else c:=p_congregation;end if;
 perform private.org_authorize(c);
 perform pg_advisory_xact_lock(hashtextextended(coalesce(p_scope,'')||coalesce(p_department::text,p_congregation::text,'church'),0));
 select * into m from public.members where id=p_member for update;
 if not found or not public.can_access(m.congregation_id) or (p_id is null and not m.active) or (p_scope='department' and c is not null and m.congregation_id<>c) then raise exception 'Membro indisponível para esta liderança.';end if;
 if p_start is null or p_start>(now() at time zone 'America/Sao_Paulo')::date or (p_end is not null and p_end<p_start) then raise exception 'Período de liderança inválido.';end if;
 if p_id is not null then
  select * into previous from public.leadership_terms where id=p_id;
  if not found or previous.voided_at is not null or row(previous.scope,previous.congregation_id,previous.department_id,previous.member_id,previous.role,previous.starts_on) is distinct from row(p_scope,p_congregation,p_department,p_member,p_role,p_start) then raise exception 'Preserve a liderança original; encerre e cadastre outra nomeação.';end if;
 end if;
 if exists(select 1 from public.leadership_terms t where t.id is distinct from p_id and t.scope=p_scope and t.congregation_id is not distinct from p_congregation and t.department_id is not distinct from p_department and t.role=p_role and t.voided_at is null and (t.member_id=p_member or p_role in ('presidente','vice_1','vice_2','vice_3','dirigente')) and daterange(t.starts_on,t.ends_on,'[]')&&daterange(p_start,p_end,'[]')) then raise exception 'Essa liderança já está ocupada nesse período.';end if;
 if p_scope='department' and p_id is null and not exists(select 1 from public.department_memberships where department_id=p_department and member_id=p_member and voided_at is null and starts_on<=p_start and (ends_on is null or (p_end is not null and ends_on>=p_end))) then
  perform private.save_department_membership(null,p_department,p_member,p_start,null);
 end if;
 if p_scope='department' and p_id is not null and not exists(select 1 from public.department_memberships where department_id=p_department and member_id=p_member and voided_at is null and starts_on<=p_start and (ends_on is null or (p_end is not null and ends_on>=p_end))) then raise exception 'A participação no departamento não cobre o período da liderança.';end if;
 if p_id is null then
  insert into public.leadership_terms(scope,congregation_id,department_id,member_id,role,starts_on,ends_on,created_by) values(p_scope,p_congregation,p_department,p_member,p_role,p_start,p_end,auth.uid()) returning id into result;
 else update public.leadership_terms set ends_on=p_end where id=p_id returning id into result;end if;
 perform private.validate_member_leadership(p_member);return result;
end$$;
create function private.void_org_record(p_kind text,p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare c uuid;d uuid;t public.leadership_terms;
begin
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Informe o motivo da anulação (3 a 500 caracteres).';end if;
 if p_kind='leadership' then
  select * into t from public.leadership_terms where id=p_id for update;
  if not found then raise exception 'Liderança não encontrada.';end if;
  c:=case when t.scope='department' then (select congregation_id from public.departments where id=t.department_id) else t.congregation_id end;
  perform private.org_authorize(c);update public.leadership_terms set voided_at=coalesce(voided_at,now()),void_reason=p_reason where id=p_id;
 elsif p_kind='membership' then
  select department_id into d from public.department_memberships where id=p_id for update;
  if not found then raise exception 'Participação não encontrada.';end if;
  select congregation_id into c from public.departments where id=d;perform private.org_authorize(c);
  if exists(select 1 from public.leadership_terms where department_id=d and member_id=(select member_id from public.department_memberships where id=p_id) and voided_at is null) then raise exception 'Encerre ou anule a liderança antes de anular a participação.';end if;
  update public.department_memberships set voided_at=coalesce(voided_at,now()),void_reason=p_reason where id=p_id;
 else raise exception 'Registro inválido.';end if;
end$$;

-- Events remain in the existing agenda, including recurrence, publication and rotation.
alter table public.church_events add column department_id uuid references public.departments(id);
alter table public.public_agenda_entries add column department_name text;
create or replace function private.sync_public_agenda(p_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
 delete from public.public_agenda_entries where id=p_id and not exists(select 1 from public.church_events where id=p_id and is_published);
 insert into public.public_agenda_entries(id,congregation_id,congregation_name,title,description,location,starts_at,ends_at,status,leader_name,department_name,updated_at)
 select e.id,e.congregation_id,c.name,e.title,e.public_description,e.location,e.starts_at,e.ends_at,e.status,
 case when e.show_leader then (select m.name from public.event_assignments a join public.members m on m.id=coalesce(a.actual_member_id,a.planned_member_id) where a.event_id=e.id and a.role='dirigente' and a.status<>'absent') else null end,d.name,now()
 from public.church_events e join public.congregations c on c.id=e.congregation_id left join public.departments d on d.id=e.department_id where e.id=p_id and e.is_published
 on conflict(id) do update set congregation_name=excluded.congregation_name,title=excluded.title,description=excluded.description,location=excluded.location,starts_at=excluded.starts_at,ends_at=excluded.ends_at,status=excluded.status,leader_name=excluded.leader_name,department_name=excluded.department_name,updated_at=excluded.updated_at;
end$$;
create function private.department_name_projection() returns trigger language plpgsql security definer set search_path='' as $$begin
 update public.public_agenda_entries p set department_name=new.name where exists(select 1 from public.church_events e where e.id=p.id and e.department_id=new.id);return new;
end$$;
create trigger department_public_name after update of name on public.departments for each row execute function private.department_name_projection();
alter function private.save_church_event(uuid,jsonb) rename to save_church_event_core;
revoke execute on function private.save_church_event_core(uuid,jsonb) from authenticated,anon,public;
create function private.save_church_event(p_id uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare dep uuid;d public.departments;first_id uuid;series uuid;previous uuid;
begin
 dep:=nullif(p_data->>'department_id','')::uuid;
 if p_id is not null then select department_id into previous from public.church_events where id=p_id;end if;
 if dep is not null then
  select * into d from public.departments where id=dep;
  if not found or (not d.active and dep is distinct from previous) then raise exception 'Departamento indisponível.';end if;
  if d.congregation_id is not null and d.congregation_id<>(p_data->>'congregation_id')::uuid then raise exception 'O evento deve pertencer à congregação do departamento.';end if;
 end if;
 first_id:=private.save_church_event_core(p_id,p_data);
 select series_id into series from public.church_events where id=first_id;
 update public.church_events set department_id=dep where id=first_id or (p_id is null and series is not null and series_id=series);
 return first_id;
end$$;

create function public.save_department(p_id uuid,p_name text,p_congregation uuid,p_parent uuid,p_description text,p_active boolean) returns uuid language sql security invoker set search_path='' as $$select private.save_department(p_id,p_name,p_congregation,p_parent,p_description,p_active)$$;
create function public.save_department_membership(p_id uuid,p_department uuid,p_member uuid,p_start date,p_end date) returns uuid language sql security invoker set search_path='' as $$select private.save_department_membership(p_id,p_department,p_member,p_start,p_end)$$;
create function public.save_leadership(p_id uuid,p_scope text,p_congregation uuid,p_department uuid,p_member uuid,p_role text,p_start date,p_end date) returns uuid language sql security invoker set search_path='' as $$select private.save_leadership(p_id,p_scope,p_congregation,p_department,p_member,p_role,p_start,p_end)$$;
create function public.void_org_record(p_kind text,p_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.void_org_record(p_kind,p_id,p_reason)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.org_can_manage(uuid),public.save_department(uuid,text,uuid,uuid,text,boolean),public.save_department_membership(uuid,uuid,uuid,date,date),public.save_leadership(uuid,text,uuid,uuid,uuid,text,date,date),public.void_org_record(text,uuid,text) from public,anon;
grant execute on function private.org_can_manage(uuid),private.save_department(uuid,text,uuid,uuid,text,boolean),private.save_department_membership(uuid,uuid,uuid,date,date),private.save_leadership(uuid,text,uuid,uuid,uuid,text,date,date),private.void_org_record(text,uuid,text),private.save_church_event(uuid,jsonb) to authenticated;
grant execute on function public.org_can_manage(uuid),public.save_department(uuid,text,uuid,uuid,text,boolean),public.save_department_membership(uuid,uuid,uuid,date,date),public.save_leadership(uuid,text,uuid,uuid,uuid,text,date,date),public.void_org_record(text,uuid,text) to authenticated;
