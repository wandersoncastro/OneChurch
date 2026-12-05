alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('admin','tesoureiro','secretaria','consulta','dirigente','departamento'));
alter table public.profiles add column member_id uuid references public.members(id),add column leadership_term_id uuid references public.leadership_terms(id);
create unique index profile_member_account on public.profiles(member_id) where member_id is not null;
-- Each additional department access must be approved by the administrator, not
-- inferred from a nomination that a department secretary can write themselves.
create table public.profile_responsibilities(
 id uuid primary key default gen_random_uuid(),profile_id uuid not null references public.profiles(id),
 term_id uuid not null references public.leadership_terms(id),created_at timestamptz not null default now(),unique(profile_id,term_id)
);
alter table public.profile_responsibilities enable row level security;
create policy responsibility_grants_read on public.profile_responsibilities for select to authenticated using(profile_id=auth.uid() or public.is_admin());
revoke all on public.profile_responsibilities from public,anon,authenticated;
grant select on public.profile_responsibilities to authenticated;
create function private.record_responsibility_grant() returns trigger language plpgsql security definer set search_path='' as $$begin
 if new.leadership_term_id is not null then insert into public.profile_responsibilities(profile_id,term_id) values(new.id,new.leadership_term_id) on conflict do nothing;end if;return new;
end$$;
create trigger profile_responsibility_grant after insert or update of leadership_term_id on public.profiles for each row execute function private.record_responsibility_grant();
create or replace function private.current_role() returns text language sql stable security definer set search_path='' as $$
 select p.role from public.profiles p where p.id=auth.uid() and p.active and
 ((p.leadership_term_id is null and p.role not in ('dirigente','departamento')) or exists(
  select 1 from public.leadership_terms t join public.members m on m.id=t.member_id
  where ((p.role<>'departamento' and t.id=p.leadership_term_id) or (p.role='departamento' and t.scope='department' and t.role in ('secretario','tesoureiro') and exists(select 1 from public.profile_responsibilities g where g.profile_id=p.id and g.term_id=t.id))) and t.member_id=p.member_id and m.active and t.voided_at is null
    and t.starts_on<=(now() at time zone 'America/Sao_Paulo')::date and (t.ends_on is null or t.ends_on>=(now() at time zone 'America/Sao_Paulo')::date)))
$$;
create or replace function private.can_access(c uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active and private.current_role() is not null and role<>'departamento' and (congregation_id is null or congregation_id=c))
$$;
create function private.guard_responsibility_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare t public.leadership_terms;c uuid;expected text;
begin
 if new.leadership_term_id is null then
  if new.role in ('dirigente','departamento') then raise exception 'Vincule este acesso à responsabilidade cadastrada.';end if;return new;
 end if;
 select * into t from public.leadership_terms where id=new.leadership_term_id;
 if not found or t.member_id is distinct from new.member_id then raise exception 'Responsabilidade e membro incompatíveis.';end if;
 c:=case when t.scope='department' then (select congregation_id from public.departments where id=t.department_id) else t.congregation_id end;
 expected:=case when t.scope='church' and t.role='presidente' then 'admin' when t.scope='congregation' and t.role='dirigente' then 'dirigente' when t.scope='department' and t.role in ('secretario','tesoureiro') then 'departamento' when t.role='secretario' then 'secretaria' when t.role='tesoureiro' then 'tesoureiro' end;
 if expected is null or new.role<>expected or new.congregation_id is distinct from c then raise exception 'O perfil e a abrangência devem corresponder à responsabilidade.';end if;
 return new;
end$$;
create trigger responsibility_profile_guard before insert or update of role,congregation_id,member_id,leadership_term_id on public.profiles for each row execute function private.guard_responsibility_profile();

create function private.department_access(p_department uuid,p_writing boolean default false,p_financial boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.departments d where d.id=p_department and (
  (private.current_role()='admin') or
  (private.current_role() in ('secretaria','dirigente') and public.can_access(d.congregation_id) and not p_financial) or
  (private.current_role() in ('tesoureiro','dirigente','consulta') and public.can_access(d.congregation_id) and p_financial and (not p_writing or private.current_role()='tesoureiro')) or
  (private.current_role()='departamento' and exists(select 1 from public.profiles p join public.profile_responsibilities g on g.profile_id=p.id join public.leadership_terms t on t.id=g.term_id
   where p.id=auth.uid() and t.scope='department' and (t.department_id=d.id or t.department_id=d.parent_id)
    and t.member_id=p.member_id and t.voided_at is null and t.starts_on<=(now() at time zone 'America/Sao_Paulo')::date and (t.ends_on is null or t.ends_on>=(now() at time zone 'America/Sao_Paulo')::date)
    and (case when p_financial then t.role='tesoureiro' else not p_writing or t.role='secretario' end)))
 ))
$$;
create function private.department_authorize(p_department uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not private.department_access(p_department,true,false) then raise exception 'Seu perfil não permite alterar este departamento.';end if;
end$$;
create function private.department_member_allowed(p_department uuid,p_member uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.departments d join public.members m on m.id=p_member where d.id=p_department and (d.congregation_id is null or m.congregation_id=d.congregation_id) and private.department_access(d.id,true,false))
$$;
create function public.department_access(p_department uuid,p_writing boolean default false,p_financial boolean default false) returns boolean language sql stable security invoker set search_path='' as $$select private.department_access(p_department,p_writing,p_financial)$$;
alter policy departments_staff_read on public.departments using(
 (public.current_role() in ('admin','secretaria','dirigente','tesoureiro','consulta') and (congregation_id is null or public.can_access(congregation_id))) or
 public.department_access(id) or (public.current_role()='departamento' and exists(select 1 from public.profiles p join public.leadership_terms t on t.id=p.leadership_term_id join public.departments own on own.id=t.department_id where p.id=auth.uid() and own.parent_id=departments.id))
);
alter policy memberships_scoped_read on public.department_memberships using(public.department_access(department_id) and (
 public.current_role()='departamento' or exists(select 1 from public.members m where m.id=member_id and public.can_access(m.congregation_id))));
alter policy leadership_scoped_read on public.leadership_terms using(
 (scope='church' and public.org_can_manage(null)) or (scope='congregation' and public.org_can_manage(congregation_id)) or (scope='department' and public.department_access(department_id))
);
alter policy members_create on public.members with check(public.current_role() in ('admin','secretaria','dirigente') and public.can_access(congregation_id));
alter policy members_update on public.members using(public.current_role() in ('admin','secretaria','dirigente') and public.can_access(congregation_id)) with check(public.current_role() in ('admin','secretaria','dirigente') and public.can_access(congregation_id));
alter policy ministry_scoped_read on public.member_ministry_history using(public.current_role() in ('admin','secretaria','dirigente') and exists(select 1 from public.members m where m.id=member_id and public.can_access(m.congregation_id)));
create or replace function private.agenda_authorize(c uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not coalesce(public.current_role() in ('admin','dirigente') and public.can_access(c),false) then raise exception 'Seu perfil não permite gerenciar a agenda.';end if;
end$$;
alter policy events_admin_read on public.church_events using(public.current_role() in ('admin','dirigente') and public.can_access(congregation_id));
alter policy porter_team_admin_read on public.porter_team using(public.current_role() in ('admin','dirigente') and public.can_access(congregation_id));
alter policy unavailability_admin_read on public.member_unavailability using(public.current_role() in ('admin','dirigente') and public.can_access(congregation_id));
-- Reuse the tested implementations, widening only the explicitly approved roles.
do $$declare source text;begin
 source:=pg_get_functiondef('private.ministry_authorize(uuid)'::regprocedure);execute replace(source,'''admin'',''secretaria''','''admin'',''secretaria'',''dirigente''');
 source:=pg_get_functiondef('private.ministry_report(date,uuid,text,integer,integer)'::regprocedure);execute replace(source,'''admin'',''secretaria''','''admin'',''secretaria'',''dirigente''');
 source:=pg_get_functiondef('private.financial_report(date,date,uuid)'::regprocedure);execute replace(source,'''admin'',''tesoureiro'',''consulta''','''admin'',''tesoureiro'',''consulta'',''dirigente''');
 source:=pg_get_functiondef('private.media_allowed(text,boolean)'::regprocedure);execute replace(source,'''admin'',''secretaria''','''admin'',''secretaria'',''dirigente''');
 source:=pg_get_functiondef('private.save_department_membership(uuid,uuid,uuid,date,date)'::regprocedure);
 source:=replace(source,'perform private.org_authorize(d.congregation_id);','perform private.department_authorize(d.id);');
 source:=replace(source,'not public.can_access(m.congregation_id)','not private.department_member_allowed(d.id,m.id)');execute source;
 source:=pg_get_functiondef('private.save_leadership(uuid,text,uuid,uuid,uuid,text,date,date)'::regprocedure);
 source:=replace(source,'perform private.org_authorize(c);','if p_scope=''department'' then perform private.department_authorize(p_department);else perform private.org_authorize(c);end if;');
 source:=replace(source,'not public.can_access(m.congregation_id)','not (case when p_scope=''department'' then private.department_member_allowed(p_department,m.id) else public.can_access(m.congregation_id) end)');execute source;
 source:=pg_get_functiondef('private.void_org_record(text,uuid,text)'::regprocedure);
 source:=replace(source,'perform private.org_authorize(c);','if p_kind=''membership'' or t.scope=''department'' then perform private.department_authorize(coalesce(d,t.department_id));else perform private.org_authorize(c);end if;');execute source;
end$$;

create function private.organization_directory() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if coalesce(public.current_role(),'') not in ('admin','secretaria','dirigente','departamento') then raise exception 'Organização indisponível para seu perfil.';end if;
 with visible as (select d.* from public.departments d where (public.current_role() in ('admin','secretaria','dirigente') and (d.congregation_id is null or public.can_access(d.congregation_id))) or private.department_access(d.id)),
 people as (select m.id,m.name,m.congregation_id,m.active,m.position from public.members m where
  (public.current_role() in ('admin','secretaria','dirigente') and public.can_access(m.congregation_id)) or
  exists(select 1 from public.leadership_terms lt where lt.member_id=m.id and lt.voided_at is null and ((lt.scope='church' and private.org_can_manage(null)) or (lt.scope='congregation' and private.org_can_manage(lt.congregation_id)) or (lt.scope='department' and private.department_access(lt.department_id)))) or
  (public.current_role()='departamento' and exists(select 1 from visible d where private.department_access(d.id,true,false) and (d.congregation_id is null or d.congregation_id=m.congregation_id))) or
  exists(select 1 from public.department_memberships dm where dm.member_id=m.id and dm.voided_at is null and dm.department_id in(select id from visible) and private.department_access(dm.department_id))),
 memberships as (select dm.* from public.department_memberships dm where dm.department_id in(select id from visible) and private.department_access(dm.department_id) and dm.member_id in(select id from people)),
 terms as (select t.* from public.leadership_terms t where
  (t.scope='church' and private.org_can_manage(null)) or (t.scope='congregation' and private.org_can_manage(t.congregation_id)) or (t.scope='department' and t.department_id in(select id from visible) and private.department_access(t.department_id)))
 select jsonb_build_object('departments',coalesce((select jsonb_agg(to_jsonb(v)||jsonb_build_object('can_manage',private.department_access(v.id,true,false),'can_finance',private.department_access(v.id,false,true),'can_post_finance',private.department_access(v.id,true,true)) order by name) from visible v),'[]'::jsonb),
 'people',coalesce((select jsonb_agg(to_jsonb(people) order by name) from people),'[]'::jsonb),'memberships',coalesce((select jsonb_agg(to_jsonb(memberships)) from memberships),'[]'::jsonb),'terms',coalesce((select jsonb_agg(to_jsonb(terms) order by starts_on desc) from terms),'[]'::jsonb),
 'congregations',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.name) from public.congregations c where public.can_access(c.id) or exists(select 1 from visible d where private.department_access(d.id) and (d.congregation_id is null or d.congregation_id=c.id))),'[]'::jsonb)) into result;
 return result;
end$$;

alter table public.entries add column department_id uuid references public.departments(id);
alter policy entries_read on public.entries using(
 (public.current_role() in ('admin','tesoureiro','consulta','dirigente') and public.can_access(congregation_id)) or
 (department_id is not null and public.department_access(department_id,false,true))
);
alter policy receipts_read on public.receipts using(public.current_role() in ('admin','tesoureiro','consulta','dirigente') and public.can_access(congregation_id));
create function private.create_department_entry(p_department uuid,p_kind text,p_congregation uuid,p_expense_type uuid,p_amount bigint,p_date date,p_description text,p_method text) returns uuid language plpgsql security definer set search_path='' as $$
declare d public.departments;result uuid;
begin
 if not private.department_access(p_department,true,true) then raise exception 'Seu perfil não permite lançar neste departamento.';end if;
 select * into d from public.departments where id=p_department;
 if not d.active or p_kind is null or p_kind not in ('oferta','despesa') then raise exception 'Use oferta ou despesa em um departamento ativo.';end if;
 if p_congregation is null or not exists(select 1 from public.congregations where id=p_congregation) or (d.congregation_id is not null and d.congregation_id<>p_congregation) or (public.current_role()<>'departamento' and not public.can_access(p_congregation)) then raise exception 'Congregação inválida para este lançamento.';end if;
 insert into public.entries(kind,congregation_id,department_id,expense_type_id,amount_cents,date,description,method,created_by)
 values(p_kind,p_congregation,p_department,case when p_kind='despesa' then p_expense_type else null end,p_amount,p_date,coalesce(p_description,''),p_method,auth.uid()) returning id into result;return result;
end$$;
create function private.void_department_entry(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare e public.entries;
begin
 select * into e from public.entries where id=p_id for update;
 if not found or e.department_id is null or not private.department_access(e.department_id,true,true) then raise exception 'Lançamento indisponível para seu perfil.';end if;
 if e.voided_at is not null or length(trim(coalesce(p_reason,''))) not between 3 and 300 then raise exception 'Informe o motivo do estorno de um lançamento válido.';end if;
 update public.entries set voided_at=now(),void_reason=trim(p_reason) where id=p_id;
end$$;
create function public.organization_directory() returns jsonb language sql stable security invoker set search_path='' as $$select private.organization_directory()$$;
create function private.congregation_leaders() returns table(congregation_id uuid,leader text) language sql stable security definer set search_path='' as $$
 select c.id,coalesce((select m.name from public.leadership_terms t join public.members m on m.id=t.member_id where t.scope='congregation' and t.role='dirigente' and t.congregation_id=c.id and t.voided_at is null and t.starts_on<=(now() at time zone 'America/Sao_Paulo')::date and (t.ends_on is null or t.ends_on>=(now() at time zone 'America/Sao_Paulo')::date) order by t.starts_on desc limit 1),case when exists(select 1 from public.leadership_terms t where t.scope='congregation' and t.role='dirigente' and t.congregation_id=c.id) then '' else c.leader end)
 from public.congregations c where public.can_access(c.id)
$$;
create function public.congregation_leaders() returns table(congregation_id uuid,leader text) language sql stable security invoker set search_path='' as $$select * from private.congregation_leaders()$$;
create function public.create_department_entry(p_department uuid,p_kind text,p_congregation uuid,p_expense_type uuid,p_amount bigint,p_date date,p_description text,p_method text) returns uuid language sql security invoker set search_path='' as $$select private.create_department_entry(p_department,p_kind,p_congregation,p_expense_type,p_amount,p_date,p_description,p_method)$$;
create function public.void_department_entry(p_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.void_department_entry(p_id,p_reason)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.department_access(uuid,boolean,boolean),public.organization_directory(),public.congregation_leaders(),public.create_department_entry(uuid,text,uuid,uuid,bigint,date,text,text),public.void_department_entry(uuid,text) from public,anon;
grant execute on function private.department_access(uuid,boolean,boolean),private.organization_directory(),private.congregation_leaders(),private.create_department_entry(uuid,text,uuid,uuid,bigint,date,text,text),private.void_department_entry(uuid,text) to authenticated;
grant execute on function public.department_access(uuid,boolean,boolean),public.organization_directory(),public.congregation_leaders(),public.create_department_entry(uuid,text,uuid,uuid,bigint,date,text,text),public.void_department_entry(uuid,text) to authenticated;
