-- Count each actual participation once, from the latest finalized minute only.
create function private.participation_report(p_from date,p_to date,p_congregation uuid,p_kinds text[],p_active boolean,p_search text,p_offset integer,p_limit integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if coalesce(public.current_role(),'') not in ('admin','secretaria','dirigente') then raise exception 'Relatório de oportunidades não autorizado.';end if;
 if p_from is null or p_to is null or p_from>p_to or p_to>(now() at time zone 'America/Sao_Paulo')::date or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 200 or length(coalesce(p_search,''))>200 then raise exception 'Informe período e paginação válidos, sem datas futuras.';end if;
 if p_congregation is not null and not public.can_access(p_congregation) then raise exception 'Acesso restrito à sua congregação.';end if;
 if p_kinds is not null and (cardinality(p_kinds)=0 or exists(select 1 from unnest(p_kinds) k where k is null or k not in ('harpa','louvor','leitura','pregacao','ofertas','fala','oracao','testemunho','avisos','outro'))) then raise exception 'Selecione um tipo de participação válido.';end if;
 with documents as materialized(
  select m.event_id,m.status,m.items,(coalesce(nullif(m.context->>'starts_at','')::timestamptz,e.starts_at) at time zone 'America/Sao_Paulo')::date service_date
  from public.service_minutes m join public.church_events e on e.id=m.event_id
  where private.minutes_access(e.id) and e.status<>'cancelled' and (p_congregation is null or e.congregation_id=p_congregation)
 ), opportunities as materialized(
  select d.event_id,d.service_date,(i.value->>'member_id')::uuid member_id
  from documents d cross join lateral jsonb_array_elements(d.items) i
  where d.status='finalizada' and d.service_date<=p_to and i.value->>'member_id' is not null and (p_kinds is null or i.value->>'kind'=any(p_kinds))
 ), records as(
  select m.id,m.name,m.position,m.active,m.congregation_id,c.name congregation_name,max(o.service_date) last_date,
   (p_to-max(o.service_date))::integer days_since,
   count(o.member_id) filter(where o.service_date>=p_from) opportunities,
   count(distinct o.event_id) filter(where o.service_date>=p_from) services
  from public.members m join public.congregations c on c.id=m.congregation_id left join opportunities o on o.member_id=m.id
  where public.can_access(m.congregation_id) and (p_congregation is null or m.congregation_id=p_congregation)
   and (p_active is null or m.active=p_active) and (coalesce(trim(p_search),'')='' or strpos(lower(m.name),lower(trim(p_search)))>0)
  group by m.id,c.name
 ), page as(select * from records order by last_date asc nulls first,opportunities,name,id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from records),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by last_date asc nulls first,opportunities,name,id) from page p),'[]'::jsonb),
  'coverage_since',(select min(service_date) from documents where status='finalizada' and service_date<=p_to),
  'finalized_services',(select count(*) from documents where status='finalizada' and service_date between p_from and p_to),
  'draft_services',(select count(*) from documents where status='rascunho' and service_date between p_from and p_to)) into result;
 return result;
end$$;
create function public.participation_report(p_from date,p_to date,p_congregation uuid default null,p_kinds text[] default null,p_active boolean default true,p_search text default '',p_offset integer default 0,p_limit integer default 100) returns jsonb language sql stable security invoker set search_path='' as $$select private.participation_report(p_from,p_to,p_congregation,p_kinds,p_active,p_search,p_offset,p_limit)$$;
revoke execute on function private.participation_report(date,date,uuid,text[],boolean,text,integer,integer),public.participation_report(date,date,uuid,text[],boolean,text,integer,integer) from public,anon;
grant execute on function private.participation_report(date,date,uuid,text[],boolean,text,integer,integer),public.participation_report(date,date,uuid,text[],boolean,text,integer,integer) to authenticated;
