-- Resolve metadata visibility inside a definer helper, avoiding an RLS policy
-- that recursively reads its own departments table to find parent metadata.
create function private.department_metadata_access(p_department uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.departments d where d.id=p_department and (
  (public.current_role() in ('admin','secretaria','dirigente','tesoureiro','consulta') and (d.congregation_id is null or public.can_access(d.congregation_id))) or
  private.department_access(d.id) or
  (public.current_role()='departamento' and exists(select 1 from public.profiles p join public.profile_responsibilities g on g.profile_id=p.id join public.leadership_terms t on t.id=g.term_id join public.departments own on own.id=t.department_id where p.id=auth.uid() and t.member_id=p.member_id and own.parent_id=d.id and t.voided_at is null and t.starts_on<=(now() at time zone 'America/Sao_Paulo')::date and (t.ends_on is null or t.ends_on>=(now() at time zone 'America/Sao_Paulo')::date)))
 ))
$$;
revoke execute on function private.department_metadata_access(uuid) from public,anon;
grant execute on function private.department_metadata_access(uuid) to authenticated;
alter policy departments_staff_read on public.departments using(private.department_metadata_access(id));
