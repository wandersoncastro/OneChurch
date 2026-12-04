-- Only changes to an explicitly public event may create public notifications.
create table public.public_notifications (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.public_agenda_entries(id) on delete cascade,
  congregation_id uuid not null, congregation_name text not null,
  kind text not null check(kind in ('new_event','event_changed','event_cancelled')),
  title text not null, body text not null, created_at timestamptz not null default now()
);
create index notification_congregation_date on public.public_notifications(congregation_id,created_at desc);
alter table public.public_notifications enable row level security;
revoke all on public.public_notifications from public,anon,authenticated;
grant select on public.public_notifications to anon,authenticated;
create policy public_notifications_read on public.public_notifications for select to anon,authenticated using(true);

create table public.push_devices (
  id uuid primary key, secret_hash text not null, token text unique,
  active boolean not null default true, created_at timestamptz not null default now(), last_seen_at timestamptz not null default now()
);
create table public.push_subscriptions (
  device_id uuid not null references public.push_devices(id) on delete cascade,
  congregation_id uuid not null references public.congregations(id), primary key(device_id,congregation_id)
);
create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(), notification_id uuid not null references public.public_notifications(id) on delete cascade,
  device_id uuid not null references public.push_devices(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','processing','accepted','delivered','failed','cancelled')),
  attempts integer not null default 0, next_attempt_at timestamptz not null default now(), lease_id uuid,
  ticket_id text, accepted_at timestamptz, receipt_checked_at timestamptz, error_code text,
  unique(notification_id,device_id)
);
create index deliveries_pending on public.push_deliveries(status,next_attempt_at);
alter table public.push_devices enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries enable row level security;
revoke all on public.push_devices,public.push_subscriptions,public.push_deliveries from public,anon,authenticated;

create function private.register_push_device(p_id uuid,p_secret text,p_token text,p_congregations uuid[],p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare existing public.push_devices; hashed text;
begin
  if p_id is null or p_secret is null or p_secret !~ '^[a-fA-F0-9]{64,128}$' or p_active is null or cardinality(p_congregations)>100 then raise exception 'Vínculo de aparelho inválido.'; end if;
  hashed:=encode(sha256(convert_to(p_secret,'UTF8')),'hex');
  -- Serialize first registration too; an existing device cannot be taken over.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  select * into existing from public.push_devices where id=p_id for update;
  if found and existing.secret_hash<>hashed then raise exception 'Vínculo de aparelho inválido.'; end if;
  if p_active and (p_token is null or length(p_token)>200 or p_token !~ '^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]+\]$') then raise exception 'Token de notificações inválido.'; end if;
  if exists(select 1 from unnest(coalesce(p_congregations,'{}'::uuid[])) c where not exists(select 1 from public.congregations where id=c)) then raise exception 'Congregação inválida.'; end if;
  insert into public.push_devices(id,secret_hash,token,active) values(p_id,hashed,p_token,p_active)
  on conflict(id) do update set token=coalesce(excluded.token,push_devices.token),active=excluded.active,last_seen_at=now();
  delete from public.push_subscriptions where device_id=p_id;
  if p_active then insert into public.push_subscriptions(device_id,congregation_id) select p_id,c from (select distinct unnest(coalesce(p_congregations,'{}'::uuid[])) c) s; end if;
  update public.push_deliveries j set status='cancelled' where j.device_id=p_id and j.status in ('pending','processing') and
    (not p_active or not exists(select 1 from public.push_subscriptions s join public.public_notifications n on n.congregation_id=s.congregation_id where n.id=j.notification_id and s.device_id=p_id));
end $$;

create function private.event_notification_trigger() returns trigger language plpgsql security definer set search_path='' as $$
declare notification uuid; kind text; prefix text;
begin
  if tg_op='UPDATE' and row(new.title,new.description,new.starts_at,new.ends_at,new.location,new.status) is not distinct from row(old.title,old.description,old.starts_at,old.ends_at,old.location,old.status) then return new; end if;
  -- Historical corrections do not wake up followers for already finished events.
  if new.ends_at<now() then return new; end if;
  kind:=case when new.status='cancelled' then 'event_cancelled' when tg_op='INSERT' then 'new_event' else 'event_changed' end;
  prefix:=case kind when 'event_cancelled' then 'Compromisso cancelado. ' when 'new_event' then 'Novo compromisso. ' else 'Agenda atualizada. ' end;
  insert into public.public_notifications(event_id,congregation_id,congregation_name,kind,title,body)
    values(new.id,new.congregation_id,new.congregation_name,kind,new.title,prefix||new.congregation_name||' · '||to_char(new.starts_at at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI')||case when new.location<>'' then ' · '||new.location else '' end) returning id into notification;
  insert into public.push_deliveries(notification_id,device_id)
    select notification,d.id from public.push_devices d join public.push_subscriptions s on s.device_id=d.id
    where s.congregation_id=new.congregation_id and d.active and d.token is not null and d.last_seen_at>now()-interval '180 days';
  return new;
end $$;
create trigger create_event_notification after insert or update on public.public_agenda_entries for each row execute function private.event_notification_trigger();

create function private.claim_push_deliveries() returns table(id uuid,lease_id uuid,token text,title text,body text,event_id uuid,congregation_id uuid) language sql security definer set search_path='' as $$
  with expired as (
    update public.push_deliveries set status='failed',error_code='DeliveryExpired'
    where (status in ('pending','processing') and attempts>=5 and next_attempt_at<=now())
       or (status='accepted' and accepted_at<now()-interval '24 hours') returning id
  ), candidates as (
    select j.id from public.push_deliveries j join public.push_devices d on d.id=j.device_id
    where d.active and d.last_seen_at>now()-interval '180 days' and j.attempts<5 and j.next_attempt_at<=now() and j.status in ('pending','processing')
    order by j.next_attempt_at,j.id limit 50 for update of j skip locked
  ), claimed as (
    update public.push_deliveries j set status='processing',attempts=attempts+1,lease_id=gen_random_uuid(),next_attempt_at=now()+interval '5 minutes'
    where j.id in(select id from candidates) returning j.*
  ) select j.id,j.lease_id,d.token,n.title,n.body,n.event_id,n.congregation_id from claimed j join public.push_devices d on d.id=j.device_id join public.public_notifications n on n.id=j.notification_id
$$;
create function private.finish_push_delivery(p_id uuid,p_lease uuid,p_result text,p_ticket text,p_error text) returns boolean language plpgsql security definer set search_path='' as $$
declare j public.push_deliveries;
begin
  select * into j from public.push_deliveries where id=p_id and lease_id=p_lease and status='processing' for update;
  if not found then return false; end if;
  if p_result='accepted' then
    if p_ticket is null or length(p_ticket)=0 or length(p_ticket)>200 then raise exception 'Ticket inválido.'; end if;
    update public.push_deliveries set status='accepted',ticket_id=left(p_ticket,200),accepted_at=now(),error_code=null where id=p_id;
  elsif p_result='invalid' then
    update public.push_devices set active=false where id=j.device_id;
    update public.push_deliveries set status='failed',error_code='DeviceNotRegistered' where device_id=j.device_id and status in ('pending','processing');
  elsif p_result='retry' then
    update public.push_deliveries set status=case when attempts>=5 then 'failed' else 'pending' end,next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,attempts))::integer),error_code=left(coalesce(p_error,'TransientError'),120) where id=p_id;
  else raise exception 'Resultado de envio inválido.'; end if;
  return true;
end $$;
create function private.pending_push_receipts() returns table(id uuid,ticket_id text) language sql security definer set search_path='' as $$
  select id,ticket_id from public.push_deliveries where status='accepted' and ticket_id is not null and accepted_at<now()-interval '15 minutes' and accepted_at>now()-interval '24 hours' and (receipt_checked_at is null or receipt_checked_at<now()-interval '15 minutes') order by accepted_at limit 100
$$;
create function private.finish_push_receipt(p_id uuid,p_ticket text,p_status text,p_error text) returns void language plpgsql security definer set search_path='' as $$
declare device uuid;
begin
  select device_id into device from public.push_deliveries where id=p_id and ticket_id=p_ticket and status='accepted' for update;
  if not found then return; end if;
  update public.push_deliveries set status=case when p_status='ok' then 'delivered' when p_status='error' then 'failed' else 'accepted' end,receipt_checked_at=now(),error_code=left(p_error,120) where id=p_id;
  if p_error='DeviceNotRegistered' then
    update public.push_devices set active=false where id=device;
    update public.push_deliveries set status='cancelled',error_code='DeviceNotRegistered' where device_id=device and status in ('pending','processing');
  end if;
end $$;

create function public.register_push_device(p_id uuid,p_secret text,p_token text,p_congregations uuid[],p_active boolean) returns void language sql security invoker set search_path='' as $$select private.register_push_device(p_id,p_secret,p_token,p_congregations,p_active)$$;
create function public.claim_push_deliveries() returns table(id uuid,lease_id uuid,token text,title text,body text,event_id uuid,congregation_id uuid) language sql security invoker set search_path='' as $$select * from private.claim_push_deliveries()$$;
create function public.finish_push_delivery(p_id uuid,p_lease uuid,p_result text,p_ticket text,p_error text) returns boolean language sql security invoker set search_path='' as $$select private.finish_push_delivery(p_id,p_lease,p_result,p_ticket,p_error)$$;
create function public.pending_push_receipts() returns table(id uuid,ticket_id text) language sql security invoker set search_path='' as $$select * from private.pending_push_receipts()$$;
create function public.finish_push_receipt(p_id uuid,p_ticket text,p_status text,p_error text) returns void language sql security invoker set search_path='' as $$select private.finish_push_receipt(p_id,p_ticket,p_status,p_error)$$;
revoke execute on all functions in schema private from public,anon;
revoke execute on function public.register_push_device(uuid,text,text,uuid[],boolean),public.claim_push_deliveries(),public.finish_push_delivery(uuid,uuid,text,text,text),public.pending_push_receipts(),public.finish_push_receipt(uuid,text,text,text) from public,anon,authenticated;
grant execute on function private.register_push_device(uuid,text,text,uuid[],boolean),private.claim_push_deliveries(),private.finish_push_delivery(uuid,uuid,text,text,text),private.pending_push_receipts(),private.finish_push_receipt(uuid,text,text,text) to service_role;
grant execute on function public.register_push_device(uuid,text,text,uuid[],boolean),public.claim_push_deliveries(),public.finish_push_delivery(uuid,uuid,text,text,text),public.pending_push_receipts(),public.finish_push_receipt(uuid,text,text,text) to service_role;
