import 'server-only';
import {connected,supabase} from './supabase/server';
import {demo,demoCanRead,demoClass} from './demo';
import {bookColumns} from './catalog';
import type {Announcement,Book,Bookmark,Course,CourseBook,CourseClass,Profile,Progress} from './types';

type Notification={id:string;announcement_id:string;read_at:string|null};
type Data={progress:Progress[];bookmarks:Bookmark[];favorites:string[];courses:Course[];classes:CourseClass[];
  assignments:CourseBook[];books:Book[];announcements:Announcement[];notifications:Notification[]};
export async function readingData(profile:Profile):Promise<Data>{
  if(!connected){
    const state=demo();
    const classes=state.classes.filter(cl=>demoClass(profile,cl.id));
    const courses=state.courses.filter(c=>profile.role==='admin'||classes.some(cl=>cl.course_id===c.id));
    return {
      progress:[...state.progress.values()].filter(p=>p.user_id===profile.id).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)),
      bookmarks:[...state.bookmarks.values()].filter(p=>p.user_id===profile.id),
      favorites:[...state.favorites].filter(f=>f.startsWith(profile.id+':')).map(f=>f.split(':')[1]),
      courses,classes,assignments:state.assignments.filter(a=>a.class_id?classes.some(c=>c.id===a.class_id):courses.some(c=>a.course_id===c.id)),
      books:state.books.filter(b=>demoCanRead(profile,b)|| (b.status==='published'&&b.public_metadata)),
      announcements:state.announcements.filter(a=>a.published),
      notifications:state.announcements.filter(a=>a.published).map(a=>({id:a.id,announcement_id:a.id,read_at:state.notifications.has(profile.id+':'+a.id)?a.created_at:null}))
    };
  }
  const db=await supabase();
  const [p,b,f,c,cl,a,s,n]=await Promise.all([
    db.from('reading_progress').select('*').eq('user_id',profile.id).order('updated_at',{ascending:false}).limit(200),
    db.from('bookmarks').select('book_id,page,note,created_at').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(200),
    db.from('favorites').select('book_id').eq('user_id',profile.id).limit(200),
    db.from('courses').select('*').order('code'),db.from('classes').select('*').order('name'),
    db.from('course_books').select('*').limit(500),db.from('announcements').select('*').eq('published',true).order('created_at',{ascending:false}).limit(30),
    db.from('notifications').select('id,announcement_id,read_at').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(100)
  ]);
  for(const result of [p,b,f,c,cl,a,s,n]) if(result.error) throw result.error;
  const ids=[...new Set([...(p.data??[]),...(b.data??[]),...(f.data??[]),...(a.data??[])].map(r=>String(r.book_id)))];
  const chunks=await Promise.all(Array.from({length:Math.ceil(ids.length/60)},(_,i)=>db.from('books').select(bookColumns).in('id',ids.slice(i*60,i*60+60))));
  for(const result of chunks) if(result.error) throw result.error;
  const books=chunks.flatMap(r=>(r.data??[]) as unknown as Omit<Book,'category_ids'>[]).map(book=>({...book,category_ids:[]}));
  return {progress:(p.data??[]) as Progress[],bookmarks:(b.data??[]) as Bookmark[],favorites:(f.data??[]).map(x=>x.book_id),
    courses:(c.data??[]) as Course[],classes:(cl.data??[]) as CourseClass[],assignments:(a.data??[]) as CourseBook[],books,
    announcements:(s.data??[]) as Announcement[],notifications:(n.data??[]) as Notification[]};
}
export async function bookReading(profile:Profile,book:Book){
  if(!connected){
    const key=profile.id+':'+book.id;
    return {record:demo().progress.get(key),saved:demo().favorites.has(key),bookmarks:[...demo().bookmarks.values()].filter(b=>b.user_id===profile.id&&b.book_id===book.id)};
  }
  const db=await supabase();
  const [r,f,b]=await Promise.all([
    db.from('reading_progress').select('*').eq('user_id',profile.id).eq('book_id',book.id).maybeSingle(),
    db.from('favorites').select('book_id').eq('user_id',profile.id).eq('book_id',book.id).maybeSingle(),
    db.from('bookmarks').select('book_id,page,note,created_at').eq('user_id',profile.id).eq('book_id',book.id).order('page')
  ]);
  for(const result of [r,f,b]) if(result.error) throw result.error;
  return {record:r.data as Progress|undefined,saved:!!f.data,bookmarks:(b.data??[]) as Bookmark[]};
}
export async function bookCourses(book:Book){
  if(!connected)return demo().courses.filter(c=>demo().assignments.some(a=>a.book_id===book.id&&a.course_id===c.id));
  const db=await supabase();
  const links=await db.from('course_books').select('course_id').eq('book_id',book.id);
  if(links.error) throw links.error;
  if(!links.data.length) return [];
  const result=await db.from('courses').select('*').in('id',[...new Set(links.data.map(l=>l.course_id))]);
  if(result.error)throw result.error;
  return result.data as Course[];
}
