-- Additive: the 2.0.2 application keeps its original tables and RPCs.
create table public.church_events (
  id uuid primary key default gen_random_uuid(), congregation_id uuid not null references public.congregations(id),
  series_id uuid, title text not null check(length(trim(title)) between 1 and 200),
  public_description text not null default '' check(length(public_description)<=3000),
  internal_notes text not null default '' check(length(internal_notes)<=3000),
  location text not null default '' check(length(location)<=300),
  starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
  porters_needed integer not null default 2 check(porters_needed between 0 and 20),
  status text not null default 'scheduled' check(status in ('scheduled','cancelled')),
  is_published boolean not null default false, show_leader boolean not null default false,
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create index church_events_period on public.church_events(congregation_id,starts_at);
create table public.event_assignments (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.church_events(id),
  role text not null check(role in ('dirigente','substituto','portaria')),
  planned_member_id uuid not null references public.members(id), actual_member_id uuid references public.members(id),
  status text not null default 'pending' check(status in ('pending','confirmed','completed','absent')),
  completed_at timestamptz, created_at timestamptz not null default now(),
  unique(event_id,role,planned_member_id)
);
create unique index event_one_leader on public.event_assignments(event_id,role) where role in ('dirigente','substituto');
create index assignments_member on public.event_assignments(planned_member_id,actual_member_id);
create table public.event_assignment_history (
  id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.event_assignments(id),
  actor_id uuid not null references public.profiles(id), previous_member_id uuid, member_id uuid,
  previous_status text, status text not null, reason text not null default '' check(length(reason)<=500),
  changed_at timestamptz not null default now()
);
-- Explicitly public projection. Never includes member IDs, notes, contacts or finances.
create table public.public_agenda_entries (
  id uuid primary key references public.church_events(id), congregation_id uuid not null,
  congregation_name text not null, title text not null, description text not null,
  location text not null, starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null, leader_name text, updated_at timestamptz not null default now()
);
create index public_agenda_period on public.public_agenda_entries(starts_at);
alter table public.church_events enable row level security;
alter table public.event_assignments enable row level security;
alter table public.event_assignment_history enable row level security;
alter table public.public_agenda_entries enable row level security;
create policy events_admin_read on public.church_events for select to authenticated using(public.is_admin() and public.can_access(congregation_id));
create policy assignments_admin_read on public.event_assignments for select to authenticated using(exists(select 1 from public.church_events e where e.id=event_id));
create policy assignment_history_admin_read on public.event_assignment_history for select to authenticated using(exists(select 1 from public.event_assignments a where a.id=assignment_id));
create policy published_agenda_read on public.public_agenda_entries for select to anon,authenticated using(true);
revoke all on public.church_events,public.event_assignments,public.event_assignment_history,public.public_agenda_entries from public,anon,authenticated;
grant select on public.church_events,public.event_assignments,public.event_assignment_history to authenticated;
grant select on public.public_agenda_entries to anon,authenticated;

create function private.agenda_authorize(c uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(public.is_admin() and public.can_access(c),false) then raise exception 'Seu perfil não permite gerenciar a agenda.'; end if;
end $$;
create function private.validate_event_member(e public.church_events,p_member uuid,p_ignore uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.members m where m.id=p_member and m.active and m.congregation_id=e.congregation_id for update;
  if not found then raise exception 'Selecione um membro ativo desta congregação.'; end if;
  if exists(select 1 from public.event_assignments a join public.church_events other on other.id=a.event_id
    where coalesce(a.actual_member_id,a.planned_member_id)=p_member and a.id is distinct from p_ignore
      and not (other.id=e.id and (a.role='substituto' or coalesce((select role from public.event_assignments where id=p_ignore),'')='substituto'))
      and a.status<>'absent' and other.status='scheduled' and other.starts_at<e.ends_at and other.ends_at>e.starts_at)
  then raise exception 'O membro já está escalado em um horário conflitante.'; end if;
end $$;

create function private.save_church_event(p_id uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.church_events; previous public.church_events; a public.event_assignments; first_id uuid;
  c uuid; d date; start_time time; end_time time; weeks integer; series uuid; i integer;
begin
  c:=(p_data->>'congregation_id')::uuid; perform private.agenda_authorize(c);
  d:=(p_data->>'date')::date; start_time:=(p_data->>'start_time')::time; end_time:=(p_data->>'end_time')::time;
  weeks:=coalesce((p_data->>'weeks')::integer,1);
  if d is null or start_time is null or end_time is null or end_time<=start_time or weeks not between 1 and 12 then raise exception 'Informe data, início/fim válidos e de 1 a 12 semanas.'; end if;
  if p_id is not null then
    select * into previous from public.church_events where id=p_id for update;
    if not found then raise exception 'Compromisso não encontrado.'; end if;
    perform private.agenda_authorize(previous.congregation_id);
    if c<>previous.congregation_id then raise exception 'A congregação de um compromisso existente não pode ser alterada.'; end if;
    weeks:=1; series:=previous.series_id;
  elsif weeks>1 then series:=gen_random_uuid(); end if;
  for i in 0..weeks-1 loop
    e.id:=coalesce(p_id,gen_random_uuid()); e.congregation_id:=c;
    e.starts_at:=((d+i*7)+start_time) at time zone 'America/Sao_Paulo';
    e.ends_at:=((d+i*7)+end_time) at time zone 'America/Sao_Paulo';
    if p_id is null then
      insert into public.church_events(id,congregation_id,series_id,title,public_description,internal_notes,location,starts_at,ends_at,porters_needed,show_leader,created_by)
      values(e.id,c,series,trim(p_data->>'title'),coalesce(p_data->>'public_description',''),coalesce(p_data->>'internal_notes',''),coalesce(p_data->>'location',''),e.starts_at,e.ends_at,coalesce((p_data->>'porters_needed')::integer,2),coalesce((p_data->>'show_leader')::boolean,false),auth.uid());
    else
      for a in select * from public.event_assignments where event_id=p_id and status<>'absent' order by coalesce(actual_member_id,planned_member_id) loop
        perform private.validate_event_member(e,coalesce(a.actual_member_id,a.planned_member_id),a.id);
      end loop;
      if coalesce((p_data->>'porters_needed')::integer,2)<(select count(*) from public.event_assignments where event_id=p_id and role='portaria' and status<>'absent') then raise exception 'Há mais porteiros escalados do que as vagas informadas.'; end if;
      update public.church_events set title=trim(p_data->>'title'),public_description=coalesce(p_data->>'public_description',''),internal_notes=coalesce(p_data->>'internal_notes',''),location=coalesce(p_data->>'location',''),starts_at=e.starts_at,ends_at=e.ends_at,porters_needed=coalesce((p_data->>'porters_needed')::integer,2),show_leader=coalesce((p_data->>'show_leader')::boolean,false) where id=p_id;
    end if;
    first_id:=coalesce(first_id,e.id);
  end loop;
  return first_id;
end $$;
create function private.set_event_publication(p_id uuid,p_published boolean,p_cancelled boolean) returns void language plpgsql security definer set search_path='' as $$
declare e public.church_events;
begin
  select * into e from public.church_events where id=p_id for update;
  if not found then raise exception 'Compromisso não encontrado.'; end if;
  perform private.agenda_authorize(e.congregation_id);
  update public.church_events set is_published=p_published,status=case when p_cancelled then 'cancelled' else 'scheduled' end where id=p_id;
end $$;
create function private.assign_event_member(p_event_id uuid,p_role text,p_member_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.church_events; result uuid;
begin
  select * into e from public.church_events where id=p_event_id for update;
  if not found then raise exception 'Compromisso não encontrado.'; end if;
  perform private.agenda_authorize(e.congregation_id);
  if e.status='cancelled' then raise exception 'Este compromisso está cancelado.'; end if;
  if p_role not in ('dirigente','substituto','portaria') or p_role is null then raise exception 'Função inválida.'; end if;
  if p_role in ('dirigente','substituto') and exists(select 1 from public.event_assignments where event_id=p_event_id and role=p_role) then raise exception 'Esta função já tem uma pessoa prevista. Registre a substituição na participação existente.'; end if;
  if p_role='portaria' and (select count(*) from public.event_assignments where event_id=p_event_id and role='portaria' and status<>'absent')>=e.porters_needed then raise exception 'Todas as vagas de portaria já foram preenchidas.'; end if;
  perform private.validate_event_member(e,p_member_id);
  insert into public.event_assignments(event_id,role,planned_member_id) values(p_event_id,p_role,p_member_id) returning id into result;
  insert into public.event_assignment_history(assignment_id,actor_id,member_id,status,reason) values(result,auth.uid(),p_member_id,'pending','Escala inicial');
  return result;
end $$;
create function private.update_event_assignment(p_id uuid,p_status text,p_actual_member_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare a public.event_assignments; e public.church_events; actual uuid;
begin
  select e0.* into e from public.church_events e0 join public.event_assignments a0 on a0.event_id=e0.id where a0.id=p_id for update of e0;
  if not found then raise exception 'Escala não encontrada.'; end if;
  perform private.agenda_authorize(e.congregation_id);
  select * into a from public.event_assignments where id=p_id for update;
  if e.status='cancelled' then raise exception 'Este compromisso está cancelado.'; end if;
  if p_status is null or p_status not in ('pending','confirmed','completed','absent') then raise exception 'Situação inválida.'; end if;
  if p_status='completed' and e.starts_at>now() then raise exception 'Registre a realização somente após o início do compromisso.'; end if;
  actual:=case when p_status='absent' then null else coalesce(p_actual_member_id,a.planned_member_id) end;
  if actual is not null then perform private.validate_event_member(e,actual,a.id); end if;
  if actual is distinct from coalesce(a.actual_member_id,a.planned_member_id) and length(trim(coalesce(p_reason,'')))<3 then raise exception 'Informe o motivo da substituição ou falta.'; end if;
  update public.event_assignments set actual_member_id=actual,status=p_status,completed_at=case when p_status='completed' then now() else null end where id=p_id;
  insert into public.event_assignment_history(assignment_id,actor_id,previous_member_id,member_id,previous_status,status,reason)
  values(p_id,auth.uid(),coalesce(a.actual_member_id,a.planned_member_id),actual,a.status,p_status,coalesce(p_reason,''));
end $$;

create function private.sync_public_agenda(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  delete from public.public_agenda_entries where id=p_id and not exists(select 1 from public.church_events where id=p_id and is_published);
  insert into public.public_agenda_entries(id,congregation_id,congregation_name,title,description,location,starts_at,ends_at,status,leader_name,updated_at)
  select e.id,e.congregation_id,c.name,e.title,e.public_description,e.location,e.starts_at,e.ends_at,e.status,
    case when e.show_leader then (select m.name from public.event_assignments a join public.members m on m.id=coalesce(a.actual_member_id,a.planned_member_id) where a.event_id=e.id and a.role='dirigente' and a.status<>'absent') else null end,now()
  from public.church_events e join public.congregations c on c.id=e.congregation_id where e.id=p_id and e.is_published
  on conflict(id) do update set congregation_id=excluded.congregation_id,congregation_name=excluded.congregation_name,title=excluded.title,description=excluded.description,location=excluded.location,starts_at=excluded.starts_at,ends_at=excluded.ends_at,status=excluded.status,leader_name=excluded.leader_name,updated_at=excluded.updated_at;
end $$;
create function private.agenda_projection_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='church_events' then perform private.sync_public_agenda(new.id);
  else perform private.sync_public_agenda(new.event_id); end if;
  return new;
end $$;
create trigger event_publication after insert or update on public.church_events for each row execute function private.agenda_projection_trigger();
create trigger assignment_publication after insert or update on public.event_assignments for each row execute function private.agenda_projection_trigger();
create trigger audit_event_changes after insert or update on public.church_events for each row execute function public.track_change();
create trigger audit_assignment_changes after insert or update on public.event_assignments for each row execute function public.track_change();

create function public.save_church_event(p_id uuid,p_data jsonb) returns uuid language sql security invoker set search_path='' as $$select private.save_church_event(p_id,p_data)$$;
create function public.set_event_publication(p_id uuid,p_published boolean,p_cancelled boolean) returns void language sql security invoker set search_path='' as $$select private.set_event_publication(p_id,p_published,p_cancelled)$$;
create function public.assign_event_member(p_event_id uuid,p_role text,p_member_id uuid) returns uuid language sql security invoker set search_path='' as $$select private.assign_event_member(p_event_id,p_role,p_member_id)$$;
create function public.update_event_assignment(p_id uuid,p_status text,p_actual_member_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.update_event_assignment(p_id,p_status,p_actual_member_id,p_reason)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.save_church_event(uuid,jsonb),public.set_event_publication(uuid,boolean,boolean),public.assign_event_member(uuid,text,uuid),public.update_event_assignment(uuid,text,uuid,text) from public,anon;
grant execute on function private.save_church_event(uuid,jsonb),private.set_event_publication(uuid,boolean,boolean),private.assign_event_member(uuid,text,uuid),private.update_event_assignment(uuid,text,uuid,text) to authenticated;
grant execute on function public.save_church_event(uuid,jsonb),public.set_event_publication(uuid,boolean,boolean),public.assign_event_member(uuid,text,uuid),public.update_event_assignment(uuid,text,uuid,text) to authenticated;
