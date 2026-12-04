import {cookies} from 'next/headers';
import {z} from 'zod';
import {api,configuredOrigin,isHttpsOrigin,privateHeaders,rate,trusted} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {connected,supabase} from '@/lib/supabase/server';
import {demo,demoEnabled,demoToken} from '@/lib/demo';
import {password,roleSchema} from '@/lib/validation/security';

const schema=z.discriminatedUnion('mode',[
  z.object({mode:z.literal('login'),email:z.email().max(254),password:z.string().min(1).max(256),portal:roleSchema.optional()}),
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
    const secure=isHttpsOrigin(request.url);
    for(const [key,value] of [['nlbs_locale',profile.locale],['nlbs_theme',profile.theme]]){
      if(!jar.has(key))jar.set(key,value,{path:'/',sameSite:'lax',secure,maxAge:31536000});
    }
    return answer(values.portal==='student'?'/dashboard':destination(profile.role));
  }catch{return api(503,'failed');}
}
