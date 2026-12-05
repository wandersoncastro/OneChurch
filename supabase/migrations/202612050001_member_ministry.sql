-- Dates are effective dates, never inferred from creation timestamps.
create table public.member_ministry_history (
 id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id),
 ministry text not null check(ministry in ('membro','auxiliar','diacono','presbitero','evangelista','pastor')),
 effective_date date not null, reason text not null default '' check(length(reason)<=500),
 recorded_at timestamptz not null default now(), recorded_by uuid not null references public.profiles(id),
 voided_at timestamptz, voided_by uuid references public.profiles(id), void_reason text not null default ''
);
create unique index ministry_one_change_per_day on public.member_ministry_history(member_id,effective_date) where voided_at is null;
create index ministry_member_timeline on public.member_ministry_history(member_id,effective_date desc) where voided_at is null;
alter table public.member_ministry_history enable row level security;
create policy ministry_scoped_read on public.member_ministry_history for select to authenticated using(
 public.current_role() in ('admin','secretaria') and exists(select 1 from public.members m where m.id=member_id and public.can_access(m.congregation_id))
);
revoke all on public.member_ministry_history from public,anon,authenticated;
grant select on public.member_ministry_history to authenticated;
create trigger audit_ministry after insert or update on public.member_ministry_history for each row execute function public.track_change();

create function private.ministry_label(p_role text) returns text language sql immutable set search_path='' as $$
 select case p_role when 'membro' then 'Membro' when 'auxiliar' then 'Auxiliar' when 'diacono' then 'Diácono' when 'presbitero' then 'Presbítero' when 'evangelista' then 'Evangelista' when 'pastor' then 'Pastor' end
$$;
create function private.ministry_at(p_member uuid,p_date date) returns text language sql stable security definer set search_path='' as $$
 select ministry from public.member_ministry_history where member_id=p_member and effective_date<=p_date and voided_at is null order by effective_date desc limit 1
$$;
create function private.ministry_since(p_member uuid,p_date date) returns date language sql stable security definer set search_path='' as $$
 select min(h.effective_date) from public.member_ministry_history h where h.member_id=p_member and h.voided_at is null and h.effective_date<=p_date
 and h.ministry=private.ministry_at(p_member,p_date) and h.effective_date>coalesce((select max(previous.effective_date) from public.member_ministry_history previous where previous.member_id=p_member and previous.voided_at is null and previous.effective_date<=p_date and previous.ministry<>private.ministry_at(p_member,p_date)),'-infinity'::date)
$$;
-- Legacy display values stay intact until the first dated record. No dates are fabricated.
create table private.member_ministry_baseline(member_id uuid primary key references public.members(id),position text not null);
insert into private.member_ministry_baseline select id,position from public.members;
revoke all on private.member_ministry_baseline from public,anon,authenticated;
create function private.guard_member_ministry() returns trigger language plpgsql security definer set search_path='' as $$
declare expected text;
begin
 if tg_op='INSERT' then
   if new.position<>'Membro' then raise exception 'Cadastre primeiro o membro e registre a função com sua data no histórico ministerial.'; end if;
   insert into private.member_ministry_baseline(member_id,position) values(new.id,new.position);
 elsif new.position is distinct from old.position then
   expected:=coalesce(private.ministry_label(private.ministry_at(new.id,(now() at time zone 'America/Sao_Paulo')::date)),(select position from private.member_ministry_baseline where member_id=new.id),'Membro');
   if new.position is distinct from expected then raise exception 'Altere a função pelo histórico ministerial, informando a data de vigência.'; end if;
 end if;
 return new;
end $$;
-- AFTER insert: baseline has a foreign key to the newly inserted member.
create trigger member_ministry_baseline after insert on public.members for each row execute function private.guard_member_ministry();
create trigger member_ministry_guard before update of position on public.members for each row execute function private.guard_member_ministry();

create function private.ministry_authorize(p_member uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.current_role(),'') not in ('admin','secretaria') or not exists(select 1 from public.members m where m.id=p_member and public.can_access(m.congregation_id)) then raise exception 'Seu perfil não permite alterar a função deste membro.'; end if;
 perform 1 from public.members where id=p_member for update;
end $$;
create function private.validate_member_leadership(p_member uuid) returns void language plpgsql security definer set search_path='' as $$begin return;end$$;
create function private.record_ministry_change(p_member uuid,p_ministry text,p_date date,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform private.ministry_authorize(p_member);
 if p_date is null or p_date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Informe uma data de vigência que não seja futura.'; end if;
 if private.ministry_label(p_ministry) is null then raise exception 'Função ministerial inválida.'; end if;
 if exists(select 1 from public.members where id=p_member and birth_date>p_date) then raise exception 'A vigência não pode ser anterior ao nascimento.'; end if;
 if exists(select 1 from public.member_ministry_history where member_id=p_member and effective_date=p_date and voided_at is null) then raise exception 'Já há uma mudança nessa data. Anule o registro incorreto antes de corrigi-lo.'; end if;
 insert into public.member_ministry_history(member_id,ministry,effective_date,reason,recorded_by) values(p_member,p_ministry,p_date,trim(coalesce(p_reason,'')),auth.uid()) returning id into result;
 perform private.validate_member_leadership(p_member);
 update public.members set position=private.ministry_label(private.ministry_at(p_member,(now() at time zone 'America/Sao_Paulo')::date)) where id=p_member;
 return result;
end $$;
create function private.void_ministry_change(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare h public.member_ministry_history;
begin
 select * into h from public.member_ministry_history where id=p_id;
 if not found then raise exception 'Histórico não encontrado.'; end if;
 perform private.ministry_authorize(h.member_id);
 if h.voided_at is not null then raise exception 'O registro já foi anulado.'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Informe o motivo da correção (3 a 500 caracteres).'; end if;
 update public.member_ministry_history set voided_at=now(),voided_by=auth.uid(),void_reason=trim(p_reason) where id=p_id;
 perform private.validate_member_leadership(h.member_id);
 update public.members set position=coalesce(private.ministry_label(private.ministry_at(h.member_id,(now() at time zone 'America/Sao_Paulo')::date)),(select position from private.member_ministry_baseline where member_id=h.member_id),'Membro') where id=h.member_id;
end $$;
create function private.ministry_report(p_reference date,p_congregation uuid,p_ministry text,p_offset integer,p_limit integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if coalesce(public.current_role(),'') not in ('admin','secretaria') then raise exception 'Relatório não autorizado.'; end if;
 if p_reference is null or p_reference>(now() at time zone 'America/Sao_Paulo')::date or p_offset<0 or p_limit not between 1 and 200 then raise exception 'Data ou paginação inválida.'; end if;
 if p_congregation is not null and not public.can_access(p_congregation) then raise exception 'Acesso restrito à sua congregação.'; end if;
 with records as (
  select m.id,m.name,m.active,m.congregation_id,c.name congregation_name,h.ministry,coalesce(private.ministry_label(h.ministry),case when not exists(select 1 from public.member_ministry_history x where x.member_id=m.id and x.voided_at is null) then m.position else 'Não informado nesta data' end) position,
  h.effective_date since_date,extract(year from age(p_reference,h.effective_date))::integer years,extract(month from age(p_reference,h.effective_date))::integer months,(p_reference-h.effective_date)::integer days
  from public.members m join public.congregations c on c.id=m.congregation_id
  left join lateral (select private.ministry_at(m.id,p_reference) ministry,private.ministry_since(m.id,p_reference) effective_date) h on true
  where public.can_access(m.congregation_id) and (p_congregation is null or m.congregation_id=p_congregation) and (p_ministry is null or h.ministry=p_ministry)
 ), page as (select * from records order by name,id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from records),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by name,id) from page),'[]'::jsonb)) into result;
 return result;
end $$;
create function public.record_ministry_change(p_member uuid,p_ministry text,p_date date,p_reason text) returns uuid language sql security invoker set search_path='' as $$select private.record_ministry_change(p_member,p_ministry,p_date,p_reason)$$;
create function public.void_ministry_change(p_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.void_ministry_change(p_id,p_reason)$$;
create function public.ministry_report(p_reference date,p_congregation uuid default null,p_ministry text default null,p_offset integer default 0,p_limit integer default 100) returns jsonb language sql stable security invoker set search_path='' as $$select private.ministry_report(p_reference,p_congregation,p_ministry,p_offset,p_limit)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.record_ministry_change(uuid,text,date,text),public.void_ministry_change(uuid,text),public.ministry_report(date,uuid,text,integer,integer) from public,anon;
grant execute on function private.record_ministry_change(uuid,text,date,text),private.void_ministry_change(uuid,text),private.ministry_report(date,uuid,text,integer,integer) to authenticated;
grant execute on function public.record_ministry_change(uuid,text,date,text),public.void_ministry_change(uuid,text),public.ministry_report(date,uuid,text,integer,integer) to authenticated;
