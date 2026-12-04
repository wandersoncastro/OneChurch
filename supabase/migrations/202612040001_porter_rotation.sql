create table public.porter_team (
  id uuid primary key default gen_random_uuid(), congregation_id uuid not null references public.congregations(id),
  member_id uuid not null references public.members(id), active boolean not null default true,
  joined_at timestamptz not null default now(), unique(congregation_id,member_id)
);
create table public.member_unavailability (
  id uuid primary key default gen_random_uuid(), congregation_id uuid not null references public.congregations(id),
  member_id uuid not null references public.members(id), starts_at timestamptz not null,
  ends_at timestamptz not null check(ends_at>starts_at), reason text not null default '' check(length(reason)<=500),
  active boolean not null default true, created_at timestamptz not null default now()
);
create index unavailable_member_period on public.member_unavailability(member_id,starts_at,ends_at) where active;
alter table public.porter_team enable row level security;
alter table public.member_unavailability enable row level security;
create policy porter_team_admin_read on public.porter_team for select to authenticated using(public.is_admin() and public.can_access(congregation_id));
create policy unavailability_admin_read on public.member_unavailability for select to authenticated using(public.is_admin() and public.can_access(congregation_id));
revoke all on public.porter_team,public.member_unavailability from public,anon,authenticated;
grant select on public.porter_team,public.member_unavailability to authenticated;
create trigger audit_porter_team after insert or update on public.porter_team for each row execute function public.track_change();
create trigger audit_unavailability after insert or update on public.member_unavailability for each row execute function public.track_change();

create function private.set_porter_team(p_congregation_id uuid,p_member_id uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.agenda_authorize(p_congregation_id);
  if p_active is null then raise exception 'Informe a situação da equipe.'; end if;
  if p_active and not exists(select 1 from public.members where id=p_member_id and active and congregation_id=p_congregation_id) then raise exception 'Selecione um membro ativo da congregação.'; end if;
  insert into public.porter_team(congregation_id,member_id,active) values(p_congregation_id,p_member_id,p_active)
  on conflict(congregation_id,member_id) do update set active=excluded.active;
end $$;
create function private.save_unavailability(p_id uuid,p_member_id uuid,p_starts_at timestamptz,p_ends_at timestamptz,p_reason text,p_active boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid; result uuid; conflicts integer;
begin
  select congregation_id into c from public.members where id=p_member_id for update;
  if not found then raise exception 'Membro não encontrado.'; end if;
  perform private.agenda_authorize(c);
  if p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at or p_active is null then raise exception 'Informe um período válido.'; end if;
  if p_id is null then
    insert into public.member_unavailability(congregation_id,member_id,starts_at,ends_at,reason,active) values(c,p_member_id,p_starts_at,p_ends_at,coalesce(p_reason,''),p_active) returning id into result;
  else
    update public.member_unavailability set starts_at=p_starts_at,ends_at=p_ends_at,reason=coalesce(p_reason,''),active=p_active where id=p_id and member_id=p_member_id returning id into result;
    if result is null then raise exception 'Indisponibilidade não encontrada.'; end if;
  end if;
  select count(*) into conflicts from public.event_assignments a join public.church_events e on e.id=a.event_id where p_active and coalesce(a.actual_member_id,a.planned_member_id)=p_member_id and a.status<>'absent' and e.status='scheduled' and e.starts_at<p_ends_at and e.ends_at>p_starts_at;
  return jsonb_build_object('id',result,'conflicts',conflicts);
end $$;

create or replace function private.validate_event_member(e public.church_events,p_member uuid,p_ignore uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.members m where m.id=p_member and m.active and m.congregation_id=e.congregation_id for update;
  if not found then raise exception 'Selecione um membro ativo desta congregação.'; end if;
  if exists(select 1 from public.member_unavailability u where u.member_id=p_member and u.active and u.starts_at<e.ends_at and u.ends_at>e.starts_at) then raise exception 'O membro está indisponível neste período. Revise a indisponibilidade antes de escalar.'; end if;
  if exists(select 1 from public.event_assignments a join public.church_events other on other.id=a.event_id where coalesce(a.actual_member_id,a.planned_member_id)=p_member and a.id is distinct from p_ignore
    and not(other.id=e.id and (a.role='substituto' or coalesce((select role from public.event_assignments where id=p_ignore),'')='substituto'))
    and a.status<>'absent' and other.status='scheduled' and other.starts_at<e.ends_at and other.ends_at>e.starts_at)
  then raise exception 'O membro já está escalado em um horário conflitante.'; end if;
end $$;

create function private.suggest_event_porters(p_event_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.church_events; filled integer; candidates jsonb; excluded jsonb;
begin
  select * into e from public.church_events where id=p_event_id;
  if not found then raise exception 'Compromisso não encontrado.'; end if;
  perform private.agenda_authorize(e.congregation_id);
  if e.status='cancelled' then raise exception 'Este compromisso está cancelado.'; end if;
  select count(*) into filled from public.event_assignments where event_id=p_event_id and role='portaria' and status<>'absent';
  with ranked as (
    select m.id member_id,m.name,t.joined_at,
      (select max(served.starts_at) from public.event_assignments a join public.church_events served on served.id=a.event_id where a.role='portaria' and a.status='completed' and served.status='scheduled' and coalesce(a.actual_member_id,a.planned_member_id)=m.id) last_service_at,
      case when exists(select 1 from public.member_unavailability u where u.member_id=m.id and u.active and u.starts_at<e.ends_at and u.ends_at>e.starts_at) then 'Indisponível no período'
      when exists(select 1 from public.event_assignments a join public.church_events other on other.id=a.event_id where coalesce(a.actual_member_id,a.planned_member_id)=m.id and a.status<>'absent' and other.status='scheduled' and other.starts_at<e.ends_at and other.ends_at>e.starts_at) then 'Já escalado neste horário' else null end reason
    from public.porter_team t join public.members m on m.id=t.member_id where t.congregation_id=e.congregation_id and t.active and m.active and m.congregation_id=e.congregation_id
  ), eligible as (select * from ranked where reason is null order by last_service_at asc nulls first,joined_at,member_id limit greatest(0,e.porters_needed-filled))
  select coalesce((select jsonb_agg(to_jsonb(x) order by x.last_service_at asc nulls first,x.joined_at,x.member_id) from eligible x),'[]'::jsonb),coalesce((select jsonb_agg(to_jsonb(x) order by x.name,x.member_id) from ranked x where reason is not null),'[]'::jsonb) into candidates,excluded;
  return jsonb_build_object('event_id',p_event_id,'needed',e.porters_needed,'filled',filled,'vacancies',greatest(0,e.porters_needed-filled-jsonb_array_length(candidates)),'candidates',candidates,'excluded',excluded);
end $$;
create function private.fill_event_porters(p_event_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.church_events; suggestion jsonb; candidate jsonb; assignment uuid; added integer:=0; filled integer;
begin
  select * into e from public.church_events where id=p_event_id for update;
  if not found then raise exception 'Compromisso não encontrado.'; end if;
  perform private.agenda_authorize(e.congregation_id);
  if e.starts_at<=now() then raise exception 'O preenchimento automático é para compromissos futuros.'; end if;
  suggestion:=private.suggest_event_porters(p_event_id);
  for candidate in select value from jsonb_array_elements(suggestion->'candidates') loop
    begin
      assignment:=private.assign_event_member(p_event_id,'portaria',(candidate->>'member_id')::uuid);
      update public.event_assignment_history set reason='Rodízio automático' where assignment_id=assignment;
      added:=added+1;
    exception when raise_exception then
      if sqlerrm not like '%conflitante%' and sqlerrm not like '%indisponível%' and sqlerrm not like 'Selecione um membro ativo%' then raise; end if;
    end;
  end loop;
  select count(*) into filled from public.event_assignments where event_id=p_event_id and role='portaria' and status<>'absent';
  return jsonb_build_object('added',added,'vacancies',greatest(0,e.porters_needed-filled));
end $$;

create function public.set_porter_team(p_congregation_id uuid,p_member_id uuid,p_active boolean) returns void language sql security invoker set search_path='' as $$select private.set_porter_team(p_congregation_id,p_member_id,p_active)$$;
create function public.save_unavailability(p_id uuid,p_member_id uuid,p_starts_at timestamptz,p_ends_at timestamptz,p_reason text,p_active boolean) returns jsonb language sql security invoker set search_path='' as $$select private.save_unavailability(p_id,p_member_id,p_starts_at,p_ends_at,p_reason,p_active)$$;
create function public.suggest_event_porters(p_event_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.suggest_event_porters(p_event_id)$$;
create function public.fill_event_porters(p_event_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.fill_event_porters(p_event_id)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.set_porter_team(uuid,uuid,boolean),public.save_unavailability(uuid,uuid,timestamptz,timestamptz,text,boolean),public.suggest_event_porters(uuid),public.fill_event_porters(uuid) from public,anon;
grant execute on function private.set_porter_team(uuid,uuid,boolean),private.save_unavailability(uuid,uuid,timestamptz,timestamptz,text,boolean),private.suggest_event_porters(uuid),private.fill_event_porters(uuid) to authenticated;
grant execute on function public.set_porter_team(uuid,uuid,boolean),public.save_unavailability(uuid,uuid,timestamptz,timestamptz,text,boolean),public.suggest_event_porters(uuid),public.fill_event_porters(uuid) to authenticated;
