alter table public.books add column contents jsonb not null default '[]'::jsonb;
alter table public.books add column pdf_uploaded_at timestamptz;
create table public.pending_uploads (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles on delete cascade,
  book_id uuid not null references public.books on delete cascade,
  kind text not null check (kind in ('pdf','cover')),
  object_path text not null unique,
  expected_type text not null,
  expected_size integer not null check (expected_size between 1 and 104857600),
  expires_at timestamptz not null default now() + interval '2 hours'
);
alter table public.pending_uploads enable row level security;
revoke all on public.pending_uploads from anon,authenticated,public;
grant all on public.pending_uploads to service_role;

create function public.save_book(target uuid, fields jsonb, categories_arg uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b public.books; result uuid;
begin
  if public.active_role() is distinct from 'admin' then raise exception 'Forbidden' using errcode='42501'; end if;
  b := jsonb_populate_record(null::public.books,fields);
  if target is null then
    insert into public.books(slug,title_en,title_km,author,description_en,description_km,language,
      total_pages,publication_year,publisher,access_type,allow_download,public_metadata,featured,uploaded_by)
    values(b.slug,b.title_en,b.title_km,b.author,b.description_en,b.description_km,b.language,b.total_pages,
      b.publication_year,b.publisher,b.access_type,b.allow_download,b.public_metadata,b.featured,auth.uid())
    returning id into result;
  else
    update public.books set slug=b.slug,title_en=b.title_en,title_km=b.title_km,author=b.author,
      description_en=b.description_en,description_km=b.description_km,language=b.language,
      total_pages=case when pdf_path is null then b.total_pages else total_pages end,
      publication_year=b.publication_year,publisher=b.publisher,access_type=b.access_type,
      allow_download=b.allow_download,public_metadata=b.public_metadata,featured=b.featured
    where id=target returning id into result;
    if result is null then raise exception 'Unknown book' using errcode='22023'; end if;
  end if;
  delete from public.book_categories where book_id=result and not (category_id = any(categories_arg));
  insert into public.book_categories(book_id,category_id)
  select result,category from unnest(categories_arg) category on conflict do nothing;
  return result;
end $$;

create function public.attach_verified_asset(upload_id uuid, actor uuid, pages integer, contents_arg jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare pending public.pending_uploads; previous text;
begin
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=actor and p.role='admin' and not p.suspended and u.email_confirmed_at is not null) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  select * into pending from public.pending_uploads where id=upload_id and actor_id=actor and expires_at>now() for update;
  if not found then raise exception 'Unknown upload' using errcode='22023'; end if;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor)::text,true);
  if pending.kind='pdf' then
    select pdf_path into previous from public.books where id=pending.book_id for update;
    update public.books set pdf_path=pending.object_path,total_pages=pages,contents=contents_arg,pdf_uploaded_at=now() where id=pending.book_id;
    update public.reading_progress set page=least(page,pages),furthest_page=least(furthest_page,pages)
      where book_id=pending.book_id and furthest_page>pages;
    delete from public.bookmarks where book_id=pending.book_id and page>pages;
  else
    select cover_path into previous from public.books where id=pending.book_id for update;
    update public.books set cover_path=pending.object_path where id=pending.book_id;
  end if;
  delete from public.pending_uploads where id=upload_id;
  return previous;
end $$;

revoke execute on function public.save_book(uuid,jsonb,uuid[]),public.attach_verified_asset(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.save_book(uuid,jsonb,uuid[]) to authenticated;
grant execute on function public.attach_verified_asset(uuid,uuid,integer,jsonb) to service_role;

create function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if public.active_role() is distinct from 'admin' then raise exception 'Forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'students',(select count(*) from public.profiles where role='student'),
    'teachers',(select count(*) from public.profiles where role='teacher'),
    'books',(select count(*) from public.books),
    'publishedBooks',(select count(*) from public.books where status='published'),
    'courses',(select count(*) from public.courses),
    'activeReaders',(select count(distinct user_id) from public.reading_sessions where started_at > now()-interval '30 days'),
    'mostRead',(select coalesce(jsonb_agg(to_jsonb(r) order by r.reads desc,r.book_id),'[]') from (
      select book_id,count(*) as reads from public.reading_sessions group by book_id order by count(*) desc,book_id limit 8
    ) r)
  );
end $$;
revoke execute on function public.admin_metrics() from public,anon,authenticated;
grant execute on function public.admin_metrics() to authenticated;
