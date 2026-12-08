-- Keep member history intact; only unreferenced registrations may be removed.
create function private.delete_member(p_member uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c uuid;
begin
 select congregation_id into c from public.members where id=p_member for update;
 if not found or not coalesce(public.current_role() in ('admin','secretaria','dirigente') and public.can_access(c),false) then
  raise exception 'Seu perfil não permite excluir este membro ou ele não está na sua congregação.';
 end if;
 begin
  -- The baseline is an internal snapshot created even for a new registration.
  -- Roll it back too if real history prevents deletion.
  delete from private.member_ministry_baseline where member_id=p_member;
  delete from public.members where id=p_member;
 exception when foreign_key_violation then
  raise exception 'Este membro possui registros vinculados e não pode ser excluído. Edite o cadastro e altere a situação para Inativo para preservar o histórico.';
 end;
 insert into public.audit(user_id,action,entity,entity_id) values(auth.uid(),'delete','members',p_member::text);
end$$;
create function public.delete_member(p_member uuid) returns void
language sql security invoker set search_path='' as $$select private.delete_member(p_member)$$;
revoke execute on function private.delete_member(uuid),public.delete_member(uuid) from public,anon;
grant execute on function private.delete_member(uuid),public.delete_member(uuid) to authenticated;
