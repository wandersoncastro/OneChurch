insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('expense-receipts','expense-receipts',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf']) on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
create table public.expense_receipts(
 entry_id uuid primary key references public.entries(id),path text not null unique,
 filename text not null check(length(filename) between 1 and 200),mime text not null check(mime in ('image/png','image/jpeg','image/webp','application/pdf')),
 size_bytes bigint not null check(size_bytes between 1 and 10485760),created_by uuid not null references public.profiles(id),created_at timestamptz not null default now()
);
create table public.expense_create_requests(request_id uuid primary key,created_by uuid not null references public.profiles(id),entry_id uuid not null unique references public.entries(id),payload jsonb not null,file_data jsonb);
alter table public.expense_receipts enable row level security;
alter table public.expense_create_requests enable row level security;
revoke all on public.expense_receipts,public.expense_create_requests from public,anon,authenticated;
grant select on public.expense_receipts to authenticated;
create trigger expense_receipt_audit after insert on public.expense_receipts for each row execute function public.track_change();

create function private.expense_access(p_entry uuid,p_write boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.entries e where e.id=p_entry and e.kind='despesa' and (
  (public.current_role() in ('admin','tesoureiro','dirigente','consulta') and public.can_access(e.congregation_id) and (not p_write or public.current_role() in ('admin','tesoureiro'))) or
  (e.department_id is not null and private.department_access(e.department_id,p_write,true))))
$$;
create function public.expense_access(p_entry uuid,p_write boolean default false) returns boolean language sql stable security invoker set search_path='' as $$select private.expense_access(p_entry,p_write)$$;
create policy expense_receipts_read on public.expense_receipts for select to authenticated using(public.expense_access(entry_id));
create function private.expense_file_allowed(p_path text,p_write boolean default false) returns boolean language plpgsql stable security definer set search_path='' as $$
declare attached uuid;r text:=public.current_role();
begin
 if r is null then return false;end if;
 select entry_id into attached from public.expense_receipts where path=p_path;
 if found then return not p_write and private.expense_access(attached,false);end if;
 return split_part(p_path,'/',1)=auth.uid()::text and p_path~'^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|webp)$' and (
  r in ('admin','tesoureiro') or (r='departamento' and exists(select 1 from public.departments d where private.department_access(d.id,true,true))));
end$$;
create function public.expense_file_allowed(p_path text,p_write boolean default false) returns boolean language sql stable security invoker set search_path='' as $$select private.expense_file_allowed(p_path,p_write)$$;
create policy expense_files_read on storage.objects for select to authenticated using(bucket_id='expense-receipts' and public.expense_file_allowed(name,false));
create policy expense_files_insert on storage.objects for insert to authenticated with check(bucket_id='expense-receipts' and public.expense_file_allowed(name,true));
create policy expense_staging_delete on storage.objects for delete to authenticated using(bucket_id='expense-receipts' and public.expense_file_allowed(name,true));

create function private.expense_month_open(p_date date) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.accounting_periods) or exists(select 1 from public.accounting_periods where month=date_trunc('month',p_date)::date and status='aberto')
$$;
create function private.attach_expense_receipt(p_entry uuid,p_file jsonb) returns void language plpgsql security definer set search_path='' as $$
declare e public.entries;existing public.expense_receipts;p text;mime text;filename text;size bigint;
begin
 perform pg_advisory_xact_lock(702619701);
 if not private.expense_access(p_entry,true) then raise exception 'Seu perfil não permite anexar a esta despesa.';end if;
 select * into e from public.entries where id=p_entry;
 p:=p_file->>'path';mime:=p_file->>'mime';filename:=p_file->>'name';size:=(p_file->>'size')::bigint;
 select * into existing from public.expense_receipts where entry_id=p_entry;
 if found then
  if existing.path=p and existing.filename=filename and existing.mime=mime and existing.size_bytes=size then return;end if;
  raise exception 'Esta despesa já possui comprovante. O arquivo original é preservado.';
 end if;
 if e.voided_at is not null then raise exception 'Não é possível anexar a uma despesa estornada.';end if;
 if not private.expense_month_open(e.date) then raise exception 'O mês da despesa está fechado ou não foi aberto. Solicite a reabertura para anexar.';end if;
 if p_file is null or not coalesce(private.expense_file_allowed(p,true),false) or not exists(select 1 from storage.objects where bucket_id='expense-receipts' and name=p) then raise exception 'Envie um arquivo próprio e válido antes de anexar.';end if;
 insert into public.expense_receipts(entry_id,path,filename,mime,size_bytes,created_by) values(p_entry,p,filename,mime,size,auth.uid());
end$$;
create function private.create_expense_with_receipt(p_request uuid,p_data jsonb,p_file jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare previous public.expense_create_requests;result uuid;c uuid;d uuid;project uuid;
begin
 if p_request is null then raise exception 'Identificador da despesa obrigatório.';end if;
 perform pg_advisory_xact_lock(hashtextextended('expense:'||p_request::text,0));
 c:=(p_data->>'congregation_id')::uuid;d:=nullif(p_data->>'department_id','')::uuid;project:=nullif(p_data->>'project_id','')::uuid;
 if not coalesce((public.current_role() in ('admin','tesoureiro') and public.can_access(c)) or (d is not null and private.department_access(d,true,true)),false) then raise exception 'Seu perfil não permite lançar esta despesa.';end if;
 select * into previous from public.expense_create_requests where request_id=p_request;
 if found then
  if previous.created_by=auth.uid() and previous.payload=p_data and previous.file_data is not distinct from p_file then return previous.entry_id;end if;
  raise exception 'Identificador já utilizado. Confira se a despesa foi salva antes de tentar novamente.';
 end if;
 if project is not null then
  if not exists(select 1 from public.department_projects where id=project and department_id=d) then raise exception 'Projeto e departamento incompatíveis.';end if;
  result:=private.create_project_entry(project,'despesa',c,(p_data->>'expense_type_id')::uuid,(p_data->>'amount')::bigint,(p_data->>'date')::date,p_data->>'description',p_data->>'method',p_request);
 elsif d is not null then result:=private.create_department_entry(d,'despesa',c,(p_data->>'expense_type_id')::uuid,(p_data->>'amount')::bigint,(p_data->>'date')::date,p_data->>'description',p_data->>'method');
 else result:=private.create_entry('despesa',c,null,(p_data->>'expense_type_id')::uuid,(p_data->>'amount')::bigint,(p_data->>'date')::date,p_data->>'description',p_data->>'method');end if;
 if p_file is not null then perform private.attach_expense_receipt(result,p_file);end if;
 insert into public.expense_create_requests(request_id,created_by,entry_id,payload,file_data) values(p_request,auth.uid(),result,p_data,p_file);return result;
end$$;
create function private.expense_receipt_info(p_entry uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;e public.entries;attachment public.expense_receipts;
begin
 if not private.expense_access(p_entry,false) then raise exception 'Comprovante indisponível para seu perfil.';end if;
 select * into e from public.entries where id=p_entry;select * into attachment from public.expense_receipts where entry_id=p_entry;
 return jsonb_build_object('attachment',case when attachment.entry_id is not null then to_jsonb(attachment) end,'can_attach',attachment.entry_id is null and e.voided_at is null and private.expense_access(p_entry,true) and private.expense_month_open(e.date));
end$$;
create function public.attach_expense_receipt(p_entry uuid,p_file jsonb) returns void language sql security invoker set search_path='' as $$select private.attach_expense_receipt(p_entry,p_file)$$;
create function public.create_expense_with_receipt(p_request uuid,p_data jsonb,p_file jsonb default null) returns uuid language sql security invoker set search_path='' as $$select private.create_expense_with_receipt(p_request,p_data,p_file)$$;
create function public.expense_receipt_info(p_entry uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.expense_receipt_info(p_entry)$$;
revoke execute on function private.expense_access(uuid,boolean),public.expense_access(uuid,boolean),private.expense_file_allowed(text,boolean),public.expense_file_allowed(text,boolean),private.expense_month_open(date),private.attach_expense_receipt(uuid,jsonb),public.attach_expense_receipt(uuid,jsonb),private.create_expense_with_receipt(uuid,jsonb,jsonb),public.create_expense_with_receipt(uuid,jsonb,jsonb),private.expense_receipt_info(uuid),public.expense_receipt_info(uuid) from public,anon;
grant execute on function private.expense_access(uuid,boolean),public.expense_access(uuid,boolean),private.expense_file_allowed(text,boolean),public.expense_file_allowed(text,boolean),private.attach_expense_receipt(uuid,jsonb),public.attach_expense_receipt(uuid,jsonb),private.create_expense_with_receipt(uuid,jsonb,jsonb),public.create_expense_with_receipt(uuid,jsonb,jsonb),private.expense_receipt_info(uuid),public.expense_receipt_info(uuid) to authenticated;
