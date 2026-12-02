-- Secretariat can manage members and issue cards, without financial access.
alter policy entries_read on public.entries using(public.current_role() in ('admin','tesoureiro','consulta') and public.can_access(congregation_id));
alter policy receipts_read on public.receipts using(public.current_role() in ('admin','tesoureiro','consulta') and public.can_access(congregation_id));
alter policy expense_types_read on public.expense_types using(public.current_role() in ('admin','tesoureiro','consulta'));

create or replace function private.financial_report(p_from date,p_to date,p_congregation_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(public.current_role(),'') not in ('admin','tesoureiro','consulta') then raise exception 'Acesso não autorizado.'; end if;
  if p_from is null or p_to is null or p_from>p_to then raise exception 'Período inválido.'; end if;
  if p_congregation_id is not null and not public.can_access(p_congregation_id) then raise exception 'Acesso restrito à sua congregação.'; end if;
  with filtered as (
    select * from public.entries e where public.can_access(e.congregation_id) and (p_congregation_id is null or e.congregation_id=p_congregation_id)
    and e.date between p_from and p_to and e.voided_at is null
  ), totals as (
    select coalesce(sum(amount_cents) filter(where kind<>'despesa'),0) gross,coalesce(sum(amount_cents) filter(where kind='despesa'),0) expenses,
      coalesce(sum(amount_cents) filter(where kind='dizimo'),0) tithes,coalesce(sum(amount_cents) filter(where kind='oferta'),0) offerings from filtered
  ), groups as (
    select c.id,c.name,coalesce(sum(e.amount_cents) filter(where e.kind<>'despesa'),0) gross,coalesce(sum(e.amount_cents) filter(where e.kind='despesa'),0) expenses
    from public.congregations c left join filtered e on e.congregation_id=c.id
    where public.can_access(c.id) and (p_congregation_id is null or c.id=p_congregation_id) group by c.id,c.name
  ), expenses as (
    select t.name,sum(e.amount_cents) total from filtered e join public.expense_types t on t.id=e.expense_type_id where e.kind='despesa' group by t.name
  ) select jsonb_build_object('total',(select to_jsonb(t)||jsonb_build_object('net',t.gross-t.expenses) from totals t),
    'congregations',coalesce((select jsonb_agg(to_jsonb(g)||jsonb_build_object('net',g.gross-g.expenses) order by name) from groups g),'[]'::jsonb),
    'expense_types',coalesce((select jsonb_agg(to_jsonb(x) order by name) from expenses x),'[]'::jsonb)) into result;
  return result;
end $$;

create or replace function private.media_allowed(object_name text,writing boolean default false) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare parts text[]; owner public.profiles; congregation uuid; role text;
begin
  role:=public.current_role();if role is null then return false; end if;
  parts:=string_to_array(object_name,'/');
  if array_length(parts,1)<3 then return false; end if;
  if parts[1]='global' then return not writing or role='admin'; end if;
  if parts[1]='users' then
    if role='secretaria' then return false; end if;
    select * into owner from public.profiles where id::text=parts[2];
    if owner.id is null then return false; end if;
    if writing then return role='admin' or (owner.id=auth.uid() and role='tesoureiro'); end if;
    return owner.id=auth.uid() or owner.congregation_id is null or public.can_access(owner.congregation_id);
  end if;
  if parts[1]='congregations' then
    select id into congregation from public.congregations where id::text=parts[2];
    return congregation is not null and public.can_access(congregation) and (not writing or role in ('admin','secretaria'));
  end if;
  return false;
end $$;
