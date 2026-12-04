create table public.roles (
  key text primary key check (key in ('student','teacher','admin'))
);
insert into public.roles values ('student'),('teacher'),('admin');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'student' references public.roles,
  display_name text not null default '' check (length(display_name) <= 120),
  student_id text unique check (length(student_id) <= 80),
  locale text not null default 'en' check (locale in ('en','km')),
  theme text not null default 'system' check (theme in ('system','light','dark')),
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null,
  name_km text not null
);
create table public.books (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_en text not null check (length(title_en) between 1 and 200),
  title_km text not null check (length(title_km) between 1 and 200),
  author text not null check (length(author) between 1 and 160),
  description_en text not null default '',
  description_km text not null default '',
  language text not null check (language in ('en','km','both')),
  pdf_path text,
  cover_path text,
  total_pages integer not null check (total_pages between 1 and 10000),
  publication_year integer check (publication_year between 1400 and 2200),
  publisher text,
  access_type text not null default 'restricted' check (access_type in ('school','restricted')),
  allow_download boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  public_metadata boolean not null default false,
  featured boolean not null default false,
  uploaded_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (status <> 'published' or pdf_path is not null),
  check (pdf_path is null or pdf_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.pdf$')),
  check (cover_path is null or cover_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$'))
);
create table public.book_categories (
  book_id uuid references public.books on delete cascade,
  category_id uuid references public.categories on delete cascade,
  primary key (book_id, category_id)
);
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on)
);
create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  unique (academic_year_id, name)
);
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  title_en text not null,
  title_km text not null,
  description text not null default ''
);
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  semester_id uuid references public.semesters on delete restrict,
  name text not null,
  unique nulls not distinct (course_id, semester_id, name),
  unique (id, course_id)
);
create table public.enrollments (
  class_id uuid references public.classes on delete cascade,
  student_id uuid references public.profiles on delete cascade,
  primary key (class_id, student_id)
);
create table public.teacher_assignments (
  class_id uuid references public.classes on delete cascade,
  teacher_id uuid references public.profiles on delete cascade,
  primary key (class_id, teacher_id)
);
create table public.course_books (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  class_id uuid,
  book_id uuid not null references public.books on delete cascade,
  required boolean not null default false,
  assigned_by uuid references public.profiles on delete set null default auth.uid(),
  foreign key (class_id, course_id) references public.classes(id, course_id) on delete cascade,
  unique nulls not distinct (course_id, class_id, book_id)
);
create table public.book_permissions (
  book_id uuid not null references public.books on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  expires_at timestamptz,
  granted_by uuid references public.profiles on delete set null default auth.uid(),
  primary key (book_id,user_id)
);
create table public.favorites (
  user_id uuid references public.profiles on delete cascade default auth.uid(),
  book_id uuid references public.books on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,book_id)
);
create table public.bookmarks (
  user_id uuid references public.profiles on delete cascade default auth.uid(),
  book_id uuid references public.books on delete cascade,
  page integer check (page between 1 and 10000),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id,book_id,page)
);
create table public.reading_progress (
  user_id uuid references public.profiles on delete cascade default auth.uid(),
  book_id uuid references public.books on delete cascade,
  page integer not null check (page between 1 and 10000),
  furthest_page integer not null check (furthest_page between page and 10000),
  updated_at timestamptz not null default now(),
  primary key (user_id,book_id)
);
create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade default auth.uid(),
  book_id uuid not null references public.books on delete cascade,
  started_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title_en text not null,
  title_km text not null,
  body_en text not null,
  body_km text not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  announcement_id uuid references public.announcements on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, announcement_id)
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles on delete set null,
  table_name text not null,
  action text not null,
  target jsonb not null,
  created_at timestamptz not null default now()
);
create table public.platform_settings (
  key text primary key check (key in ('contact_email','downloads_enabled')),
  value jsonb not null,
  check ((key = 'downloads_enabled' and jsonb_typeof(value) = 'boolean')
    or (key = 'contact_email' and jsonb_typeof(value) = 'string'))
);
insert into public.platform_settings values ('downloads_enabled','false'), ('contact_email','""');
create table public.rate_limits (
  scope text not null,
  bucket text not null,
  minute timestamptz not null,
  hits integer not null default 1,
  primary key (scope,bucket,minute)
);

create index books_status_idx on public.books(status,published_at desc);
create index book_categories_category_idx on public.book_categories(category_id,book_id);
create index enrollments_student_idx on public.enrollments(student_id,class_id);
create index teacher_assignments_teacher_idx on public.teacher_assignments(teacher_id,class_id);
create index course_books_book_idx on public.course_books(book_id,course_id);
create index book_permissions_user_idx on public.book_permissions(user_id,book_id);
create index reading_progress_recent_idx on public.reading_progress(user_id,updated_at desc);
create index reading_sessions_book_idx on public.reading_sessions(book_id,started_at desc);
create index notifications_user_idx on public.notifications(user_id,created_at desc);
create index audit_logs_recent_idx on public.audit_logs(created_at desc);

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name',''),120));
  return new;
end $$;
create trigger create_profile after insert on auth.users
for each row execute function public.create_profile();

create function public.active_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and not suspended and
    exists (select 1 from auth.users where id = (select auth.uid()) and email_confirmed_at is not null)
$$;
create function public.in_class(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case public.active_role()
    when 'admin' then true
    when 'teacher' then exists(select 1 from public.teacher_assignments where class_id = target and teacher_id = auth.uid())
    when 'student' then exists(select 1 from public.enrollments where class_id = target and student_id = auth.uid())
    else false end
$$;
create function public.in_course(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes where course_id = target and public.in_class(id))
$$;
create function public.can_read(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.active_role() is not null and exists (
    select 1 from public.books b where b.id = target and b.pdf_path is not null and
      (public.active_role() = 'admin' or (b.status = 'published' and (
        b.access_type = 'school'
        or exists (select 1 from public.book_permissions p where p.book_id = b.id and p.user_id = auth.uid()
          and (p.expires_at is null or p.expires_at > now()))
        or exists (select 1 from public.course_books cb where cb.book_id = b.id and
          (case when cb.class_id is null then public.in_course(cb.course_id) else public.in_class(cb.class_id) end))
      )))
  ),false)
$$;
create function public.visible_book(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (status = 'published' and public_metadata) or
    coalesce(public.active_role() = 'admin',false) or public.can_read(id)
    from public.books where id = target),false)
$$;
create function public.teacher_of(target uuid, target_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.active_role() = 'teacher' and exists (
    select 1 from public.teacher_assignments t join public.enrollments e using(class_id)
    join public.classes cl on cl.id = t.class_id
    where t.teacher_id = auth.uid() and e.student_id = target and
      (target_book is null or exists(
        select 1 from public.course_books cb where cb.book_id = target_book
          and cb.course_id = cl.course_id and (cb.class_id is null or cb.class_id = cl.id)))
  ),false)
$$;
create function public.book_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  if new.status = 'published' then
    new.published_at = coalesce(case when tg_op = 'UPDATE' then old.published_at end,now());
  else
    new.published_at = null;
  end if;
  return new;
end $$;
create trigger books_stamp before insert or update on public.books for each row execute function public.book_stamp();

create function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_value jsonb;
begin
  row_value = case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if (to_jsonb(old)->'role',to_jsonb(old)->'suspended',to_jsonb(old)->'student_id') is not distinct from
       (row_value->'role',row_value->'suspended',row_value->'student_id') then
      return new;
    end if;
  end if;
  insert into public.audit_logs(actor_id,table_name,action,target)
  values(auth.uid(),tg_table_name,tg_op,(select coalesce(jsonb_object_agg(key,value),'{}')
    from jsonb_each(row_value) where key in ('id','book_id','user_id','class_id','course_id','student_id','teacher_id','key')));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','roles','categories','books','book_categories','academic_years',
    'semesters','courses','classes','enrollments','teacher_assignments','course_books','book_permissions',
    'favorites','bookmarks','reading_progress','reading_sessions','announcements','notifications',
    'audit_logs','platform_settings','rate_limits'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated,public',t);
  end loop;
  foreach t in array array['profiles','categories','books','book_categories','academic_years','semesters',
    'courses','classes','enrollments','teacher_assignments','course_books','book_permissions','announcements','platform_settings'] loop
    execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function public.log_change()',t);
  end loop;
  foreach t in array array['categories','book_categories','academic_years','semesters','courses','classes',
    'enrollments','teacher_assignments','course_books','book_permissions','announcements','platform_settings'] loop
    execute format('create policy admin_write on public.%I for all to authenticated using ((select public.active_role()) = ''admin'') with check ((select public.active_role()) = ''admin'')',t);
  end loop;
end $$;

grant select on public.categories,public.book_categories to anon,authenticated;
grant select (id,slug,title_en,title_km,author,description_en,description_km,language,total_pages,
  publication_year,publisher,access_type,allow_download,status,public_metadata,featured,created_at,
  updated_at,published_at) on public.books to anon,authenticated;
grant insert (id,slug,title_en,title_km,author,description_en,description_km,language,total_pages,
  publication_year,publisher,access_type,allow_download,status,public_metadata,featured,uploaded_by),
  update (slug,title_en,title_km,author,description_en,description_km,language,total_pages,
  publication_year,publisher,access_type,allow_download,status,public_metadata,featured) on public.books to authenticated;
grant select on public.profiles,public.roles,public.academic_years,public.semesters,public.courses,
  public.classes,public.enrollments,public.teacher_assignments,public.course_books,public.book_permissions,
  public.favorites,public.bookmarks,public.reading_progress,public.reading_sessions,public.announcements,
  public.notifications,public.audit_logs,public.platform_settings to authenticated;
grant insert,update,delete on public.categories,public.book_categories,public.academic_years,public.semesters,
  public.courses,public.classes,public.enrollments,public.teacher_assignments,public.course_books,
  public.book_permissions,public.announcements to authenticated;
grant update(value) on public.platform_settings to authenticated;
grant insert,delete on public.favorites,public.bookmarks to authenticated;
grant update(read_at) on public.notifications to authenticated;

create policy roles_list on public.roles for select to authenticated using ((select public.active_role()) = 'admin');
create policy profiles_list on public.profiles for select to authenticated using (
  (select public.active_role()) = 'admin' or
  ((select public.active_role()) is not null and (id = (select auth.uid()) or public.teacher_of(id,null)))
);
create policy catalog on public.books for select to anon,authenticated using (public.visible_book(id));
create policy books_insert on public.books for insert to authenticated with check ((select public.active_role()) = 'admin');
create policy books_update on public.books for update to authenticated using ((select public.active_role()) = 'admin') with check ((select public.active_role()) = 'admin');
create policy category_list on public.categories for select to anon,authenticated using (true);
create policy categorized_books on public.book_categories for select to anon,authenticated using (public.visible_book(book_id));
create policy courses_list on public.courses for select to authenticated using (public.in_course(id));
create policy classes_list on public.classes for select to authenticated using (public.in_class(id));
create policy enrollment_list on public.enrollments for select to authenticated using (
  (select public.active_role()) is not null and (student_id = (select auth.uid()) or
  ((select public.active_role()) = 'teacher' and public.in_class(class_id)))
);
create policy teacher_list on public.teacher_assignments for select to authenticated using (
  (select public.active_role()) = 'teacher' and teacher_id = (select auth.uid())
);
create policy course_books_list on public.course_books for select to authenticated using (
  case when class_id is null then public.in_course(course_id) else public.in_class(class_id) end
);
create policy course_books_teacher_assign on public.course_books for insert to authenticated with check (
  (select public.active_role()) = 'teacher' and class_id is not null and public.in_class(class_id)
  and public.can_read(book_id) and assigned_by = (select auth.uid())
);
create policy course_books_teacher_remove on public.course_books for delete to authenticated using (
  (select public.active_role()) = 'teacher' and class_id is not null and public.in_class(class_id)
  and assigned_by = (select auth.uid())
);
create policy permissions_list on public.book_permissions for select to authenticated using (
  (select public.active_role()) is not null and user_id = (select auth.uid())
);
create policy progress_list on public.reading_progress for select to authenticated using (
  (select public.active_role()) = 'admin' or
  ((select public.active_role()) is not null and (user_id = (select auth.uid()) or public.teacher_of(user_id,book_id)))
);
create policy sessions_list on public.reading_sessions for select to authenticated using (
  (select public.active_role()) = 'admin' or ((select public.active_role()) is not null and user_id = (select auth.uid()))
);
create policy announcements_list on public.announcements for select to authenticated using (
  published and (select public.active_role()) is not null
);
create policy own_notifications on public.notifications for select to authenticated using (
  (select public.active_role()) is not null and user_id = (select auth.uid())
);
create policy mark_notification on public.notifications for update to authenticated using (
  (select public.active_role()) is not null and user_id = (select auth.uid())
) with check ((select public.active_role()) is not null and user_id = (select auth.uid()));
create policy audit_list on public.audit_logs for select to authenticated using ((select public.active_role()) = 'admin');

do $$
declare t text;
begin
  foreach t in array array['favorites','bookmarks'] loop
    execute format('create policy own_rows on public.%I for select to authenticated using ((select public.active_role()) is not null and user_id = (select auth.uid()))',t);
    execute format('create policy remove_own on public.%I for delete to authenticated using ((select public.active_role()) is not null and user_id = (select auth.uid()))',t);
    execute format('create policy add_own on public.%I for insert to authenticated with check (user_id = (select auth.uid()) and public.can_read(book_id))',t);
  end loop;
end $$;

create function public.validate_bookmark() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.page > (select total_pages from public.books where id = new.book_id) then
    raise exception 'Invalid bookmark page' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger bookmark_page before insert on public.bookmarks for each row execute function public.validate_bookmark();

create function public.save_progress(target uuid, page_number integer, open_session boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare max_page integer;
begin
  if not public.can_read(target) then raise exception 'Forbidden' using errcode = '42501'; end if;
  select total_pages into max_page from public.books where id = target;
  if page_number is null or page_number < 1 or page_number > max_page then
    raise exception 'Invalid page' using errcode = '22023';
  end if;
  insert into public.reading_progress(user_id,book_id,page,furthest_page)
  values(auth.uid(),target,page_number,page_number)
  on conflict (user_id,book_id) do update set page=excluded.page,
    furthest_page=greatest(public.reading_progress.furthest_page,excluded.page), updated_at=now();
  if open_session then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || target::text, 0));
    if not exists(select 1 from public.reading_sessions where user_id=auth.uid()
      and book_id=target and started_at > now() - interval '30 minutes') then
      insert into public.reading_sessions(user_id,book_id) values(auth.uid(),target);
    end if;
  end if;
end $$;

create function public.update_profile(target uuid, fields jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare role_value text;
begin
  if fields ?| array['role','suspended'] then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nlbs-profile-administration',0));
  end if;
  role_value := public.active_role();
  if role_value is null or (target <> auth.uid() and role_value <> 'admin') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if fields ?| array['role','suspended','student_id'] and role_value <> 'admin' then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if target = auth.uid() and (fields ? 'role' or fields ? 'suspended') then
    raise exception 'Cannot change own role or suspension' using errcode = '42501';
  end if;
  update public.profiles set
    display_name = coalesce(fields->>'display_name',display_name),
    locale = coalesce(fields->>'locale',locale),
    theme = coalesce(fields->>'theme',theme),
    role = coalesce(fields->>'role',role),
    suspended = coalesce((fields->>'suspended')::boolean,suspended),
    student_id = case when fields ? 'student_id' then nullif(fields->>'student_id','') else student_id end
  where id = target;
end $$;

create function public.consume_rate(scope_arg text,bucket_arg text,limit_arg integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.rate_limits(scope,bucket,minute) values(scope_arg,bucket_arg,date_trunc('minute',now()))
  on conflict (scope,bucket,minute) do update set hits=public.rate_limits.hits+1 returning hits into n;
  if random() < 0.01 then delete from public.rate_limits where minute < now() - interval '1 day'; end if;
  return n <= limit_arg;
end $$;

create function public.notify_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published then
    insert into public.notifications(user_id,announcement_id)
    select id,new.id from public.profiles where not suspended on conflict do nothing;
  else
    delete from public.notifications where announcement_id=new.id;
  end if;
  return new;
end $$;
create trigger announce after insert or update of published on public.announcements
for each row execute function public.notify_announcement();

revoke execute on function public.create_profile(),public.active_role(),public.in_class(uuid),public.in_course(uuid),
  public.can_read(uuid),public.visible_book(uuid),public.teacher_of(uuid,uuid),public.book_stamp(),public.log_change(),
  public.validate_bookmark(),public.save_progress(uuid,integer,boolean),public.update_profile(uuid,jsonb),
  public.consume_rate(text,text,integer),public.notify_announcement() from public,anon,authenticated;
grant execute on function public.active_role(),public.in_class(uuid),public.in_course(uuid),public.can_read(uuid),
  public.teacher_of(uuid,uuid),public.save_progress(uuid,integer,boolean),public.update_profile(uuid,jsonb) to authenticated;
grant execute on function public.visible_book(uuid) to anon,authenticated;
grant execute on function public.consume_rate(text,text,integer) to service_role;
grant all on all tables in schema public to service_role;
grant usage,select on sequence public.audit_logs_id_seq to service_role;

-- Storage consumers reach these private buckets only through verified server routes.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('book-documents','book-documents',false,104857600,array['application/pdf']),
  ('book-covers','book-covers',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy nlbs_private_documents on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id not in ('book-documents','book-covers'))
  with check (bucket_id not in ('book-documents','book-covers'));
