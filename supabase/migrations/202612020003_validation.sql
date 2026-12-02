create function public.valid_cpf(value text) returns boolean language plpgsql immutable set search_path='' as $$
declare size integer; i integer; total integer; digit integer;
begin
  if value='' then return true; end if;
  if value !~ '^[0-9]{11}$' or value=repeat(substr(value,1,1),11) then return false; end if;
  for size in 9..10 loop
    total:=0;for i in 1..size loop total:=total+substr(value,i,1)::integer*(size+2-i);end loop;
    digit:=(total*10)%11;if digit=10 then digit:=0;end if;
    if substr(value,size+1,1)::integer<>digit then return false;end if;
  end loop;
  return true;
end $$;
revoke execute on function public.valid_cpf(text) from public,anon;
grant execute on function public.valid_cpf(text) to authenticated,service_role;
alter table public.members add constraint member_valid_cpf check(public.valid_cpf(cpf));
alter table public.members add constraint member_media_scope check(
  (photo_path='' or photo_path like 'congregations/'||congregation_id::text||'/%') and
  (signature_path='' or signature_path like 'congregations/'||congregation_id::text||'/%')
);
alter table public.profiles add constraint profile_signature_owner check(signature_path='' or signature_path like 'users/'||id::text||'/%');
alter table public.document_settings add constraint pastor_signature_scope check(pastor_signature_path='' or pastor_signature_path like 'global/%');
