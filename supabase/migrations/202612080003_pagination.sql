-- Name normalization applies to existing and future registrations, not immutable snapshots.
create function private.uppercase_names() returns trigger language plpgsql set search_path='' as $$
declare doc jsonb:=to_jsonb(new);k text;
begin
 foreach k in array tg_argv loop doc:=jsonb_set(doc,array[k],to_jsonb(upper(coalesce(doc->>k,''))));end loop;
 new:=jsonb_populate_record(new,doc);return new;
end$$;
create trigger uppercase_member_names before insert or update on public.members for each row execute function private.uppercase_names('name','father','mother');
create trigger uppercase_profile_names before insert or update on public.profiles for each row execute function private.uppercase_names('name');
create trigger uppercase_congregation_names before insert or update on public.congregations for each row execute function private.uppercase_names('name','leader');
create trigger uppercase_department_names before insert or update on public.departments for each row execute function private.uppercase_names('name');
create trigger uppercase_project_names before insert or update on public.department_projects for each row execute function private.uppercase_names('name');
create trigger uppercase_pastor_names before insert or update on public.document_settings for each row execute function private.uppercase_names('pastor_name');
update public.members set name=upper(name),father=upper(father),mother=upper(mother) where name<>upper(name) or father<>upper(father) or mother<>upper(mother);
update public.profiles set name=upper(name) where name<>upper(name);
update public.congregations set name=upper(name),leader=upper(leader) where name<>upper(name) or leader<>upper(leader);
update public.departments set name=upper(name) where name<>upper(name);
update public.department_projects set name=upper(name) where name<>upper(name);
update public.document_settings set pastor_name=upper(pastor_name) where pastor_name<>upper(pastor_name);
create trigger uppercase_expense_names before insert or update on public.expense_types for each row execute function private.uppercase_names('name');
create trigger uppercase_pledge_names before insert or update on public.project_pledges for each row execute function private.uppercase_names('participant');
update public.expense_types set name=upper(name) where name<>upper(name);
update public.project_pledges set participant=upper(participant) where participant<>upper(participant);
create index members_name_page on public.members(name,id);
create index entries_date_page on public.entries(date desc,id);

-- Restricted directory projection: department accounts never get private member fields.
create function private.member_candidates() returns table(id uuid,name text,congregation_id uuid,"position" text,active boolean)
language sql stable security definer set search_path='' as $$
 select m.id,m.name,m.congregation_id,m.position,m.active from public.members m where public.current_role() is not null and (
 public.can_access(m.congregation_id) or
 (public.current_role()='departamento' and exists(select 1 from public.departments d where private.department_access(d.id,true,false) and (d.congregation_id is null or d.congregation_id=m.congregation_id))) or
 exists(select 1 from public.department_memberships dm where dm.member_id=m.id and dm.voided_at is null and private.department_access(dm.department_id)) or
 exists(select 1 from public.leadership_terms t where t.member_id=m.id and t.voided_at is null and t.scope='department' and private.department_access(t.department_id)))
$$;
create function public.member_candidates() returns table(id uuid,name text,congregation_id uuid,"position" text,active boolean)
language sql stable security invoker set search_path='' as $$select * from private.member_candidates()$$;
revoke execute on function public.member_candidates(),private.member_candidates() from public,anon;
grant execute on function public.member_candidates(),private.member_candidates() to authenticated;

create function private.organization_congregations() returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
 select c.id,c.name from public.congregations c where public.current_role() is not null and (public.can_access(c.id) or exists(select 1 from public.departments d where private.department_access(d.id) and (d.congregation_id is null or d.congregation_id=c.id)))
$$;
create function public.organization_congregations() returns table(id uuid,name text) language sql stable security invoker set search_path='' as $$select * from private.organization_congregations()$$;
revoke execute on function public.organization_congregations(),private.organization_congregations() from public,anon;
grant execute on function public.organization_congregations(),private.organization_congregations() to authenticated;

-- Fixed query allowlist. Dynamic SQL only interpolates trusted query templates;
-- filters, offsets and limits are bound values. Invoker preserves every table's RLS.
create function public.list_page(p_kind text,p_filter jsonb default '{}',p_offset integer default 0,p_limit integer default 25) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare q text;conditions text:='true';ordering text:='id';result jsonb;
begin
 if p_offset is null or p_limit is null or p_filter is null or p_offset<0 or p_limit not between 1 and 50 or jsonb_typeof(p_filter)<>'object' then raise exception 'Paginação inválida.';end if;
 if p_kind not in ('public_events','public_notices','public_congregations') then
  if public.current_role() is null then raise exception 'Entre para consultar esta listagem.';end if;
 end if;
 case p_kind
 when 'members' then q:='select m.*,c.name congregation_name from public.members m join public.congregations c on c.id=m.congregation_id';ordering:='name,id';
 when 'member_options' then q:='select * from public.member_candidates()';ordering:='name,id';
 when 'congregations' then if public.current_role()='departamento' then q:='select * from public.organization_congregations()';else q:='select c.*,(select count(*) from public.members m where m.congregation_id=c.id and m.active) active_members from public.congregations c';end if;ordering:='name,id';
 when 'profiles' then q:='select * from public.profiles';ordering:='name,id';
 when 'audit' then q:='select a.*,p.name user_name from public.audit a left join public.profiles p on p.id=a.user_id';ordering:='created_at desc,id desc';
 when 'expense_types' then q:='select * from public.expense_types';ordering:='name,id';
 when 'departments' then q:='select d.*,public.department_access(d.id,true,false) can_manage,public.department_access(d.id,false,true) can_finance,public.department_access(d.id,true,true) can_post_finance from public.departments d';ordering:='name,id';
 when 'entries' then
  q:='select e.*,m.name member_name,c.name congregation_name,d.name department_name,t.name expense_type_name from public.entries e left join public.members m on m.id=e.member_id join public.congregations c on c.id=e.congregation_id left join public.departments d on d.id=e.department_id left join public.expense_types t on t.id=e.expense_type_id';ordering:='date desc,id';
  conditions:='(nullif($1->>''from'','''') is null or x.date>=($1->>''from'')::date) and (nullif($1->>''to'','''') is null or x.date<=($1->>''to'')::date) and (nullif($1->>''kind'','''') is null or x.kind=$1->>''kind'') and (nullif($1->>''department'','''') is null or x.department_id=($1->>''department'')::uuid or x.department_id in(select id from public.departments where parent_id=($1->>''department'')::uuid)) and (nullif($1->>''project'','''') is null or x.project_id=($1->>''project'')::uuid)';
 when 'events' then q:='select e.*,e.starts_at::date date,(select count(*) from public.event_assignments a where a.event_id=e.id and a.role=''portaria'' and a.status<>''absent'') porters_current,(select count(*) from public.event_assignments a where a.event_id=e.id and a.status=''pending'') pending_count from public.church_events e';ordering:='starts_at,id';
 when 'public_events' then q:='select * from public.public_agenda_entries';ordering:='starts_at,id';conditions:='x.ends_at>=now()';
 when 'public_notices' then q:='select * from public.public_notifications';ordering:='created_at desc,id';conditions:='(not ($1 ? ''following'') or x.congregation_id::text in(select jsonb_array_elements_text($1->''following'')))';
 when 'public_congregations' then q:='select distinct congregation_id id,congregation_name name from public.public_agenda_entries union select distinct congregation_id,congregation_name from public.public_notifications';ordering:='name,id';
 when 'assignments' then q:='select a.*,m.name member_name,p.name planned_name from public.event_assignments a left join public.member_candidates() m on m.id=coalesce(a.actual_member_id,a.planned_member_id) left join public.member_candidates() p on p.id=a.planned_member_id';conditions:='x.event_id=($1->>''event'')::uuid';
 when 'assignment_history' then q:='select h.*,m.name member_name,p.name previous_name from public.event_assignment_history h join public.event_assignments a on a.id=h.assignment_id left join public.member_candidates() m on m.id=h.member_id left join public.member_candidates() p on p.id=h.previous_member_id';conditions:='x.assignment_id in(select id from public.event_assignments where event_id=($1->>''event'')::uuid)';ordering:='changed_at desc,id';
 when 'minute_events' then q:='select * from public.minutes_events(($1->>''from'')::date,($1->>''to'')::date)';ordering:='starts_at,id';
 when 'minute_history' then q:='select id,event_id,version,status,actor_name,recorded_at,reason from public.service_minutes_history';conditions:='x.event_id=($1->>''event'')::uuid';ordering:='version desc,id';
 when 'accounting_history' then q:='select * from public.accounting_period_history';ordering:='recorded_at desc,id';
 when 'ministry_history' then q:='select * from public.member_ministry_history';conditions:='x.member_id=($1->>''member'')::uuid';ordering:='effective_date desc,id';
 when 'team' then q:='select t.*,m.name member_name from public.porter_team t left join public.member_candidates() m on m.id=t.member_id';ordering:='joined_at,id';
 when 'unavailability' then q:='select u.*,m.name member_name from public.member_unavailability u left join public.member_candidates() m on m.id=u.member_id';conditions:='x.active and x.ends_at>now()';ordering:='starts_at,id';
 when 'projects' then q:='select p.*,(select coalesce(sum(e.amount_cents) filter(where e.kind<>''despesa''),0) from public.entries e where e.project_id=p.id and e.voided_at is null) income,(select coalesce(sum(e.amount_cents) filter(where e.kind=''despesa''),0) from public.entries e where e.project_id=p.id and e.voided_at is null) expenses from public.department_projects p';conditions:='x.department_id=($1->>''department'')::uuid';ordering:='starts_on desc,id';
 when 'project_events' then q:='select *,title name from public.department_project_events(($1->>''department'')::uuid)';ordering:='date desc,id';
 when 'installments' then q:='select b.*,max(paid_cents) over(partition by pledge_id)=0 can_cancel from public.project_installment_balances(($1->>''project'')::uuid) b';ordering:='pledge_id,number,id';
 when 'memberships' then q:='select dm.*,m.name member_name,m.position,m.active,m.congregation_id from public.department_memberships dm left join public.member_candidates() m on m.id=dm.member_id';conditions:='(x.department_id=($1->>''department'')::uuid or x.department_id in(select id from public.departments where parent_id=($1->>''department'')::uuid))';ordering:='starts_on desc,id';
 when 'leadership' then q:='select t.*,m.name member_name,m.position,m.active from public.leadership_terms t left join public.member_candidates() m on m.id=t.member_id';conditions:='x.scope=$1->>''scope'' and (nullif($1->>''department'','''') is null or x.department_id=($1->>''department'')::uuid)';ordering:='starts_on desc,id';
 else raise exception 'Listagem desconhecida.';
 end case;
 if p_kind in ('members','member_options','entries','events','team','unavailability','leadership','public_events') then conditions:=conditions||' and (nullif($1->>''congregation'','''') is null or x.congregation_id=($1->>''congregation'')::uuid)';end if;
 if p_kind in ('members','member_options') then conditions:=conditions||' and (not ($1 ? ''active'') or x.active=($1->>''active'')::boolean) and (not ($1 ? ''ids'') or x.id::text in(select jsonb_array_elements_text($1->''ids'')))';end if;
 if p_kind in ('memberships','leadership') and coalesce(p_filter->>'history','false')<>'true' then conditions:=conditions||' and x.voided_at is null and x.starts_on<=(now() at time zone ''America/Sao_Paulo'')::date and (x.ends_on is null or x.ends_on>=(now() at time zone ''America/Sao_Paulo'')::date)';end if;
 if p_kind='events' then conditions:=conditions||' and (nullif($1->>''from'','''') is null or x.starts_at>=($1->>''from'')::timestamptz) and (nullif($1->>''to'','''') is null or x.starts_at<($1->>''to'')::timestamptz) and (nullif($1->>''department'','''') is null or x.department_id=($1->>''department'')::uuid or x.department_id in(select id from public.departments where parent_id=($1->>''department'')::uuid))';end if;
 if p_kind='departments' and coalesce(p_filter->>'root','false')='true' then conditions:=conditions||' and x.parent_id is null';end if;
 conditions:=conditions||' and (nullif($1->>''id'','''') is null or x.id::text=$1->>''id'')';
 conditions:=conditions||' and (coalesce($1->>''search'','''')='''' or strpos(lower(to_jsonb(x)::text),lower($1->>''search''))>0)';
 execute 'with filtered as ('||'select * from ('||q||') x where '||conditions||'),page as(select * from filtered order by '||ordering||' limit $2 offset $3) select jsonb_build_object(''total'',(select count(*) from filtered),''rows'',coalesce((select jsonb_agg(to_jsonb(page)) from page),''[]''::jsonb))' into result using p_filter,p_limit,p_offset;
 return result;
end$$;
revoke execute on function public.list_page(text,jsonb,integer,integer) from public;
grant execute on function public.list_page(text,jsonb,integer,integer) to anon,authenticated;

create function public.financial_trend(p_from date,p_to date,p_congregation uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(t) order by t.month),'[]'::jsonb) from (
 select to_char(date,'YYYY-MM') as "month",coalesce(sum(amount_cents) filter(where kind<>'despesa'),0) gross,coalesce(sum(amount_cents) filter(where kind='despesa'),0) expenses
 from public.entries where date between p_from and p_to and voided_at is null and (p_congregation is null or congregation_id=p_congregation) group by 1) t
$$;
revoke execute on function public.financial_trend(date,date,uuid) from public,anon;
grant execute on function public.financial_trend(date,date,uuid) to authenticated;

create function private.ministry_summary(p_member uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.current_role() in ('admin','secretaria','dirigente') and exists(select 1 from public.members where id=p_member and public.can_access(congregation_id)),false) then raise exception 'Membro fora da sua abrangência.';end if;
 return (select jsonb_build_object('position',position,'since_date',private.ministry_since(id,(now() at time zone 'America/Sao_Paulo')::date)) from public.members where id=p_member);
end$$;
create function public.ministry_summary(p_member uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.ministry_summary(p_member)$$;
revoke execute on function private.ministry_summary(uuid),public.ministry_summary(uuid) from public,anon;
grant execute on function private.ministry_summary(uuid),public.ministry_summary(uuid) to authenticated;

create function public.installment_totals(p_project uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('pending',coalesce(sum(amount_cents-paid_cents) filter(where cancelled_at is null),0),'overdue',coalesce(sum(amount_cents-paid_cents) filter(where cancelled_at is null and due_date<(now() at time zone 'America/Sao_Paulo')::date),0)) from public.project_installment_balances(p_project)
$$;
revoke execute on function public.installment_totals(uuid) from public,anon;
grant execute on function public.installment_totals(uuid) to authenticated;

create or replace function private.department_cash_report(p_department uuid,p_from date,p_to date,p_project uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not private.department_access(p_department,false,true) then raise exception 'Caixa indisponível para seu perfil.';end if;
 if p_from is null or p_to is null or p_from>p_to then raise exception 'Período inválido.';end if;
 with rows as(select e.* from public.entries e join public.departments d on d.id=e.department_id where (d.id=p_department or d.parent_id=p_department) and (p_project is null or e.project_id=p_project) and e.voided_at is null and e.date<=p_to),totals as(
 select coalesce(sum(case when kind='despesa' then -amount_cents else amount_cents end) filter(where date<p_from),0) opening_balance,
 coalesce(sum(amount_cents) filter(where date>=p_from and kind<>'despesa'),0) gross,coalesce(sum(amount_cents) filter(where date>=p_from and kind='despesa'),0) expenses,
 coalesce(sum(amount_cents) filter(where date>=p_from and kind='oferta' and project_id is null),0) offerings,coalesce(sum(amount_cents) filter(where date>=p_from and kind='oferta' and project_id is not null),0) fundraising from rows)
 select to_jsonb(t)||jsonb_build_object('net',gross-expenses,'closing_balance',opening_balance+gross-expenses) into result from totals t;return result;
end$$;
