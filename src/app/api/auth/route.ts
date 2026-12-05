import {cookies} from 'next/headers';
import {z} from 'zod';
import {api,configuredOrigin,cookieFlags,isHttpsOrigin,privateHeaders,rate,trusted} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {connected,service,supabase} from '@/lib/supabase/server';
import {demo,demoEnabled,demoToken} from '@/lib/demo';
import {normalizePhone,password,roleSchema,safeNextPath} from '@/lib/validation/security';

const schema=z.discriminatedUnion('mode',[
  z.object({mode:z.literal('student'),name:z.string().trim().min(1).max(120),phone:z.string().trim().min(6).max(32),next:z.string().max(200).optional()}),
  z.object({mode:z.literal('login'),email:z.email().max(254),password:z.string().min(1).max(256),portal:roleSchema.optional(),next:z.string().max(200).optional()}),
  z.object({mode:z.literal('forgot'),email:z.email().max(254)}),
  z.object({mode:z.literal('reset'),password}),
  z.object({mode:z.literal('demo'),role:roleSchema}),
  z.object({mode:z.literal('logout')})
]);
const destination=(role:string)=>role==='admin'?'/admin':role==='teacher'?'/teacher':'/dashboard';

export async function POST(request:Request){
  if(!trusted(request)) return api(403,'error403');
  const body=schema.safeParse(await request.json().catch(()=>null));
  if(!body.success) return api(400,'invalid');
  const values=body.data;
  const jar=await cookies();
  const answer=(path:string)=>Response.json({path},{headers:privateHeaders});
  try{
    if(values.mode==='logout'){
      const token=jar.get('nlbs_demo')?.value;
      if(token && await demoEnabled()) demo().tokens.delete(token);
      jar.delete('nlbs_demo');
      jar.delete('nlbs_reset');
      if(connected){const {error}=await (await supabase()).auth.signOut({scope:'local'});if(error)return api(503,'failed');}
      return answer('/');
    }
    if(values.mode==='demo'){
      if(!await demoEnabled()) return api(403,'error403');
      const profile=demo().profiles.find(p=>p.role===values.role&&!p.suspended);
      if(!profile) return api(403,'authError');
      jar.set('nlbs_demo',demoToken(profile.id),{path:'/',httpOnly:true,sameSite:'lax',maxAge:28800});
      return answer(destination(profile.role));
    }
    if(!connected) return api(503,'connectionRequired');
    const db=await supabase();
    if(values.mode==='reset'){
      const profile=await currentProfile();
      if(!profile || jar.get('nlbs_reset')?.value!==profile.id) return api(403,'resetExpired');
      if(!await rate('reset',profile.id,6)) return api(429,'rate');
      const {error}=await db.auth.updateUser({password:values.password});
      if(error) return api(400,'invalid');
      jar.delete('nlbs_reset');
      return answer(destination(profile.role));
    }
    if(values.mode==='student'){
      const phone=normalizePhone(values.phone);
      if(!phone) return api(400,'invalid');
      const ip=request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip')?.trim() || 'unknown';
      if(!await rate('student-ip',ip,20) || !await rate('student-phone',phone,8)) return api(429,'rate');
      const dbAdmin=service();
      const internalEmail='student.'+phone+'@phone.newlifebibleschool.org';
      let userEmail=internalEmail;
      let locale='en';
      let theme='system';

      const existing=await dbAdmin.from('profiles').select('id,role,suspended,locale,theme,display_name').eq('student_id',phone).maybeSingle();
      if(existing.error) return api(503,'failed');
      if(existing.data){
        if(existing.data.suspended) return api(401,'authError');
        if(existing.data.role!=='student') return api(403,'error403');
        const uid=existing.data.id;
        locale=existing.data.locale;
        theme=existing.data.theme;
        const found=await dbAdmin.auth.admin.getUserById(uid);
        if(found.error || !found.data.user?.email) return api(503,'failed');
        userEmail=found.data.user.email;
        if(existing.data.display_name!==values.name){
          await dbAdmin.from('profiles').update({display_name:values.name}).eq('id',uid);
        }
      }else{
        const created=await dbAdmin.auth.admin.createUser({
          email:internalEmail,
          email_confirm:true,
          user_metadata:{display_name:values.name,phone}
        });
        if(!created.error && created.data.user){
          await dbAdmin.from('profiles').update({display_name:values.name,student_id:phone}).eq('id',created.data.user.id);
        }else{
          // Handle race condition if another tab created the exact same student simultaneously.
          const retry=await dbAdmin.from('profiles').select('id,role,suspended,locale,theme').eq('student_id',phone).maybeSingle();
          if(retry.error || !retry.data || retry.data.suspended || retry.data.role!=='student') return api(401,'authError');
          const uid=retry.data.id;
          locale=retry.data.locale;
          theme=retry.data.theme;
          const found=await dbAdmin.auth.admin.getUserById(uid);
          if(found.error || !found.data.user?.email) return api(503,'failed');
          userEmail=found.data.user.email;
        }
      }
      const link=await dbAdmin.auth.admin.generateLink({type:'magiclink',email:userEmail});
      const tokenHash=link.data?.properties?.hashed_token;
      if(link.error || !tokenHash) return api(503,'failed');
      const verified=await db.auth.verifyOtp({token_hash:tokenHash,type:'magiclink'});
      if(verified.error || !verified.data.user) return api(401,'authError');
      const flags=cookieFlags(isHttpsOrigin(request.url));
      for(const [key,value] of [['nlbs_locale',locale],['nlbs_theme',theme]]){
        if(!jar.has(key))jar.set(key,value,{path:'/',...flags,maxAge:31536000});
      }
      return answer(safeNextPath(values.next) ?? '/library');
    }
    const email=values.email.trim().toLowerCase();
    if(!await rate(values.mode,email,values.mode==='login'?8:3)) return api(429,'rate');
    if(values.mode==='forgot'){
      const origin=configuredOrigin() || new URL(request.url).origin;
      await db.auth.resetPasswordForEmail(email,{redirectTo:new URL('/auth/callback',origin).href});
      return api(200,'resetSent');
    }
    const {data,error}=await db.auth.signInWithPassword({email,password:values.password});
    if(error || !data.user) return api(401,'authError');
    const {data:profile}=await db.from('profiles').select('role,locale,theme').eq('id',data.user.id).eq('suspended',false).maybeSingle();
    if(!profile){await db.auth.signOut({scope:'local'});return api(401,'authError');}
    if((values.portal==='admin'&&profile.role!=='admin')||(values.portal==='teacher'&&profile.role!=='teacher')){
      await db.auth.signOut({scope:'local'});
      return api(403,'error403');
    }
    const flags=cookieFlags(isHttpsOrigin(request.url));
    for(const [key,value] of [['nlbs_locale',profile.locale],['nlbs_theme',profile.theme]]){
      if(!jar.has(key))jar.set(key,value,{path:'/',...flags,maxAge:31536000});
    }
    const nextPath=safeNextPath(values.next);
    if(values.portal==='student') return answer(nextPath ?? '/dashboard');
    if(profile.role==='student' && nextPath) return answer(nextPath);
    return answer(destination(profile.role));
  }catch{return api(503,'failed');}
}
