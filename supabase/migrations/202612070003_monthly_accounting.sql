create table public.accounting_periods(
 month date primary key check(month=date_trunc('month',month)::date),
 status text not null check(status in ('aberto','fechado')),version integer not null default 1,
 opened_at timestamptz not null default now(),opened_by uuid not null references public.profiles(id),
 closed_at timestamptz,closed_by uuid references public.profiles(id),snapshot jsonb,
 check((status='aberto' and closed_at is null and snapshot is null) or (status='fechado' and closed_at is not null and snapshot is not null))
);
create table public.accounting_period_history(
 id uuid primary key default gen_random_uuid(),month date not null references public.accounting_periods(month),
 action text not null check(action in ('abertura','fechamento','reabertura')),actor_id uuid not null references public.profiles(id),
 actor_name text not null,reason text not null default '',snapshot jsonb,recorded_at timestamptz not null default now()
);
alter table public.accounting_periods enable row level security;
alter table public.accounting_period_history enable row level security;
revoke all on public.accounting_periods,public.accounting_period_history from public,anon,authenticated;
grant select on public.accounting_period_history to authenticated;
create policy accounting_history_admin on public.accounting_period_history for select to authenticated using(public.current_role()='admin' and public.can_access(null));
create index entries_accounting_date on public.entries(date);

create function private.accounting_admin() returns void language plpgsql security definer set search_path='' as $$begin
 if not coalesce(public.current_role()='admin' and public.can_access(null),false) then raise exception 'Somente o administrador geral pode abrir, fechar ou reabrir meses.';end if;
end$$;
-- A single transaction lock serializes all money writes with global closing.
create function private.guard_accounting_period() returns trigger language plpgsql security definer set search_path='' as $$
declare d date;state text;
begin
 perform pg_advisory_xact_lock(702619701);
 if exists(select 1 from public.accounting_periods) then
  if tg_op<>'INSERT' then
   d:=date_trunc('month',old.date)::date;select status into state from public.accounting_periods where month=d;
   if state is distinct from 'aberto' then raise exception 'A competência % está fechada ou não foi aberta. Solicite a reabertura ao administrador.',to_char(d,'MM/YYYY');end if;
  end if;
  if tg_op<>'DELETE' then
   d:=date_trunc('month',new.date)::date;select status into state from public.accounting_periods where month=d;
   if state is distinct from 'aberto' then raise exception 'A competência % está fechada ou não foi aberta. O administrador deve abrir ou reabrir o mês.',to_char(d,'MM/YYYY');end if;
  end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
create trigger accounting_period_guard before insert or update or delete on public.entries for each row execute function private.guard_accounting_period();

-- Extend existing reports without changing the meaning of net movement.
alter function private.financial_report(date,date,uuid) rename to financial_report_before_accounting;
revoke execute on function private.financial_report_before_accounting(date,date,uuid) from public,anon,authenticated;
create function private.financial_report(p_from date,p_to date,p_congregation_id uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;opening bigint;groups jsonb;
begin
 result:=private.financial_report_before_accounting(p_from,p_to,p_congregation_id);
 select coalesce(sum(case when kind='despesa' then -amount_cents else amount_cents end),0)::bigint into opening from public.entries where public.can_access(congregation_id) and (p_congregation_id is null or congregation_id=p_congregation_id) and date<p_from and voided_at is null;
 result:=jsonb_set(result,'{total}',(result->'total')||jsonb_build_object('opening_balance',opening,'closing_balance',opening+(result->'total'->>'net')::bigint));
 select coalesce(jsonb_agg(g.value||jsonb_build_object('opening_balance',b.amount,'closing_balance',b.amount+(g.value->>'net')::bigint) order by g.value->>'name'),'[]'::jsonb) into groups
 from jsonb_array_elements(result->'congregations') g cross join lateral(select coalesce(sum(case when e.kind='despesa' then -e.amount_cents else e.amount_cents end),0)::bigint amount from public.entries e where e.congregation_id=(g.value->>'id')::uuid and public.can_access(e.congregation_id) and e.date<p_from and e.voided_at is null) b;
 return jsonb_set(result,'{congregations}',groups);
end$$;
create or replace function public.financial_report(p_from date,p_to date,p_congregation_id uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select private.financial_report(p_from,p_to,p_congregation_id)$$;

create function private.open_first_accounting_month(p_month date) returns void language plpgsql security definer set search_path='' as $$
declare earliest date;
begin
 perform private.accounting_admin();perform pg_advisory_xact_lock(702619701);
 if p_month is null or p_month<>date_trunc('month',p_month)::date then raise exception 'Informe a competência no primeiro dia do mês.';end if;
 if exists(select 1 from public.accounting_periods) then raise exception 'O controle mensal já foi iniciado. Os próximos meses são abertos ao fechar o anterior.';end if;
 select date_trunc('month',min(date))::date into earliest from public.entries;
 if earliest is not null and p_month>earliest then raise exception 'Há lançamentos anteriores. Inicie em % ou antes para incluir todo o histórico.',to_char(earliest,'MM/YYYY');end if;
 insert into public.accounting_periods(month,status,opened_by) values(p_month,'aberto',auth.uid());
 insert into public.accounting_period_history(month,action,actor_id,actor_name) values(p_month,'abertura',auth.uid(),(select name from public.profiles where id=auth.uid()));
end$$;
create function private.close_accounting_month(p_month date,p_version integer,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare period public.accounting_periods;result jsonb;next_month date;added boolean;
begin
 perform private.accounting_admin();perform pg_advisory_xact_lock(702619701);
 select * into period from public.accounting_periods where month=p_month;
 if not found or period.status<>'aberto' or period.version is distinct from p_version then raise exception 'Atualize a competência aberta antes de fechar.';end if;
 if exists(select 1 from public.accounting_periods where month<p_month and status<>'fechado') then raise exception 'Feche primeiro o mês aberto anterior.';end if;
 if length(coalesce(p_reason,''))>500 then raise exception 'Use até 500 caracteres nas observações.';end if;
 result:=private.financial_report(p_month,(p_month+interval '1 month - 1 day')::date,null);
 update public.accounting_periods set status='fechado',version=version+1,closed_at=now(),closed_by=auth.uid(),snapshot=result where month=p_month;
 insert into public.accounting_period_history(month,action,actor_id,actor_name,reason,snapshot) values(p_month,'fechamento',auth.uid(),(select name from public.profiles where id=auth.uid()),coalesce(p_reason,''),result);
 next_month:=(p_month+interval '1 month')::date;
 insert into public.accounting_periods(month,status,opened_by) values(next_month,'aberto',auth.uid()) on conflict do nothing;added:=found;
 if added then insert into public.accounting_period_history(month,action,actor_id,actor_name,reason) values(next_month,'abertura',auth.uid(),(select name from public.profiles where id=auth.uid()),'Abertura automática após fechamento do mês anterior.');end if;
end$$;
create function private.reopen_accounting_month(p_month date,p_version integer,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare period public.accounting_periods;
begin
 perform private.accounting_admin();perform pg_advisory_xact_lock(702619701);
 select * into period from public.accounting_periods where month=p_month;
 if not found or period.status<>'fechado' or period.version is distinct from p_version then raise exception 'Atualize a competência fechada antes de reabrir.';end if;
 if p_month is distinct from (select max(month) from public.accounting_periods where status='fechado') then raise exception 'Somente o último mês fechado pode ser reaberto.';end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Informe o motivo da reabertura.';end if;
 insert into public.accounting_period_history(month,action,actor_id,actor_name,reason,snapshot) values(p_month,'reabertura',auth.uid(),(select name from public.profiles where id=auth.uid()),trim(p_reason),period.snapshot);
 update public.accounting_periods set status='aberto',version=version+1,closed_at=null,closed_by=null,snapshot=null where month=p_month;
end$$;

create function private.accounting_overview(p_congregation uuid,p_offset integer,p_limit integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if coalesce(public.current_role(),'') not in ('admin','tesoureiro','consulta','dirigente') then raise exception 'Consulta contábil não autorizada.';end if;
 if p_congregation is not null and not public.can_access(p_congregation) then raise exception 'Acesso restrito à sua congregação.';end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Paginação inválida.';end if;
 with page as(select p.month,p.status,p.version,p.opened_at,p.closed_at,private.financial_report(p.month,(p.month+interval '1 month - 1 day')::date,p_congregation)->'total' totals from public.accounting_periods p order by p.month desc offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from public.accounting_periods),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by month desc) from page),'[]'::jsonb),
 'can_manage',public.current_role()='admin' and public.can_access(null),'latest_closed',(select max(month) from public.accounting_periods where status='fechado'),
 'first_open',(select min(month) from public.accounting_periods where status='aberto'),
 'suggested_first_month',case when public.current_role()='admin' and public.can_access(null) then coalesce((select date_trunc('month',min(date))::date from public.entries),date_trunc('month',now() at time zone 'America/Sao_Paulo')::date) end) into result;
 return result;
end$$;
create function public.open_first_accounting_month(p_month date) returns void language sql security invoker set search_path='' as $$select private.open_first_accounting_month(p_month)$$;
create function public.close_accounting_month(p_month date,p_version integer,p_reason text default '') returns void language sql security invoker set search_path='' as $$select private.close_accounting_month(p_month,p_version,p_reason)$$;
create function public.reopen_accounting_month(p_month date,p_version integer,p_reason text) returns void language sql security invoker set search_path='' as $$select private.reopen_accounting_month(p_month,p_version,p_reason)$$;
create function public.accounting_overview(p_congregation uuid default null,p_offset integer default 0,p_limit integer default 24) returns jsonb language sql stable security invoker set search_path='' as $$select private.accounting_overview(p_congregation,p_offset,p_limit)$$;
revoke execute on function private.accounting_admin(),private.guard_accounting_period(),private.financial_report(date,date,uuid),private.open_first_accounting_month(date),private.close_accounting_month(date,integer,text),private.reopen_accounting_month(date,integer,text),private.accounting_overview(uuid,integer,integer),public.open_first_accounting_month(date),public.close_accounting_month(date,integer,text),public.reopen_accounting_month(date,integer,text),public.accounting_overview(uuid,integer,integer) from public,anon;
grant execute on function private.financial_report(date,date,uuid),private.open_first_accounting_month(date),private.close_accounting_month(date,integer,text),private.reopen_accounting_month(date,integer,text),private.accounting_overview(uuid,integer,integer),public.open_first_accounting_month(date),public.close_accounting_month(date,integer,text),public.reopen_accounting_month(date,integer,text),public.accounting_overview(uuid,integer,integer) to authenticated;

create function private.department_cash_report(p_department uuid,p_from date,p_to date,p_project uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not private.department_access(p_department,false,true) then raise exception 'Caixa indisponível para seu perfil.';end if;
 if p_from is null or p_to is null or p_from>p_to then raise exception 'Período inválido.';end if;
 with rows as(select e.* from public.entries e join public.departments d on d.id=e.department_id where (d.id=p_department or d.parent_id=p_department) and (p_project is null or e.project_id=p_project) and e.voided_at is null and e.date<=p_to),totals as(
 select coalesce(sum(case when kind='despesa' then -amount_cents else amount_cents end) filter(where date<p_from),0) opening_balance,
 coalesce(sum(amount_cents) filter(where date>=p_from and kind<>'despesa'),0) gross,coalesce(sum(amount_cents) filter(where date>=p_from and kind='despesa'),0) expenses from rows)
 select to_jsonb(t)||jsonb_build_object('net',gross-expenses,'closing_balance',opening_balance+gross-expenses) into result from totals t;return result;
end$$;
create function public.department_cash_report(p_department uuid,p_from date,p_to date,p_project uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select private.department_cash_report(p_department,p_from,p_to,p_project)$$;
revoke execute on function private.department_cash_report(uuid,date,date,uuid),public.department_cash_report(uuid,date,date,uuid) from public,anon;
grant execute on function private.department_cash_report(uuid,date,date,uuid),public.department_cash_report(uuid,date,date,uuid) to authenticated;
