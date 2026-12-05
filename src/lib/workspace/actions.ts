'use server';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {currentProfile} from '@/lib/auth/session';
import {configuredOrigin,cookieFlags,isHttpsOrigin,rate} from '@/lib/auth/request';
import {demo,demoCanRead,demoClass} from '@/lib/demo';
import {connected,service,supabase} from '@/lib/supabase/server';
import {date,roleSchema,slug,uuid} from '@/lib/validation/security';

export type FormResult={code:string; stamp?:number};
const label=z.string().trim().min(1).max(160);
const titles={title_en:label,title_km:label};
const nullableUuid=z.union([uuid,z.literal('')]).transform(value=>value||null);
const intent=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('profile'),name:label,locale:z.enum(['en','km']),theme:z.enum(['system','light','dark'])}),
  z.object({kind:z.literal('notification'),id:uuid}),
  z.object({kind:z.literal('bookStatus'),id:uuid,status:z.enum(['draft','published','archived'])}),
  z.object({kind:z.literal('category'),id:nullableUuid,slug,name_en:label,name_km:label}),
  z.object({kind:z.literal('course'),id:nullableUuid,code:z.string().trim().min(1).max(40),...titles,description:z.string().max(4000)}),
  z.object({kind:z.literal('class'),id:nullableUuid,course_id:uuid,semester_id:nullableUuid,name:label}),
  z.object({kind:z.literal('year'),name:label,starts_on:date,ends_on:date}),
  z.object({kind:z.literal('semester'),academic_year_id:uuid,name:label,starts_on:date,ends_on:date}),
  z.object({kind:z.literal('enroll'),class_id:uuid,user:uuid,enabled:z.enum(['yes','no'])}),
  z.object({kind:z.literal('assignTeacher'),class_id:uuid,user:uuid,enabled:z.enum(['yes','no'])}),
  z.object({kind:z.literal('assignment'),course_id:uuid,class_id:nullableUuid,book_id:uuid,required:z.enum(['yes','no'])}),
  z.object({kind:z.literal('removeAssignment'),id:uuid}),
  z.object({kind:z.literal('grant'),user_id:uuid,book_id:uuid,expires:z.union([date,z.literal('')]),enabled:z.enum(['yes','no'])}),
  z.object({kind:z.literal('invite'),email:z.email().max(254),name:label}),
  z.object({kind:z.literal('person'),id:uuid,name:label,student_id:z.string().max(80),role:roleSchema}),
  z.object({kind:z.literal('suspend'),id:uuid,suspended:z.enum(['yes','no'])}),
  z.object({kind:z.literal('announcement'),id:nullableUuid,...titles,body_en:z.string().trim().min(1).max(5000),body_km:z.string().trim().min(1).max(5000),published:z.enum(['yes','no'])}),
  z.object({kind:z.literal('settings'),contact_email:z.union([z.email().max(254),z.literal('')]),downloads_enabled:z.enum(['yes','no'])})
]);
type Intent=z.infer<typeof intent>;
const stamp=(code:string):FormResult=>({code,stamp:Date.now()});
const now=()=>new Date().toISOString();

export async function workspaceAction(_previous:FormResult,form:FormData):Promise<FormResult>{
  const profile=await currentProfile();
  if(!profile)return stamp('error403');
  const parsed=intent.safeParse(Object.fromEntries(form.entries()));
  if(!parsed.success)return stamp('invalid');
  const input=parsed.data;
  const personal=input.kind==='profile'||input.kind==='notification';
  if(!personal && profile.role!=='admin' && !(profile.role==='teacher'&&['assignment','removeAssignment'].includes(input.kind)))return stamp('error403');
  if('ends_on' in input&&input.ends_on<input.starts_on)return stamp('invalid');
  if((input.kind==='person'||input.kind==='suspend')&&input.id===profile.id)return stamp('error403');
  try{
    if(!await rate(input.kind==='invite'?'invites':'workspace',profile.id,input.kind==='invite'?8:60))return stamp('rate');
    const code=connected?await connectedMutation(profile.id,input):demoMutation(profile.id,input);
    if(code==='saved'||code==='invited'){
      if(input.kind==='profile'){
        const jar=await cookies(),flags=cookieFlags(isHttpsOrigin());
        for(const [key,value] of [['nlbs_locale',input.locale],['nlbs_theme',input.theme]])jar.set(key,value,{path:'/',...flags,maxAge:31536000});
      }
      revalidatePath('/','layout');
    }
    return stamp(code);
  }catch{return stamp('failed');}
}

async function connectedMutation(actor:string,v:Intent){
  const db=await supabase();
  switch(v.kind){
    case 'profile': return (await db.rpc('update_profile',{target:actor,fields:{display_name:v.name,locale:v.locale,theme:v.theme}})).error?'saveFailed':'saved';
    case 'notification': return (await db.from('notifications').update({read_at:now()}).eq('id',v.id).eq('user_id',actor)).error?'saveFailed':'saved';
    case 'bookStatus': {
      const {data,error}=await db.from('books').update({status:v.status}).eq('id',v.id).select('id').maybeSingle();
      return error||!data?'saveFailed':'saved';
    }
    case 'category': case 'course': case 'class': case 'year': case 'semester': case 'announcement': {
      const {kind,...fields}=v;
      const table={category:'categories',course:'courses',class:'classes',year:'academic_years',semester:'semesters',announcement:'announcements'}[kind];
      const {id,...record}=fields as {id?:string|null;published?:string};
      const values={...record,...(v.kind==='announcement'?{published:v.published==='yes'}:{})};
      const result=id?await db.from(table).update(values).eq('id',id):await db.from(table).insert(values);
      return result.error?'saveFailed':'saved';
    }
    case 'enroll': case 'assignTeacher': {
      const table=v.kind==='enroll'?'enrollments':'teacher_assignments';
      const foreign=v.kind==='enroll'?'student_id':'teacher_id';
      const row={class_id:v.class_id,[foreign]:v.user};
      if(v.enabled==='yes'){
        const person=await db.from('profiles').select('id').eq('id',v.user).eq('role',v.kind==='enroll'?'student':'teacher').maybeSingle();
        if(person.error||!person.data)return 'invalid';
      }
      const result=v.enabled==='yes'?await db.from(table).upsert(row,{ignoreDuplicates:true}):await db.from(table).delete().match(row);
      return result.error?'saveFailed':'saved';
    }
    case 'assignment': {
      const result=await db.from('course_books').insert({course_id:v.course_id,class_id:v.class_id,book_id:v.book_id,required:v.required==='yes',assigned_by:actor});
      return result.error?'saveFailed':'saved';
    }
    case 'removeAssignment': {
      const result=await db.from('course_books').delete().eq('id',v.id);
      return result.error?'saveFailed':'saved';
    }
    case 'grant': {
      const key={user_id:v.user_id,book_id:v.book_id};
      const result=v.enabled==='yes'?await db.from('book_permissions').upsert({...key,granted_by:actor,expires_at:v.expires?new Date(v.expires+'T23:59:59Z').toISOString():null}):await db.from('book_permissions').delete().match(key);
      return result.error?'saveFailed':'saved';
    }
    case 'invite': {
      const origin=configuredOrigin();
      if(!origin)return 'connectionRequired';
      const dbAdmin=service();
      const result=await dbAdmin.auth.admin.inviteUserByEmail(v.email,{redirectTo:new URL('/auth/callback',origin).href,data:{display_name:v.name}});
      if(result.error)return 'saveFailed';
      await dbAdmin.from('audit_logs').insert({actor_id:actor,table_name:'profiles',action:'INVITE',target:{id:result.data.user.id}});
      return 'invited';
    }
    case 'person': {
      const result=await db.rpc('update_profile',{target:v.id,fields:{display_name:v.name,student_id:v.student_id,role:v.role}});
      return result.error?'saveFailed':'saved';
    }
    case 'suspend': {
      const result=await db.rpc('update_profile',{target:v.id,fields:{suspended:v.suspended==='yes'}});
      return result.error?'saveFailed':'saved';
    }
    case 'settings': {
      const result=await db.rpc('save_settings',{contact:v.contact_email,downloads:v.downloads_enabled==='yes'});
      return result.error?'saveFailed':'saved';
    }
  }
}

function demoMutation(actor:string,v:Intent){
  const s=demo(),profile=s.profiles.find(p=>p.id===actor);
  if(!profile)return 'error403';
  if(v.kind==='profile'){Object.assign(profile,{display_name:v.name,locale:v.locale,theme:v.theme});return 'saved';}
  if(v.kind==='notification'){if(!s.announcements.some(a=>a.id===v.id&&a.published))return 'missing';s.notifications.add(actor+':'+v.id);return 'saved';}
  let tableName:string=v.kind;
  switch(v.kind){
    case 'bookStatus':{
      const book=s.books.find(b=>b.id===v.id);
      if(!book||v.status==='published'&&!book.has_pdf)return 'saveFailed';
      book.status=v.status;book.updated_at=now();book.published_at=v.status==='published'?(book.published_at??now()):null;tableName='books';break;
    }
    case 'category':{
      if(s.categories.some(c=>c.slug===v.slug&&c.id!==v.id))return 'saveFailed';
      const value={id:v.id??randomUUID(),slug:v.slug,name_en:v.name_en,name_km:v.name_km};
      if(v.id) s.categories=s.categories.map(c=>c.id===v.id?value:c);else s.categories.push(value);
      break;
    }
    case 'course':{
      if(s.courses.some(c=>c.code===v.code&&c.id!==v.id))return 'saveFailed';
      const value={id:v.id??randomUUID(),code:v.code,title_en:v.title_en,title_km:v.title_km,description:v.description};
      if(v.id)s.courses=s.courses.map(c=>c.id===v.id?value:c);else s.courses.push(value);
      break;
    }
    case 'class':{
      if(!s.courses.some(c=>c.id===v.course_id)||v.semester_id&&!s.terms.some(term=>term.id===v.semester_id))return 'invalid';
      const value={id:v.id??randomUUID(),course_id:v.course_id,semester_id:v.semester_id,name:v.name};
      if(v.id)s.classes=s.classes.map(c=>c.id===v.id?value:c);else s.classes.push(value);
      break;
    }
    case 'year': s.years.push({id:randomUUID(),name:v.name,starts_on:v.starts_on,ends_on:v.ends_on});break;
    case 'semester': s.terms.push({id:randomUUID(),academic_year_id:v.academic_year_id,name:v.name,starts_on:v.starts_on,ends_on:v.ends_on});break;
    case 'enroll':{
      if(!s.classes.some(c=>c.id===v.class_id)||!s.profiles.some(p=>p.id===v.user&&p.role==='student'))return 'invalid';
      s.enrollments=s.enrollments.filter(e=>!(e.class_id===v.class_id&&e.student_id===v.user));
      if(v.enabled==='yes')s.enrollments.push({class_id:v.class_id,student_id:v.user});
      break;
    }
    case 'assignTeacher':{
      if(!s.classes.some(c=>c.id===v.class_id)||!s.profiles.some(p=>p.id===v.user&&p.role==='teacher'))return 'invalid';
      s.teachers=s.teachers.filter(e=>!(e.class_id===v.class_id&&e.teacher_id===v.user));
      if(v.enabled==='yes')s.teachers.push({class_id:v.class_id,teacher_id:v.user});
      break;
    }
    case 'assignment':{
      const target=s.books.find(b=>b.id===v.book_id);
      if(!target||!s.courses.some(c=>c.id===v.course_id)||v.class_id&&!s.classes.some(c=>c.id===v.class_id&&c.course_id===v.course_id))return 'invalid';
      if(profile.role==='teacher'&&(!v.class_id||!demoClass(profile,v.class_id)||!demoCanRead(profile,target)))return 'error403';
      if(s.assignments.some(a=>a.course_id===v.course_id&&a.class_id===v.class_id&&a.book_id===v.book_id))return 'saveFailed';
      s.assignments.push({id:randomUUID(),course_id:v.course_id,class_id:v.class_id,book_id:v.book_id,required:v.required==='yes',assigned_by:actor});
      break;
    }
    case 'removeAssignment':{
      const target=s.assignments.find(a=>a.id===v.id);
      if(!target||(profile.role==='teacher'&&(!target.class_id||!demoClass(profile,target.class_id)||target.assigned_by!==actor)))return 'error403';
      s.assignments=s.assignments.filter(a=>a.id!==v.id);
      break;
    }
    case 'grant':{
      if(!s.books.some(b=>b.id===v.book_id)||!s.profiles.some(p=>p.id===v.user_id))return 'invalid';
      const key=v.user_id+':'+v.book_id;
      if(v.enabled==='yes')s.permissions.set(key,v.expires?new Date(v.expires+'T23:59:59Z').toISOString():null);else s.permissions.delete(key);
      break;
    }
    case 'invite': return 'connectionRequired';
    case 'person': case 'suspend':{
      const target=s.profiles.find(p=>p.id===v.id);if(!target)return 'missing';
      if(v.kind==='person')Object.assign(target,{display_name:v.name,role:v.role,student_id:v.student_id||null});else target.suspended=v.suspended==='yes';
      tableName='profiles';break;
    }
    case 'announcement':{
      const row={id:v.id??randomUUID(),title_en:v.title_en,title_km:v.title_km,body_en:v.body_en,body_km:v.body_km,published:v.published==='yes',created_at:now()};
      if(v.id)s.announcements=s.announcements.map(a=>a.id===v.id?{...row,created_at:a.created_at}:a);else s.announcements.unshift(row);
      break;
    }
    case 'settings':s.settings={contact_email:v.contact_email,downloads_enabled:v.downloads_enabled==='yes'};break;
  }
  s.audits.unshift({id:Date.now()+s.audits.length,table_name:tableName,action:'UPDATE',created_at:now()});
  return 'saved';
}
