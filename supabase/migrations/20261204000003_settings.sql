create function public.save_settings(contact text,downloads boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.active_role() is distinct from 'admin' then raise exception 'Forbidden' using errcode='42501'; end if;
  if length(contact)>254 then raise exception 'Invalid contact' using errcode='22023'; end if;
  update public.platform_settings set value=case key when 'contact_email' then to_jsonb(contact) else to_jsonb(downloads) end
  where key in ('contact_email','downloads_enabled');
end $$;
revoke execute on function public.save_settings(text,boolean) from public,anon,authenticated;
grant execute on function public.save_settings(text,boolean) to authenticated;
