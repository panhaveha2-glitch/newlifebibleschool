import 'server-only';
import {randomUUID} from 'node:crypto';
import {headers} from 'next/headers';
import categories from './categories.json';
import {sampleBooks,sampleProfiles,sampleCourse,sampleClass} from './sample';
import type {Announcement, Bookmark, Book, Category, Course, CourseBook, CourseClass, Profile, Progress} from './types';
import {connected} from './supabase/server';
import {loadLocalBooks} from './local-books';

type Demo = {
  profiles: Profile[]; books: Book[]; categories: Category[]; courses: Course[]; classes: CourseClass[];
  permissions: Map<string, string|null>; assignments: CourseBook[]; enrollments: {class_id:string;student_id:string}[];
  teachers: {class_id:string;teacher_id:string}[]; progress: Map<string,Progress>;
  bookmarks: Map<string,Bookmark & {user_id:string}>; favorites: Set<string>; sessions: Map<string,{book_id:string;user_id:string;started_at:string}>;
  announcements: Announcement[]; notifications: Set<string>; audits: {id:number;table_name:string;action:string;created_at:string}[];
  years: Record<string,string>[]; terms: Record<string,string>[]; settings: {contact_email:string;downloads_enabled:boolean};
  assets: Map<string,{bytes:Uint8Array;type:string}>;
  contents: Map<string,{title:string;page:number}[]>;
  tokens: Map<string,{id:string; expires:number}>;
};
const globalState=globalThis as typeof globalThis & {nlbsDemo?:Demo};
export function demo():Demo {
  if(globalState.nlbsDemo)return globalState.nlbsDemo;
  const local=loadLocalBooks();
  return globalState.nlbsDemo = {
    books:[...structuredClone(sampleBooks),...local.books],profiles:structuredClone(sampleProfiles),categories:structuredClone(categories),
    courses:[sampleCourse],classes:[sampleClass],permissions:new Map(),assignments:[{
      id:'60000000-0000-4000-8000-000000000001',course_id:sampleCourse.id,class_id:sampleClass.id,
      book_id:sampleBooks[0].id,required:true,assigned_by:sampleProfiles[2].id
    }],enrollments:[{class_id:sampleClass.id,student_id:sampleProfiles[0].id}],
    teachers:[{class_id:sampleClass.id,teacher_id:sampleProfiles[1].id}],progress:new Map(),favorites:new Set(),
    bookmarks:new Map(),sessions:new Map(),announcements:[],notifications:new Set(),audits:[],years:[],terms:[],
    settings:{contact_email:'',downloads_enabled:false},assets:local.assets,contents:new Map(),tokens:new Map()
  };
}
export async function demoEnabled() {
  if (connected || process.env.NLBS_DEMO !== '1' || process.env.VERCEL) return false;
  const host=(await headers()).get('host') || '';
  return /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
}
export function demoToken(id:string) {
  const token=randomUUID();
  for(const [key,value] of demo().tokens) if (value.expires<Date.now()) demo().tokens.delete(key);
  demo().tokens.set(token,{id,expires:Date.now()+8*3600_000});
  return token;
}
export function demoClass(profile:Profile,classId:string) {
  if(profile.suspended) return false;
  return profile.role==='admin' || (profile.role==='teacher'
    ? demo().teachers.some(row=>row.class_id===classId && row.teacher_id===profile.id)
    : demo().enrollments.some(row=>row.class_id===classId && row.student_id===profile.id));
}
export function demoCanRead(profile:Profile|null,book:Book) {
  if(!profile || profile.suspended || !book.has_pdf) return false;
  if(profile.role==='admin') return true;
  if(book.status!=='published') return false;
  const permission=demo().permissions.get(profile.id+':'+book.id);
  return book.access_type==='school' || permission===null || (permission!==undefined && Date.parse(permission)>Date.now())
    || demo().assignments.some(row=>row.book_id===book.id && demo().classes.some(cl=>
      cl.course_id===row.course_id && (!row.class_id || row.class_id===cl.id) && demoClass(profile,cl.id)));
}
