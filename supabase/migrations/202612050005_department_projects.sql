-- Projects share the existing ledger: one payment produces exactly one cash entry.
create table public.department_projects(
 id uuid primary key default gen_random_uuid(), department_id uuid not null references public.departments(id),
 name text not null check(length(trim(name)) between 1 and 200),
 type text not null check(type in ('lanches','bazar','sorteio','carne','outro')),
 description text not null default '' check(length(description)<=2000),
 event_id uuid references public.church_events(id), goal_cents bigint check(goal_cents between 1 and 999999999999),
 starts_on date not null, ends_on date, status text not null default 'ativo' check(status in ('planejado','ativo','concluido','cancelado')),
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
 check(ends_on is null or ends_on>=starts_on)
);
alter table public.entries add column project_id uuid references public.department_projects(id);
alter table public.entries add column project_request_id uuid unique;
create index project_entries on public.entries(project_id,date);
alter table public.department_projects enable row level security;
create policy projects_read on public.department_projects for select to authenticated using(public.department_access(department_id) or public.department_access(department_id,false,true));
revoke all on public.department_projects from public,anon,authenticated;
grant select on public.department_projects to authenticated;
create trigger project_audit after insert or update on public.department_projects for each row execute function public.track_change();

create function private.save_department_project(p_id uuid,p_department uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare d public.departments; old public.department_projects; result uuid; ev uuid;
begin
 if not (private.department_access(p_department,true,false) or private.department_access(p_department,true,true)) then raise exception 'Seu perfil não permite gerenciar projetos deste departamento.';end if;
 select * into d from public.departments where id=p_department;
 if not d.active then raise exception 'Departamento inativo.';end if;
 if p_id is not null then select * into old from public.department_projects where id=p_id for update;
  if not found or old.department_id<>p_department then raise exception 'Projeto indisponível.';end if;
 end if;
 ev:=nullif(p_data->>'event_id','')::uuid;
 if ev is not null and not exists(select 1 from public.church_events e where e.id=ev and e.department_id=p_department) then raise exception 'Escolha um evento deste departamento.';end if;
 if p_id is null then
  insert into public.department_projects(department_id,name,type,description,event_id,goal_cents,starts_on,ends_on,status,created_by)
  values(p_department,trim(p_data->>'name'),p_data->>'type',coalesce(p_data->>'description',''),ev,nullif(p_data->>'goal_cents','')::bigint,(p_data->>'starts_on')::date,nullif(p_data->>'ends_on','')::date,coalesce(p_data->>'status','ativo'),auth.uid()) returning id into result;
 else
  update public.department_projects set name=trim(p_data->>'name'),type=p_data->>'type',description=coalesce(p_data->>'description',''),event_id=ev,goal_cents=nullif(p_data->>'goal_cents','')::bigint,starts_on=(p_data->>'starts_on')::date,ends_on=nullif(p_data->>'ends_on','')::date,status=p_data->>'status' where id=p_id returning id into result;
 end if;return result;
end$$;

create function private.create_project_entry(p_project uuid,p_kind text,p_congregation uuid,p_expense_type uuid,p_amount bigint,p_date date,p_description text,p_method text,p_request uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.department_projects; result uuid; existing public.entries;
begin
 select * into p from public.department_projects where id=p_project for update;
 if not found or not private.department_access(p.department_id,true,true) then raise exception 'Projeto indisponível para lançamento.';end if;
 if p_request is null then raise exception 'Identificador do recebimento obrigatório.';end if;
 select * into existing from public.entries where project_request_id=p_request;
 if found then
  if existing.project_id is distinct from p.id or existing.kind is distinct from p_kind or existing.amount_cents is distinct from p_amount or existing.date is distinct from p_date or existing.method is distinct from p_method or existing.congregation_id is distinct from p_congregation or existing.expense_type_id is distinct from (case when p_kind='despesa' then p_expense_type else null end) then raise exception 'Identificador utilizado em outra movimentação.';end if;
  return existing.id;
 end if;
 if p.status<>'ativo' then raise exception 'Ative o projeto antes de registrar movimentações.';end if;
 result:=private.create_department_entry(p.department_id,p_kind,p_congregation,p_expense_type,p_amount,p_date,coalesce(nullif(trim(p_description),''),p.name),p_method);
 update public.entries set project_id=p.id,project_request_id=p_request where id=result;return result;
end$$;

-- Financial summaries stay server-side and use only entries the caller can read.
create function public.department_project_totals(p_department uuid) returns table(project_id uuid,income bigint,expenses bigint,net bigint) language sql stable security invoker set search_path='' as $$
 select p.id,coalesce(sum(e.amount_cents) filter(where e.kind<>'despesa'),0)::bigint,coalesce(sum(e.amount_cents) filter(where e.kind='despesa'),0)::bigint,
 coalesce(sum(case when e.kind='despesa' then -e.amount_cents else e.amount_cents end),0)::bigint
 from public.department_projects p left join public.entries e on e.project_id=p.id and e.voided_at is null
 where p.department_id=p_department and public.department_access(p.department_id,false,true) group by p.id
$$;
create function public.save_department_project(p_id uuid,p_department uuid,p_data jsonb) returns uuid language sql security invoker set search_path='' as $$select private.save_department_project(p_id,p_department,p_data)$$;
create function public.create_project_entry(p_project uuid,p_kind text,p_congregation uuid,p_expense_type uuid,p_amount bigint,p_date date,p_description text,p_method text,p_request uuid default null) returns uuid language sql security invoker set search_path='' as $$select private.create_project_entry(p_project,p_kind,p_congregation,p_expense_type,p_amount,p_date,p_description,p_method,p_request)$$;
revoke execute on function private.save_department_project(uuid,uuid,jsonb),private.create_project_entry(uuid,text,uuid,uuid,bigint,date,text,text,uuid),public.save_department_project(uuid,uuid,jsonb),public.create_project_entry(uuid,text,uuid,uuid,bigint,date,text,text,uuid),public.department_project_totals(uuid) from public,anon;
grant execute on function private.save_department_project(uuid,uuid,jsonb),private.create_project_entry(uuid,text,uuid,uuid,bigint,date,text,text,uuid),public.save_department_project(uuid,uuid,jsonb),public.create_project_entry(uuid,text,uuid,uuid,bigint,date,text,text,uuid),public.department_project_totals(uuid) to authenticated;

create function private.department_project_events(p_department uuid) returns table(id uuid,title text,date date) language sql stable security definer set search_path='' as $$
 select e.id,e.title,(e.starts_at at time zone 'America/Sao_Paulo')::date from public.church_events e where e.department_id=p_department and (private.department_access(p_department) or private.department_access(p_department,false,true)) order by (e.starts_at at time zone 'America/Sao_Paulo')::date desc,e.id
$$;
create function public.department_project_events(p_department uuid) returns table(id uuid,title text,date date) language sql stable security invoker set search_path='' as $$select * from private.department_project_events(p_department)$$;
revoke execute on function private.department_project_events(uuid),public.department_project_events(uuid) from public,anon;
grant execute on function private.department_project_events(uuid),public.department_project_events(uuid) to authenticated;

-- Finance profiles can enter department cash without gaining organization writes.
do $$declare source text;begin
 source:=pg_get_functiondef('private.organization_directory()'::regprocedure);
 source:=replace(source,'''admin'',''secretaria'',''dirigente'',''departamento''','''admin'',''secretaria'',''dirigente'',''departamento'',''tesoureiro'',''consulta''');
 source:=replace(source,'or private.department_access(d.id)),','or private.department_access(d.id) or private.department_access(d.id,false,true)),');
 execute source;
end$$;
