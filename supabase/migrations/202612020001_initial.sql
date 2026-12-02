-- OneChurch: shared backend for React Native, iOS, Android and Vercel web.
create table public.congregations (
  id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 200),
  kind text not null check(kind in ('sede','congregacao')), address text not null default '', leader text not null default '',
  created_at timestamptz not null default now()
);
create unique index one_headquarters on public.congregations(kind) where kind='sede';
create table public.profiles (
  id uuid primary key references auth.users(id), name text not null, email text not null,
  role text not null check(role in ('admin','tesoureiro','secretaria','consulta')),
  congregation_id uuid references public.congregations(id), active boolean not null default true,
  signature_path text not null default '',
  check(role<>'admin' or congregation_id is null)
);
create table public.members (
  id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 200),
  congregation_id uuid not null references public.congregations(id), cpf text not null default '', rg text not null default '',
  phone text not null default '', email text not null default '', birth_date date, baptism_date date,
  marital_status text not null default '', position text not null default 'Membro', address text not null default '',
  nationality text not null default 'Brasileira', birthplace text not null default '', father text not null default '', mother text not null default '',
  photo_path text not null default '', signature_path text not null default '', active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index member_unique_cpf on public.members(cpf) where cpf<>'';
create index members_congregation on public.members(congregation_id);
create table public.expense_types (id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 1 and 200));
create table public.entries (
  id uuid primary key default gen_random_uuid(), receipt_number bigint generated always as identity unique,
  kind text not null check(kind in ('dizimo','oferta','despesa')),
  congregation_id uuid not null references public.congregations(id), member_id uuid references public.members(id),
  expense_type_id uuid references public.expense_types(id), amount_cents bigint not null check(amount_cents between 1 and 999999999999),
  date date not null, description text not null default '' check(length(description)<=300),
  method text not null check(method in ('pix','dinheiro','transferencia','cartao','outro')),
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  voided_at timestamptz, void_reason text,
  check(kind<>'dizimo' or member_id is not null),
  check((kind='despesa' and expense_type_id is not null and member_id is null) or (kind<>'despesa' and expense_type_id is null))
);
create index entries_period_scope on public.entries(congregation_id,date);
create table public.receipts (
  entry_id uuid primary key references public.entries(id), congregation_id uuid not null references public.congregations(id),
  snapshot jsonb not null, issued_at timestamptz not null default now()
);
create table public.document_settings (
  id integer primary key check(id=1), pastor_name text not null default '', pastor_signature_path text not null default ''
);
insert into public.document_settings(id) values(1);
create table public.audit (
  id bigint generated always as identity primary key, user_id uuid, action text not null, entity text not null,
  entity_id text not null, created_at timestamptz not null default now()
);

-- These helpers read the authoritative active profile, not user-editable JWT metadata.
create function public.current_role() returns text language sql stable security definer set search_path='' as $$
  select role from public.profiles where id=auth.uid() and active
$$;
create function public.can_access(c uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and active and (congregation_id is null or congregation_id=c))
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(public.current_role()='admin',false)
$$;
create function public.track_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.audit(user_id,action,entity,entity_id)
  values(auth.uid(),lower(tg_op),tg_table_name,coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'entry_id','1'));
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['congregations','profiles','members','expense_types','entries','receipts','document_settings'] loop
    execute format('create trigger audit_changes after insert or update on public.%I for each row execute function public.track_change()',t);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.congregations enable row level security;
alter table public.members enable row level security;
alter table public.expense_types enable row level security;
alter table public.entries enable row level security;
alter table public.receipts enable row level security;
alter table public.document_settings enable row level security;
alter table public.audit enable row level security;

create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy congregations_read on public.congregations for select to authenticated using(public.can_access(id));
create policy congregations_create on public.congregations for insert to authenticated with check(public.is_admin());
create policy congregations_update on public.congregations for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy members_read on public.members for select to authenticated using(public.can_access(congregation_id));
create policy members_create on public.members for insert to authenticated with check(public.current_role() in ('admin','secretaria') and public.can_access(congregation_id));
create policy members_update on public.members for update to authenticated using(public.current_role() in ('admin','secretaria') and public.can_access(congregation_id)) with check(public.current_role() in ('admin','secretaria') and public.can_access(congregation_id));
create policy expense_types_read on public.expense_types for select to authenticated using(public.current_role() is not null);
create policy expense_types_create on public.expense_types for insert to authenticated with check(public.current_role() in ('admin','tesoureiro'));
create policy entries_read on public.entries for select to authenticated using(public.can_access(congregation_id));
create policy receipts_read on public.receipts for select to authenticated using(public.can_access(congregation_id));
create policy settings_read on public.document_settings for select to authenticated using(public.current_role() is not null);
create policy settings_update on public.document_settings for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy audit_read on public.audit for select to authenticated using(public.is_admin());

-- Financial mutations only through RPC: clients cannot choose the author or alter receipts.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles,public.congregations,public.members,public.expense_types,public.entries,public.receipts,public.document_settings,public.audit to authenticated;
grant insert,update on public.congregations,public.members to authenticated;
grant insert on public.expense_types to authenticated;
grant update(pastor_name,pastor_signature_path) on public.document_settings to authenticated;

create function public.bootstrap_church(church_name text, admin_name text) returns void
language plpgsql security definer set search_path='' as $$
declare account auth.users;
begin
  if auth.uid() is null then raise exception 'Entre para continuar.'; end if;
  perform pg_advisory_xact_lock(70213001);
  if exists(select 1 from public.profiles) then raise exception 'A igreja já foi configurada. Solicite acesso à administração.'; end if;
  if length(trim(church_name)) not between 1 and 200 or length(trim(admin_name)) not between 1 and 200 then raise exception 'Informe o nome da igreja e do administrador.'; end if;
  select * into account from auth.users where id=auth.uid();
  insert into public.congregations(name,kind) values(trim(church_name),'sede');
  insert into public.profiles(id,name,email,role) values(auth.uid(),trim(admin_name),account.email,'admin');
  insert into public.expense_types(name) values('Água e energia'),('Aluguel'),('Manutenção'),('Ação social'),('Material de escritório');
end $$;

create function public.create_entry(p_kind text,p_congregation_id uuid,p_member_id uuid,p_expense_type_id uuid,p_amount_cents bigint,p_date date,p_description text,p_method text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if coalesce(public.current_role(),'') not in ('admin','tesoureiro') or not public.can_access(p_congregation_id) then raise exception 'Seu perfil não permite este lançamento.'; end if;
  if p_member_id is not null and not exists(select 1 from public.members where id=p_member_id and congregation_id=p_congregation_id and active) then raise exception 'Selecione um membro ativo da congregação.'; end if;
  insert into public.entries(kind,congregation_id,member_id,expense_type_id,amount_cents,date,description,method,created_by)
  values(p_kind,p_congregation_id,p_member_id,p_expense_type_id,p_amount_cents,p_date,coalesce(p_description,''),p_method,auth.uid()) returning id into result;
  return result;
end $$;

create function public.void_entry(p_id uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare entry public.entries;
begin
  select * into entry from public.entries where id=p_id for update;
  if entry.id is null or not public.can_access(entry.congregation_id) or coalesce(public.current_role(),'') not in ('admin','tesoureiro') then raise exception 'Lançamento indisponível para seu perfil.'; end if;
  if entry.voided_at is not null then raise exception 'Lançamento já estornado.'; end if;
  if length(trim(coalesce(p_reason,''))) not between 1 and 300 then raise exception 'Informe o motivo do estorno.'; end if;
  update public.entries set voided_at=now(),void_reason=trim(p_reason) where id=p_id;
end $$;

create function public.set_my_signature(p_path text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.current_role(),'') not in ('admin','tesoureiro') then raise exception 'Seu perfil não permite cadastrar esta assinatura.'; end if;
  if p_path<>'' and p_path not like 'users/'||auth.uid()::text||'/%' then raise exception 'Arquivo de assinatura inválido.'; end if;
  update public.profiles set signature_path=p_path where id=auth.uid();
end $$;

create function public.issue_receipt(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare entry public.entries; signer public.profiles; result jsonb;
begin
  select * into entry from public.entries where id=p_id for update;
  if entry.id is null or not public.can_access(entry.congregation_id) or coalesce(public.current_role(),'') not in ('admin','tesoureiro') then raise exception 'Comprovante indisponível para seu perfil.'; end if;
  if entry.kind<>'dizimo' or entry.voided_at is not null then raise exception 'Somente dízimos válidos permitem comprovante.'; end if;
  select snapshot into result from public.receipts where entry_id=p_id;
  if result is not null then return result; end if;
  select * into signer from public.profiles where id=entry.created_by;
  if signer.signature_path='' then raise exception 'Cadastre a assinatura do responsável pelo lançamento.'; end if;
  select jsonb_build_object('id',entry.id,'receipt_number',entry.receipt_number,'member_name',m.name,'congregation_name',c.name,
    'date',entry.date,'amount_cents',entry.amount_cents,'treasurer_name',signer.name,'signature_path',signer.signature_path,'issued_at',now())
    into result from public.members m,public.congregations c where m.id=entry.member_id and c.id=entry.congregation_id;
  insert into public.receipts(entry_id,congregation_id,snapshot) values(entry.id,entry.congregation_id,result);
  return result;
end $$;

-- Grouping in Postgres avoids truncating totals at the Data API row limit.
create function public.financial_report(p_from date,p_to date,p_congregation_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if public.current_role() is null then raise exception 'Acesso não autorizado.'; end if;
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

revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.current_role(),public.can_access(uuid),public.is_admin() to authenticated;
grant execute on function public.bootstrap_church(text,text),public.create_entry(text,uuid,uuid,uuid,bigint,date,text,text),public.void_entry(uuid,text),public.set_my_signature(text),public.issue_receipt(uuid),public.financial_report(date,date,uuid) to authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
