import {currentProfile} from '@/lib/auth/session';
import {api,rate,trusted} from '@/lib/auth/request';
import {demo,demoCanRead} from '@/lib/demo';
import {connected,supabase} from '@/lib/supabase/server';
import {readingSchema} from '@/lib/validation/security';

export async function POST(request:Request){
  if(!trusted(request)) return api(403,'error403');
  const profile=await currentProfile();
  if(!profile) return api(401,'error403');
  const parsed=readingSchema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success) return api(400,'invalid');
  const data=parsed.data, now=new Date().toISOString();
  if(!connected){
    const state=demo(),book=state.books.find(b=>b.id===data.book),key=profile.id+':'+data.book;
    if(!book || ((!('enabled' in data)||data.enabled)&&!demoCanRead(profile,book))) return api(403,'error403');
    if('page' in data && data.page>book.total_pages) return api(400,'invalid');
    if(data.kind==='progress'){
      const existing=state.progress.get(key);
      state.progress.set(key,{user_id:profile.id,book_id:data.book,page:data.page,furthest_page:Math.max(data.page,existing?.furthest_page??1),updated_at:now});
      const last=state.sessions.get(key);
      if(data.open&&(!last||Date.now()-Date.parse(last.started_at)>1800_000)) state.sessions.set(key,{user_id:profile.id,book_id:data.book,started_at:now});
    }else if(data.kind==='favorite'){
      if(data.enabled)state.favorites.add(key);else state.favorites.delete(key);
    }else{
      if(data.enabled)state.bookmarks.set(key+':'+data.page,{user_id:profile.id,book_id:data.book,page:data.page,note:'',created_at:now});else state.bookmarks.delete(key+':'+data.page);
    }
    return api(200,'saved');
  }
  if(!await rate('reading',profile.id,75)) return api(429,'rate');
  const db=await supabase();
  if(data.kind==='progress'){
    const result=await db.rpc('save_progress',{target:data.book,page_number:data.page,open_session:data.open??false});
    return result.error?api(result.error.code==='42501'?403:400,result.error.code==='42501'?'error403':'invalid'):api(200,'saved');
  }
  const table=data.kind==='favorite'?'favorites':'bookmarks';
  const values={user_id:profile.id,book_id:data.book,...(data.kind==='bookmark'?{page:data.page}:{})};
  const result=data.enabled?await db.from(table).insert(values):await db.from(table).delete().match(values);
  if(result.error && result.error.code!=='23505') return api(result.error.code==='42501'?403:400,'saveFailed');
  return api(200,'saved');
}
