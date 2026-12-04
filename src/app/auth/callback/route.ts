import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {connected,supabase} from '@/lib/supabase/server';
import {configuredOrigin,isHttpsOrigin,privateHeaders} from '@/lib/auth/request';

const otp=z.object({token_hash:z.string().min(16).max(250),type:z.enum(['invite','recovery','email','signup'])});
export async function GET(request:Request){
  const url=new URL(request.url);
  const origin=configuredOrigin() || url.origin;
  const go=(path:string)=>NextResponse.redirect(new URL(path,origin),{headers:privateHeaders});
  if(!connected) return go('/login?error=resetExpired');
  const db=await supabase();
  const values=otp.safeParse(Object.fromEntries(url.searchParams));
  const code=url.searchParams.get('code');
  const result=values.success?await db.auth.verifyOtp(values.data):code&&code.length<=250?await db.auth.exchangeCodeForSession(code):null;
  if(!result || result.error || !result.data.user) return go('/login?error=resetExpired');
  if(values.success && ['email','signup'].includes(values.data.type)) return go('/dashboard');
  (await cookies()).set('nlbs_reset',result.data.user.id,{path:'/',httpOnly:true,secure:isHttpsOrigin(origin),sameSite:'lax',maxAge:1200});
  return go('/reset-password');
}
