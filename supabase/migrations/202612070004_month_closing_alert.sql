create function private.accounting_reminder_due(p_month date) returns date language sql immutable set search_path='' as $$
 -- First Saturday following the competence; a reminder, never a closing lock.
 select (date_trunc('month',p_month)+interval '1 month')::date+
 ((6-extract(dow from (date_trunc('month',p_month)+interval '1 month'))::integer+7)%7)
$$;
create function private.accounting_closing_alert() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare reference date:=(now() at time zone 'America/Sao_Paulo')::date;current_month date;pending date;due_on date;
begin
 perform private.accounting_admin();current_month:=date_trunc('month',reference)::date;
 select min(month) into pending from public.accounting_periods where status='aberto' and month<current_month;
 due_on:=private.accounting_reminder_due(pending);
 return jsonb_build_object('enabled',exists(select 1 from public.accounting_periods),'current_month',current_month,'pending_month',pending,
  'due_on',due_on,'is_due',coalesce(reference>=due_on,false),'days_overdue',case when due_on is not null then greatest(0,reference-due_on) end,
  'open_past_count',(select count(*) from public.accounting_periods where status='aberto' and month<current_month),
  'current_is_open',exists(select 1 from public.accounting_periods where month=current_month and status='aberto'));
end$$;
create function public.accounting_closing_alert() returns jsonb language sql stable security invoker set search_path='' as $$select private.accounting_closing_alert()$$;
revoke execute on function private.accounting_reminder_due(date),private.accounting_closing_alert(),public.accounting_closing_alert() from public,anon;
grant execute on function private.accounting_closing_alert(),public.accounting_closing_alert() to authenticated;
