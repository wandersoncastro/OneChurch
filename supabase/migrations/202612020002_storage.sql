insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('church-media','church-media',false,2097152,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;

create function public.media_allowed(object_name text,writing boolean default false) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare parts text[]; owner public.profiles; congregation uuid; role text;
begin
  role:=public.current_role();if role is null then return false; end if;
  parts:=string_to_array(object_name,'/');
  if array_length(parts,1)<3 then return false; end if;
  if parts[1]='global' then return not writing or role='admin'; end if;
  if parts[1]='users' then
    select * into owner from public.profiles where id::text=parts[2];
    if owner.id is null then return false; end if;
    if writing then return role='admin' or (owner.id=auth.uid() and role='tesoureiro'); end if;
    return owner.id=auth.uid() or owner.congregation_id is null or public.can_access(owner.congregation_id);
  end if;
  if parts[1]='congregations' then
    select id into congregation from public.congregations where id::text=parts[2];
    return congregation is not null and public.can_access(congregation) and (not writing or role in ('admin','secretaria'));
  end if;
  return false;
end $$;
revoke execute on function public.media_allowed(text,boolean) from public,anon;
grant execute on function public.media_allowed(text,boolean) to authenticated;
create policy church_media_read on storage.objects for select to authenticated
using(bucket_id='church-media' and public.media_allowed(name,false));
create policy church_media_insert on storage.objects for insert to authenticated
with check(bucket_id='church-media' and public.media_allowed(name,true));
-- No client update/delete policies: signed receipt assets remain immutable.
