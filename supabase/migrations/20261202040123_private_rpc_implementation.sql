-- Keep elevated implementations outside PostgREST's exposed schemas.
-- Public RPCs retain the same API, but run as SECURITY INVOKER wrappers.
create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated,service_role;

alter function public.current_role() set schema private;
alter function public.can_access(uuid) set schema private;
alter function public.is_admin() set schema private;
alter function public.bootstrap_church(text,text) set schema private;
alter function public.create_entry(text,uuid,uuid,uuid,bigint,date,text,text) set schema private;
alter function public.void_entry(uuid,text) set schema private;
alter function public.set_my_signature(text) set schema private;
alter function public.issue_receipt(uuid) set schema private;
alter function public.financial_report(date,date,uuid) set schema private;
alter function public.media_allowed(text,boolean) set schema private;

create function public.current_role() returns text language sql stable security invoker set search_path='' as $$select private.current_role()$$;
create function public.can_access(c uuid) returns boolean language sql stable security invoker set search_path='' as $$select private.can_access(c)$$;
create function public.is_admin() returns boolean language sql stable security invoker set search_path='' as $$select private.is_admin()$$;
create function public.bootstrap_church(church_name text,admin_name text) returns void language sql security invoker set search_path='' as $$select private.bootstrap_church(church_name,admin_name)$$;
create function public.create_entry(p_kind text,p_congregation_id uuid,p_member_id uuid,p_expense_type_id uuid,p_amount_cents bigint,p_date date,p_description text,p_method text)
returns uuid language sql security invoker set search_path='' as $$select private.create_entry(p_kind,p_congregation_id,p_member_id,p_expense_type_id,p_amount_cents,p_date,p_description,p_method)$$;
create function public.void_entry(p_id uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.void_entry(p_id,p_reason)$$;
create function public.set_my_signature(p_path text) returns void language sql security invoker set search_path='' as $$select private.set_my_signature(p_path)$$;
create function public.issue_receipt(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.issue_receipt(p_id)$$;
create function public.financial_report(p_from date,p_to date,p_congregation_id uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select private.financial_report(p_from,p_to,p_congregation_id)$$;
create function public.media_allowed(object_name text,writing boolean default false) returns boolean language sql stable security invoker set search_path='' as $$select private.media_allowed(object_name,writing)$$;

revoke execute on all functions in schema private from public,anon;
revoke execute on function public.current_role(),public.can_access(uuid),public.is_admin(),public.bootstrap_church(text,text),public.create_entry(text,uuid,uuid,uuid,bigint,date,text,text),public.void_entry(uuid,text),public.set_my_signature(text),public.issue_receipt(uuid),public.financial_report(date,date,uuid),public.media_allowed(text,boolean) from public,anon;
grant execute on all functions in schema private to authenticated;
grant execute on function public.current_role(),public.can_access(uuid),public.is_admin(),public.bootstrap_church(text,text),public.create_entry(text,uuid,uuid,uuid,bigint,date,text,text),public.void_entry(uuid,text),public.set_my_signature(text),public.issue_receipt(uuid),public.financial_report(date,date,uuid),public.media_allowed(text,boolean) to authenticated;

alter policy profiles_read on public.profiles using(id=(select auth.uid()) or (select private.is_admin()));
