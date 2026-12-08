import {PGlite} from '@electric-sql/pglite';
import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {readdir,readFile} from 'node:fs/promises';

const db=new PGlite();
const profiles=['31000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000002',
  '31000000-0000-4000-8000-000000000003','31000000-0000-4000-8000-000000000004'] as const;
const [student,teacher,admin,other]=profiles;
const privateBook='21000000-0000-4000-8000-000000000001';
const publicBook='21000000-0000-4000-8000-000000000002';
const unschooledBook='21000000-0000-4000-8000-000000000003';
const course='41000000-0000-4000-8000-000000000001';
const inClass='51000000-0000-4000-8000-000000000001';
const outClass='51000000-0000-4000-8000-000000000002';

beforeAll(async()=>{
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to anon,authenticated,service_role;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon,authenticated;
    grant select on storage.objects to anon,authenticated;
    create policy legacy_wide on storage.objects for select to anon,authenticated using (true);
  `);
  const dir=new URL('../../supabase/migrations/',import.meta.url);
  for(const file of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(file,dir),'utf8'));
  for(const id of profiles)await db.query('insert into auth.users values($1,$2,now())',[id,{role:'admin',display_name:'Fixture'}]);
  await db.query("update public.profiles set role='admin' where id=$1",[admin]);
  await db.query("update public.profiles set role='teacher' where id=$1",[teacher]);
  for(const [id,slug,publicMetadata,access] of [[privateBook,'private',false,'restricted'],[publicBook,'public',true,'school'],[unschooledBook,'restricted',true,'restricted']] as const)
    await db.query(`insert into public.books(id,slug,title_en,title_km,author,language,total_pages,pdf_path,status,public_metadata,access_type)
      values($1,$2,'Fixture','គំរូ','Author','en',5,$3,'published',$4,$5)`,[id,slug,id+'/10000000-0000-4000-8000-000000000001.pdf',publicMetadata,access]);
  await db.query("insert into public.courses(id,code,title_en,title_km) values($1,'T-1','Fixture','គំរូ')",[course]);
  await db.query("insert into public.classes(id,course_id,name) values($1,$3,'A'),($2,$3,'B')",[inClass,outClass,course]);
  await db.query('insert into public.enrollments values($1,$2),($3,$4)',[inClass,student,outClass,other]);
  await db.query('insert into public.teacher_assignments values($1,$2)',[inClass,teacher]);
  await db.exec("insert into storage.objects values ('book-documents','private.pdf'),('book-covers','cover.jpg'),('other','public.jpg')");
});
afterAll(async()=>db.close());
async function session<T>(id:string|null,run:()=>Promise<T>){
  await db.exec(id?'set role authenticated':'set role anon');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  try{return await run();}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub','',false)");}
}

describe('migrations under PostgreSQL row-level security',()=>{
  it('exposes approved metadata and denies private paths and Storage objects',async()=>{
    await session(null,async()=>{
      expect((await db.query('select slug from public.books order by slug')).rows).toEqual([{slug:'public'},{slug:'restricted'}]);
      await expect(db.query('select pdf_path from public.books')).rejects.toThrow(/permission denied/i);
      await expect(db.query('select * from public.profiles')).rejects.toThrow(/permission denied/i);
      expect((await db.query('select name from storage.objects')).rows).toEqual([{name:'public.jpg'}]);
    });
  });
  it('ignores role claims in invitation metadata and blocks student role changes',async()=>{
    await session(student,async()=>{
      expect((await db.query('select public.active_role()')).rows).toEqual([{active_role:'student'}]);
      await expect(db.query("select public.update_profile($1,'{\"role\":\"admin\"}')",[student])).rejects.toThrow(/forbidden/i);
      await expect(db.query("update public.profiles set role='admin'")).rejects.toThrow(/permission denied/i);
      await expect(db.query('select public.save_book(null,$1,$2)',[{},[]])).rejects.toThrow(/forbidden/i);
    });
  });
  it('enforces grants, expiry, course scope, suspension, and revocation',async()=>{
    const read=(id:string,book:string)=>session(id,async()=>(await db.query('select public.can_read($1)',[book])).rows[0]);
    expect(await read(student,privateBook)).toEqual({can_read:false});
    expect(await read(student,publicBook)).toEqual({can_read:true});
    await db.query('insert into public.book_permissions(book_id,user_id,expires_at) values($1,$2,now()-interval \'1 second\')',[privateBook,student]);
    expect(await read(student,privateBook)).toEqual({can_read:false});
    await session(admin,()=>db.query('update public.book_permissions set expires_at=null where user_id=$1 and book_id=$2',[student,privateBook]));
    expect(await read(student,privateBook)).toEqual({can_read:true});
    await session(admin,()=>db.query('delete from public.book_permissions where user_id=$1 and book_id=$2',[student,privateBook]));
    expect(await read(student,privateBook)).toEqual({can_read:false});
    await session(teacher,async()=>{
      await expect(db.query('insert into public.course_books(course_id,class_id,book_id) values($1,$2,$3)',[course,outClass,publicBook])).rejects.toThrow(/row-level security/i);
      await expect(db.query('insert into public.course_books(course_id,class_id,book_id) values($1,$2,$3)',[course,inClass,privateBook])).rejects.toThrow(/row-level security/i);
      await db.query('insert into public.course_books(course_id,class_id,book_id) values($1,$2,$3)',[course,inClass,publicBook]);
    });
    await session(admin,()=>db.query("select public.update_profile($1,'{\"suspended\":true}')",[student]));
    expect(await read(student,publicBook)).toEqual({can_read:false});
    await session(admin,()=>db.query("select public.update_profile($1,'{\"suspended\":false}')",[student]));
    expect(await read(student,publicBook)).toEqual({can_read:true});
  });
  it('syncs bounded progress and limits teacher visibility to assigned students and books',async()=>{
    await session(student,async()=>{
      await db.query('select public.save_progress($1,4,true)',[publicBook]);
      await db.query('select public.save_progress($1,2,true)',[publicBook]);
      await expect(db.query('select public.save_progress($1,6,true)',[publicBook])).rejects.toThrow(/invalid page/i);
      await expect(db.query('select public.save_progress($1,1,true)',[privateBook])).rejects.toThrow(/forbidden/i);
      await db.query('insert into public.bookmarks(book_id,page) values($1,2)',[publicBook]);
      await expect(db.query('insert into public.bookmarks(book_id,page) values($1,6)',[publicBook])).rejects.toThrow(/invalid bookmark/i);
      expect((await db.query('select page,furthest_page from public.reading_progress')).rows).toEqual([{page:2,furthest_page:4}]);
      expect((await db.query('select id from public.reading_sessions')).rows).toHaveLength(1);
    });
    await session(other,()=>db.query('select public.save_progress($1,5,true)',[publicBook]));
    await session(teacher,async()=>{
      expect((await db.query('select user_id from public.reading_progress')).rows).toEqual([{user_id:student}]);
      expect((await db.query('select book_id from public.bookmarks')).rows).toEqual([]);
    });
  });
  it('blocks publishing a draft without a verified file and serves admin metrics safely',async()=>{
    const fields={slug:'new-book',title_en:'New Book',title_km:'សៀវភៅថ្មី',author:'Author',description_en:'',description_km:'',
      language:'en',total_pages:1,access_type:'restricted',allow_download:false,public_metadata:false,featured:false};
    await session(admin,async()=>{
      const {rows}=await db.query<{save_book:string}>('select public.save_book(null,$1,$2)',[fields,[]]);
      await expect(db.query("update public.books set status='published' where id=$1",[rows[0].save_book])).rejects.toThrow(/check constraint/i);
      await expect(db.query('update public.books set pdf_path=$1 where id=$2',['path.pdf',rows[0].save_book])).rejects.toThrow(/permission denied/i);
      const stats=await db.query<{admin_metrics:{students:number;publishedBooks:number}}>('select public.admin_metrics()');
      expect(stats.rows[0].admin_metrics.students).toBe(2);
      expect(stats.rows[0].admin_metrics.publishedBooks).toBe(3);
    });
    await session(student,async()=>{await expect(db.query('select public.admin_metrics()')).rejects.toThrow(/forbidden/i);});
  });
  it('requires a current administrator to attach a staged PDF and records the uploader',async()=>{
    const upload='71000000-0000-4000-8000-000000000001';
    const path=privateBook+'/71000000-0000-4000-8000-000000000002.pdf';
    await db.query("insert into public.pending_uploads(id,actor_id,book_id,kind,object_path,expected_type,expected_size) values($1,$2,$3,'pdf',$4,'application/pdf',128)",[upload,admin,privateBook,path]);
    await session(admin,async()=>{
      await expect(db.query('select public.attach_verified_asset($1,$2,3,$3)',[upload,admin,JSON.stringify([])])).rejects.toThrow(/permission denied/i);
    });
    await db.exec('set role service_role');
    try{
      await expect(db.query('select public.attach_verified_asset($1,$2,3,$3)',[upload,teacher,JSON.stringify([])])).rejects.toThrow(/forbidden/i);
      await db.query('select public.attach_verified_asset($1,$2,3,$3)',[upload,admin,JSON.stringify([{title:'Opening',page:1}])]);
    }finally{await db.exec('reset role');}
    expect((await db.query('select total_pages,pdf_path,contents,(pdf_uploaded_at is not null) uploaded from public.books where id=$1',[privateBook])).rows)
      .toEqual([{total_pages:3,pdf_path:path,contents:[{title:'Opening',page:1}],uploaded:true}]);
    expect((await db.query("select actor_id from public.audit_logs where table_name='books' and action='UPDATE' and target->>'id'=$1 order by id desc limit 1",[privateBook])).rows)
      .toEqual([{actor_id:admin}]);
  });
  it('stores unique Telegram identities via service_role while preventing student self-modification',async()=>{
    await session(student,async()=>{
      await expect(db.query('update public.profiles set telegram_user_id=123456 where id=$1',[student])).rejects.toThrow(/permission denied/i);
      await db.query("select public.update_profile($1,'{\"display_name\":\"Student One\",\"telegram_user_id\":123456}')",[student]);
      expect((await db.query('select telegram_user_id from public.profiles where id=$1',[student])).rows).toEqual([{telegram_user_id:null}]);
    });
    await db.exec('set role service_role');
    try{
      await db.query("update public.profiles set telegram_user_id=987654321, telegram_username='student_tg' where id=$1",[student]);
      await expect(db.query('update public.profiles set telegram_user_id=987654321 where id=$1',[other])).rejects.toThrow(/unique|duplicate/i);
    }finally{await db.exec('reset role');}
    expect((await db.query('select telegram_user_id,telegram_username from public.profiles where id=$1',[student])).rows)
      .toEqual([{telegram_user_id:987654321,telegram_username:'student_tg'}]);
  });
  it('isolates telegram_bot_sessions to service_role while denying anon and authenticated access',async()=>{
    await session(null,async()=>{
      await expect(db.query('select * from public.telegram_bot_sessions')).rejects.toThrow(/permission denied/i);
      await expect(db.query('insert into public.telegram_bot_sessions(telegram_user_id,chat_id) values(111,111)')).rejects.toThrow(/permission denied/i);
    });
    await session(student,async()=>{
      await expect(db.query('select * from public.telegram_bot_sessions')).rejects.toThrow(/permission denied/i);
      await expect(db.query('insert into public.telegram_bot_sessions(telegram_user_id,chat_id) values(111,111)')).rejects.toThrow(/permission denied/i);
    });
    await db.exec('set role service_role');
    try{
      await db.query("insert into public.telegram_bot_sessions(telegram_user_id,chat_id,locale,pending_action) values(555000111,555000111,'km','search')");
      const res=await db.query('select locale,pending_action from public.telegram_bot_sessions where telegram_user_id=$1',[555000111]);
      expect(res.rows).toEqual([{locale:'km',pending_action:'search'}]);
      await db.query("update public.telegram_bot_sessions set locale='en',pending_action=null where telegram_user_id=$1",[555000111]);
      const updated=await db.query('select locale,pending_action from public.telegram_bot_sessions where telegram_user_id=$1',[555000111]);
      expect(updated.rows).toEqual([{locale:'en',pending_action:null}]);
      await db.query('delete from public.telegram_bot_sessions where telegram_user_id=$1',[555000111]);
    }finally{await db.exec('reset role');}
  });
});
