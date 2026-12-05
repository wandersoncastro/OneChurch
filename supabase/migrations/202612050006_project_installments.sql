-- Commitments are receivables, never cash. Only a settled payment enters entries.
create table public.project_pledges(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.department_projects(id),
 participant text not null check(length(trim(participant)) between 1 and 200),
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),
 cancelled_at timestamptz,cancel_reason text,request_id uuid not null unique
);
create table public.project_installments(
 id uuid primary key default gen_random_uuid(),pledge_id uuid not null references public.project_pledges(id),
 number integer not null check(number between 1 and 120),due_date date not null,
 amount_cents bigint not null check(amount_cents between 1 and 999999999999),unique(pledge_id,number)
);
alter table public.entries add column installment_id uuid references public.project_installments(id);
create index installment_payments on public.entries(installment_id);
alter table public.project_pledges enable row level security;
alter table public.project_installments enable row level security;
create policy pledges_finance on public.project_pledges for select to authenticated using(exists(select 1 from public.department_projects p where p.id=project_id and public.department_access(p.department_id,false,true)));
create policy installments_finance on public.project_installments for select to authenticated using(exists(select 1 from public.project_pledges p where p.id=pledge_id));
revoke all on public.project_pledges,public.project_installments from public,anon,authenticated;
grant select on public.project_pledges,public.project_installments to authenticated;
create trigger pledge_audit after insert or update on public.project_pledges for each row execute function public.track_change();
create trigger installment_audit after insert on public.project_installments for each row execute function public.track_change();

create function private.create_project_pledge(p_project uuid,p_participant text,p_count integer,p_amount bigint,p_first_due date,p_request uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.department_projects;result uuid;i integer;
begin
 select * into p from public.department_projects where id=p_project for update;
 if not found or not private.department_access(p.department_id,true,true) then raise exception 'Seu perfil não permite cadastrar carnês neste projeto.';end if;
 select id into result from public.project_pledges where request_id=p_request and project_id=p_project;
 if found then return result;end if;
 if p.status<>'ativo' or p.type<>'carne' then raise exception 'Selecione um projeto de carnê ativo.';end if;
 if p_count is null or p_count not between 1 and 120 or p_amount is null or p_amount not between 1 and 999999999999 or p_first_due is null or p_request is null then raise exception 'Informe de 1 a 120 parcelas, valor positivo e vencimento inicial.';end if;
 insert into public.project_pledges(project_id,participant,created_by,request_id) values(p_project,trim(p_participant),auth.uid(),p_request) returning id into result;
 for i in 1..p_count loop
  insert into public.project_installments(pledge_id,number,due_date,amount_cents) values(result,i,(p_first_due+make_interval(months=>i-1))::date,p_amount);
 end loop;return result;
end$$;

create function private.pay_project_installment(p_installment uuid,p_congregation uuid,p_amount bigint,p_date date,p_method text,p_request uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare i public.project_installments;pl public.project_pledges;p public.department_projects;paid bigint;result uuid;existing public.entries;
begin
 -- Same lock order as project writes and estornos. The project serializes payments.
 select p1.* into p from public.project_installments x join public.project_pledges pl1 on pl1.id=x.pledge_id join public.department_projects p1 on p1.id=pl1.project_id where x.id=p_installment for update of p1;
 if not found or not private.department_access(p.department_id,true,true) then raise exception 'Parcela indisponível.';end if;
 select * into i from public.project_installments where id=p_installment;
 select * into pl from public.project_pledges where id=i.pledge_id;
 select * into existing from public.entries where project_request_id=p_request;
 if found then
  if existing.installment_id is distinct from p_installment or existing.amount_cents is distinct from p_amount or existing.date is distinct from p_date or existing.method is distinct from p_method or existing.congregation_id is distinct from p_congregation then raise exception 'Este identificador já foi utilizado em outro pagamento.';end if;
  return existing.id;
 end if;
 if pl.cancelled_at is not null then raise exception 'Carnê cancelado.';end if;
 select coalesce(sum(amount_cents),0) into paid from public.entries where installment_id=i.id and voided_at is null;
 if p_amount is null or p_amount<1 or p_amount>i.amount_cents-paid then raise exception 'O valor supera o saldo pendente da parcela.';end if;
 result:=private.create_project_entry(p.id,'oferta',p_congregation,null,p_amount,p_date,'Carnê · '||left(pl.participant,200)||' · parcela '||i.number,p_method,p_request);
 update public.entries set installment_id=i.id where id=result;return result;
end$$;

create function private.cancel_project_pledge(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare p public.department_projects;pl public.project_pledges;
begin
 select d.* into p from public.project_pledges x join public.department_projects d on d.id=x.project_id where x.id=p_id for update of d;
 if not found or not private.department_access(p.department_id,true,true) then raise exception 'Carnê indisponível.';end if;
 select * into pl from public.project_pledges where id=p_id;
 if pl.cancelled_at is not null or length(trim(coalesce(p_reason,''))) not between 3 and 300 then raise exception 'Informe o motivo para cancelar um carnê vigente.';end if;
 if exists(select 1 from public.entries e join public.project_installments i on i.id=e.installment_id where i.pledge_id=p_id and e.voided_at is null) then raise exception 'Este carnê possui pagamentos. Estorne os pagamentos antes de cancelar o carnê inteiro.';end if;
 update public.project_pledges set cancelled_at=now(),cancel_reason=trim(p_reason) where id=p_id;
end$$;

create function public.project_installment_balances(p_project uuid) returns table(id uuid,pledge_id uuid,participant text,number integer,due_date date,amount_cents bigint,paid_cents bigint,cancelled_at timestamptz) language sql stable security invoker set search_path='' as $$
 select i.id,i.pledge_id,pl.participant,i.number,i.due_date,i.amount_cents,coalesce(sum(e.amount_cents),0)::bigint,pl.cancelled_at
 from public.project_pledges pl join public.project_installments i on i.pledge_id=pl.id left join public.entries e on e.installment_id=i.id and e.voided_at is null
 where pl.project_id=p_project group by i.id,pl.id order by pl.participant,pl.id,i.number
$$;
create function public.create_project_pledge(p_project uuid,p_participant text,p_count integer,p_amount bigint,p_first_due date,p_request uuid) returns uuid language sql security invoker set search_path='' as $$select private.create_project_pledge(p_project,p_participant,p_count,p_amount,p_first_due,p_request)$$;
create function public.pay_project_installment(p_installment uuid,p_congregation uuid,p_amount bigint,p_date date,p_method text,p_request uuid) returns uuid language sql security invoker set search_path='' as $$select private.pay_project_installment(p_installment,p_congregation,p_amount,p_date,p_method,p_request)$$;
create function public.cancel_project_pledge(p_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.cancel_project_pledge(p_id,p_reason)$$;
revoke execute on function private.create_project_pledge(uuid,text,integer,bigint,date,uuid),private.pay_project_installment(uuid,uuid,bigint,date,text,uuid),private.cancel_project_pledge(uuid,text),public.create_project_pledge(uuid,text,integer,bigint,date,uuid),public.pay_project_installment(uuid,uuid,bigint,date,text,uuid),public.cancel_project_pledge(uuid,text),public.project_installment_balances(uuid) from public,anon;
grant execute on function private.create_project_pledge(uuid,text,integer,bigint,date,uuid),private.pay_project_installment(uuid,uuid,bigint,date,text,uuid),private.cancel_project_pledge(uuid,text),public.create_project_pledge(uuid,text,integer,bigint,date,uuid),public.pay_project_installment(uuid,uuid,bigint,date,text,uuid),public.cancel_project_pledge(uuid,text),public.project_installment_balances(uuid) to authenticated;

-- Existing carnês must remain visible even when the project metadata is edited.
do $$declare source text;begin
 source:=pg_get_functiondef('private.save_department_project(uuid,uuid,jsonb)'::regprocedure);
 source:=replace(source,'ev:=nullif', 'if p_id is not null and old.type is distinct from p_data->>''type'' and exists(select 1 from public.project_pledges where project_id=p_id) then raise exception ''Um projeto com carnês cadastrados deve manter seu tipo.'';end if; ev:=nullif');
 execute source;
end$$;
