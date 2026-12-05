-- Additive migration for Telegram Mini App authentication & account linking.
-- Preserves all existing books, student accounts, reading records, and RLS policies.

alter table public.profiles
  add column if not exists telegram_user_id bigint unique,
  add column if not exists telegram_username text check (telegram_username is null or length(telegram_username) <= 64);

create index if not exists profiles_telegram_user_id_idx
  on public.profiles(telegram_user_id)
  where telegram_user_id is not null;

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_value jsonb;
begin
  row_value = case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if (to_jsonb(old)->'role',to_jsonb(old)->'suspended',to_jsonb(old)->'student_id',to_jsonb(old)->'telegram_user_id') is not distinct from
       (row_value->'role',row_value->'suspended',row_value->'student_id',row_value->'telegram_user_id') then
      return new;
    end if;
  end if;
  insert into public.audit_logs(actor_id,table_name,action,target)
  values(auth.uid(),tg_table_name,tg_op,(select coalesce(jsonb_object_agg(key,value),'{}')
    from jsonb_each(row_value) where key in ('id','book_id','user_id','class_id','course_id','student_id','teacher_id','key')));
  return null;
end $$;
