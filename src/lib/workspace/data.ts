import 'server-only';
import {adminBooks,catalog} from '@/lib/catalog';
import {demo} from '@/lib/demo';
import {connected,supabase} from '@/lib/supabase/server';
import type {Announcement,Course,CourseBook,CourseClass,Profile,Progress} from '@/lib/types';

type Audit={id:number;table_name:string;action:string;created_at:string};
type Permission={user_id:string;book_id:string;expires_at:string|null};
type Term={id:string;name:string;academic_year_id?:string;starts_on:string;ends_on:string};
type Metrics={students:number;teachers:number;books:number;publishedBooks:number;courses:number;activeReaders:number;mostRead:{book_id:string;reads:number}[]};

export async function people():Promise<Profile[]>{
  if(!connected)return [...demo().profiles].sort((a,b)=>a.display_name.localeCompare(b.display_name));
  const {data,error}=await (await supabase()).from('profiles').select('*').order('display_name').limit(1000);
  if(error)throw error;return data as Profile[];
}
export async function progressRows(owner?:string):Promise<Progress[]>{
  if(!connected)return [...demo().progress.values()].filter(row=>!owner||row.user_id===owner).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).slice(0,100);
  let query=(await supabase()).from('reading_progress').select('*').order('updated_at',{ascending:false}).limit(100);
  if(owner)query=query.eq('user_id',owner);
  const result=await query;
  if(result.error)throw result.error;return result.data as Progress[];
}
export async function permissions():Promise<Permission[]>{
  if(!connected)return [...demo().permissions.entries()].map(([key,expires_at])=>{const [user_id,book_id]=key.split(':');return {user_id,book_id,expires_at};});
  const {data,error}=await (await supabase()).from('book_permissions').select('user_id,book_id,expires_at').limit(1000);
  if(error)throw error;return data as Permission[];
}
export async function administrationOverview(){
  const books=await adminBooks();
  if(!connected){
    const state=demo(),sessions=[...state.sessions.values()];
    const counts=new Map<string,number>();
    for(const row of sessions)counts.set(row.book_id,(counts.get(row.book_id)??0)+1);
    const metrics:Metrics={students:state.profiles.filter(p=>p.role==='student').length,teachers:state.profiles.filter(p=>p.role==='teacher').length,
      books:books.length,publishedBooks:books.filter(b=>b.status==='published').length,courses:state.courses.length,
      activeReaders:new Set(sessions.filter(row=>Date.now()-Date.parse(row.started_at)<30*86400_000).map(row=>row.user_id)).size,
      mostRead:[...counts].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([book_id,reads])=>({book_id,reads}))};
    return {books,metrics,audit:state.audits.slice(0,10)};
  }
  const db=await supabase();
  const [stats,logs]=await Promise.all([db.rpc('admin_metrics'),db.from('audit_logs').select('id,table_name,action,created_at').order('id',{ascending:false}).limit(15)]);
  if(stats.error||logs.error)throw stats.error??logs.error;
  return {books,metrics:stats.data as Metrics,audit:logs.data as Audit[]};
}
export async function courseAdmin(){
  if(!connected){
    const state=demo();
    return {courses:state.courses,classes:state.classes,years:state.years as Term[],terms:state.terms as Term[],
      assignments:state.assignments,enrollments:state.enrollments,teachers:state.teachers};
  }
  const db=await supabase();
  const [courses,classes,years,terms,assignments,enrollments,teachers]=await Promise.all([
    db.from('courses').select('*').order('code'),db.from('classes').select('*').order('name'),
    db.from('academic_years').select('*').order('starts_on',{ascending:false}),db.from('semesters').select('*').order('starts_on',{ascending:false}),
    db.from('course_books').select('*'),db.from('enrollments').select('*'),db.from('teacher_assignments').select('*')]);
  for(const r of [courses,classes,years,terms,assignments,enrollments,teachers])if(r.error)throw r.error;
  return {courses:courses.data as Course[],classes:classes.data as CourseClass[],years:years.data as Term[],
    terms:terms.data as Term[],assignments:assignments.data as CourseBook[],
    enrollments:enrollments.data as {class_id:string;student_id:string}[],teachers:teachers.data as {class_id:string;teacher_id:string}[]};
}
export async function announcementsAdmin():Promise<Announcement[]>{
  if(!connected)return demo().announcements;
  const {data,error}=await (await supabase()).from('announcements').select('*').order('created_at',{ascending:false}).limit(100);
  if(error)throw error;return data as Announcement[];
}
export async function settingsAdmin(){
  if(!connected)return demo().settings;
  const {data,error}=await (await supabase()).from('platform_settings').select('key,value');
  if(error)throw error;
  return {contact_email:String(data.find(row=>row.key==='contact_email')?.value??''),downloads_enabled:data.find(row=>row.key==='downloads_enabled')?.value===true};
}
export async function teacherData(profile:Profile){
  if(!connected){
    const state=demo();
    const classIds=state.teachers.filter(a=>a.teacher_id===profile.id).map(a=>a.class_id);
    const classes=state.classes.filter(cl=>classIds.includes(cl.id));
    const progress=(await progressRows()).filter(p=>classes.some(cl=>state.enrollments.some(e=>e.student_id===p.user_id&&e.class_id===cl.id)&&state.assignments.some(a=>a.book_id===p.book_id&&a.course_id===cl.course_id&&(!a.class_id||a.class_id===cl.id))));
    return {classes,progress,profiles:state.profiles};
  }
  const db=await supabase();
  const [classes,progress,profiles]=await Promise.all([db.from('classes').select('*').order('name'),db.from('reading_progress').select('*').neq('user_id',profile.id).order('updated_at',{ascending:false}).limit(100),people()]);
  if(classes.error||progress.error)throw classes.error??progress.error;
  return {classes:classes.data as CourseClass[],progress:progress.data as Progress[],profiles};
}
export async function teachingBooks(){
  return (await catalog({limit:100})).books;
}
