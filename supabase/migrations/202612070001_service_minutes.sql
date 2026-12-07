-- Private minutes record actual participation, independently of the planned roster.
create table public.service_minutes(
 event_id uuid primary key references public.church_events(id),version integer not null check(version>0),
 context jsonb not null, status text not null check(status in ('rascunho','finalizada')),notes text not null default '' check(length(notes)<=10000),
 items jsonb not null check(jsonb_typeof(items)='array'),updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),finalized_at timestamptz
);
create table public.service_minutes_history(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.church_events(id),
 version integer not null,context jsonb not null,status text not null,notes text not null,items jsonb not null,
 actor_id uuid not null references public.profiles(id),actor_name text not null,reason text not null default '',
 recorded_at timestamptz not null default now(),unique(event_id,version)
);
create function private.minutes_access(p_event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.church_events e where e.id=p_event and public.current_role() in ('admin','secretaria','dirigente') and public.can_access(e.congregation_id))
$$;
create function public.minutes_access(p_event uuid) returns boolean language sql stable security invoker set search_path='' as $$select private.minutes_access(p_event)$$;
alter table public.service_minutes enable row level security;
alter table public.service_minutes_history enable row level security;
create policy minutes_read on public.service_minutes for select to authenticated using(public.minutes_access(event_id));
create policy minutes_history_read on public.service_minutes_history for select to authenticated using(public.minutes_access(event_id));
revoke all on public.service_minutes,public.service_minutes_history from public,anon,authenticated;
grant select on public.service_minutes,public.service_minutes_history to authenticated;
create trigger minutes_audit after insert or update on public.service_minutes for each row execute function public.track_change();

create function private.minutes_events(p_from date,p_to date) returns table(id uuid,congregation_id uuid,title text,starts_at timestamptz,ends_at timestamptz,location text,status text,minutes_status text) language sql stable security definer set search_path='' as $$
 select e.id,e.congregation_id,e.title,e.starts_at,e.ends_at,e.location,e.status,m.status
 from public.church_events e left join public.service_minutes m on m.event_id=e.id
 where private.minutes_access(e.id) and (e.starts_at at time zone 'America/Sao_Paulo')::date between p_from and p_to order by e.starts_at desc,e.id
$$;
create function private.save_service_minutes(p_event uuid,p_version integer,p_notes text,p_items jsonb,p_finalize boolean default false) returns integer language plpgsql security definer set search_path='' as $$
declare old public.service_minutes;e public.church_events;item jsonb;normalized jsonb:='[]';participant text;mid uuid;ids uuid[]:='{}';iid uuid;v integer; previous jsonb;ctx jsonb;
begin
 select * into e from public.church_events where id=p_event for update;
 if not found or not private.minutes_access(p_event) then raise exception 'Culto indisponível para seu perfil.';end if;
 if e.status='cancelled' then raise exception 'Reative o culto antes de registrar a ata.';end if;
 select * into old from public.service_minutes where event_id=p_event;
 if coalesce(old.version,0) is distinct from p_version then raise exception 'A ata foi alterada por outra pessoa. Atualize antes de salvar.';end if;
 if old.status='finalizada' then raise exception 'Reabra a ata com um motivo antes de alterar.';end if;
 if p_finalize is null or p_notes is null or length(p_notes)>10000 or p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Informe os dados válidos da ata.';end if;
 if jsonb_array_length(p_items)>300 or (p_finalize and jsonb_array_length(p_items)=0) then raise exception 'A ata finalizada precisa ter participações; limite de 300 registros por ata.';end if;
 if p_finalize and e.starts_at>now() then raise exception 'Um culto futuro pode ter rascunho, mas não uma ata finalizada.';end if;
 for item in select value from jsonb_array_elements(p_items) loop
  iid:=(item->>'id')::uuid;
  if iid is null or iid=any(ids) or coalesce(item->>'kind','') not in ('harpa','louvor','leitura','pregacao','ofertas','fala','oracao','testemunho','avisos','outro') then raise exception 'Participação inválida ou repetida.';end if;
  ids:=array_append(ids,iid);mid:=nullif(item->>'member_id','')::uuid;
  if mid is not null then
   select value into previous from jsonb_array_elements(coalesce(old.items,'[]')) where value->>'id'=iid::text and value->>'member_id'=mid::text;
   if found then participant:=previous->>'name';else
   select name into participant from public.members where id=mid and public.can_access(congregation_id);
   if not found then raise exception 'Membro fora da sua abrangência. Use convidado quando necessário.';end if;end if;
  else participant:=trim(coalesce(item->>'name',''));end if;
  if length(participant) not between 1 and 200 then raise exception 'Informe o membro ou nome do convidado.';end if;
  if length(coalesce(item->>'harp_number',''))>100 or length(coalesce(item->>'title',''))>200 or length(coalesce(item->>'book',''))>80 or length(coalesce(item->>'chapter',''))>80 or length(coalesce(item->>'verses',''))>120 or length(coalesce(item->>'notes',''))>2000 then raise exception 'Uma participação excede o tamanho permitido.';end if;
  if coalesce(item->>'kind','')='harpa' and trim(coalesce(item->>'harp_number',''))='' then raise exception 'Informe o número do hino da Harpa.';end if;
  if trim(coalesce(item->>'chapter',''))<>'' and trim(coalesce(item->>'book',''))='' or trim(coalesce(item->>'verses',''))<>'' and trim(coalesce(item->>'chapter',''))='' then raise exception 'Informe livro e capítulo da referência bíblica.';end if;
  if coalesce(item->>'time','')<>'' and (item->>'time')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Horário inválido: use HH:MM.';end if;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('id',iid,'kind',item->>'kind','member_id',mid,'name',participant,'harp_number',coalesce(item->>'harp_number',''),'title',coalesce(item->>'title',''),'book',coalesce(item->>'book',''),'chapter',coalesce(item->>'chapter',''),'verses',coalesce(item->>'verses',''),'time',coalesce(item->>'time',''),'notes',coalesce(item->>'notes','')));
 end loop;
 v:=coalesce(old.version,0)+1;
 ctx:=jsonb_build_object('title',e.title,'starts_at',e.starts_at,'ends_at',e.ends_at,'location',e.location,'congregation_name',(select name from public.congregations where id=e.congregation_id));
 insert into public.service_minutes(event_id,version,context,status,notes,items,updated_by,finalized_at) values(p_event,v,ctx,case when p_finalize then 'finalizada' else 'rascunho' end,p_notes,normalized,auth.uid(),case when p_finalize then now() end)
 on conflict(event_id) do update set version=excluded.version,context=excluded.context,status=excluded.status,notes=excluded.notes,items=excluded.items,updated_by=excluded.updated_by,updated_at=now(),finalized_at=excluded.finalized_at;
 insert into public.service_minutes_history(event_id,version,context,status,notes,items,actor_id,actor_name) select event_id,version,context,status,notes,items,auth.uid(),(select name from public.profiles where id=auth.uid()) from public.service_minutes where event_id=p_event;
 return v;
end$$;
create function private.reopen_service_minutes(p_event uuid,p_version integer,p_reason text) returns integer language plpgsql security definer set search_path='' as $$
declare m public.service_minutes;
begin
 perform 1 from public.church_events where id=p_event for update;
 if not private.minutes_access(p_event) then raise exception 'Ata indisponível para seu perfil.';end if;
 select * into m from public.service_minutes where event_id=p_event;
 if not found or m.status<>'finalizada' or m.version is distinct from p_version then raise exception 'Atualize a ata finalizada antes de reabrir.';end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Informe o motivo da reabertura.';end if;
 update public.service_minutes set version=version+1,status='rascunho',updated_by=auth.uid(),updated_at=now(),finalized_at=null where event_id=p_event returning * into m;
 insert into public.service_minutes_history(event_id,version,context,status,notes,items,actor_id,actor_name,reason) values(m.event_id,m.version,m.context,m.status,m.notes,m.items,auth.uid(),(select name from public.profiles where id=auth.uid()),trim(p_reason));
 return m.version;
end$$;
create function public.minutes_events(p_from date,p_to date) returns table(id uuid,congregation_id uuid,title text,starts_at timestamptz,ends_at timestamptz,location text,status text,minutes_status text) language sql stable security invoker set search_path='' as $$select * from private.minutes_events(p_from,p_to)$$;
create function public.save_service_minutes(p_event uuid,p_version integer,p_notes text,p_items jsonb,p_finalize boolean default false) returns integer language sql security invoker set search_path='' as $$select private.save_service_minutes(p_event,p_version,p_notes,p_items,p_finalize)$$;
create function public.reopen_service_minutes(p_event uuid,p_version integer,p_reason text) returns integer language sql security invoker set search_path='' as $$select private.reopen_service_minutes(p_event,p_version,p_reason)$$;
revoke execute on function private.minutes_access(uuid),public.minutes_access(uuid),private.minutes_events(date,date),public.minutes_events(date,date),private.save_service_minutes(uuid,integer,text,jsonb,boolean),public.save_service_minutes(uuid,integer,text,jsonb,boolean),private.reopen_service_minutes(uuid,integer,text),public.reopen_service_minutes(uuid,integer,text) from public,anon;
grant execute on function private.minutes_access(uuid),public.minutes_access(uuid),private.minutes_events(date,date),public.minutes_events(date,date),private.save_service_minutes(uuid,integer,text,jsonb,boolean),public.save_service_minutes(uuid,integer,text,jsonb,boolean),private.reopen_service_minutes(uuid,integer,text),public.reopen_service_minutes(uuid,integer,text) to authenticated;
