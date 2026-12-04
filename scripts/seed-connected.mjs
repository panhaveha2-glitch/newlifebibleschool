import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const raw=process.env.NEXT_PUBLIC_SUPABASE_URL;
const serverKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!raw||!serverKey||!['127.0.0.1','localhost','[::1]'].includes(new URL(raw).hostname)) {
  throw new Error('The fixture seeder requires an explicitly configured loopback Supabase URL and local service role key.');
}
const db=createClient(raw,serverKey,{auth:{persistSession:false,autoRefreshToken:false}});
function unwrap({data,error}){if(error)throw new Error(error.message);return data;}
const tag=randomBytes(4).toString('hex');
const accounts={};
for(const [role,name] of [['student','Dara'],['teacher','Sophea'],['admin','Librarian']]){
  const email=role+'-'+tag+'@example.test';
  const password='NLBS-'+randomBytes(25).toString('base64url');
  const {user}=unwrap(await db.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:name+' (Fixture)'}}));
  unwrap(await db.from('profiles').update({role,...(role==='student'?{student_id:'TEST-'+tag}:{})}).eq('id',user.id));
  accounts[role]={id:user.id,email,password};
}
const book=randomUUID();
const slug='connected-reader-'+tag;
const object=book+'/'+randomUUID()+'.pdf';
const cover=book+'/'+randomUUID()+'.png';
unwrap(await db.storage.from('book-documents').upload(object,await readFile('fixtures/nlbs-sample.pdf'),{contentType:'application/pdf'}));
unwrap(await db.storage.from('book-covers').upload(cover,await readFile('public/images/covers/foundations-of-faith.png'),{contentType:'image/png'}));
unwrap(await db.from('books').insert({id:book,slug,title_en:'Connected Library Sample',title_km:'សៀវភៅគំរូ',
  author:'NLBS QA',language:'en',total_pages:4,pdf_path:object,cover_path:cover,pdf_uploaded_at:new Date().toISOString(),public_metadata:true,status:'published',access_type:'restricted',uploaded_by:accounts.admin.id}));
const course=unwrap(await db.from('courses').insert({code:'QA-'+tag,title_en:'Fixture Course',title_km:'វគ្គសាកល្បង'}).select('id').single());
const classRow=unwrap(await db.from('classes').insert({course_id:course.id,name:'Fixture class'}).select('id').single());
unwrap(await db.from('enrollments').insert({class_id:classRow.id,student_id:accounts.student.id}));
unwrap(await db.from('teacher_assignments').insert({class_id:classRow.id,teacher_id:accounts.teacher.id}));
console.log(JSON.stringify({slug,book,accounts},null,2));
