import 'server-only';
import {createHash} from 'node:crypto';
import {cookies,headers} from 'next/headers';
import {service,connected} from '@/lib/supabase/server';
import {cookieFlags as buildCookieFlags,EMBED_COOKIE,isEmbeddedRequest} from '@/lib/auth/cookies';
import {resolveAppOrigin,sameOrigin} from '@/lib/validation/security';

export const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export function api(status:number,code:string){
  return Response.json({code},{status,headers:privateHeaders});
}
export function configuredOrigin(){
  return resolveAppOrigin(process.env);
}
export function isHttpsOrigin(fallbackUrl?:string){
  const origin=configuredOrigin() || fallbackUrl || '';
  return process.env.VERCEL==='1' || origin.startsWith('https:');
}
export function cookieFlags(https:boolean,embedded=false){
  return buildCookieFlags(https,embedded);
}
export async function requestCookieFlags(request?:Request){
  const https=isHttpsOrigin(request?.url);
  if(!https) return buildCookieFlags(false,false);
  const jar=await cookies();
  const hdrs=request?request.headers:await headers();
  return buildCookieFlags(true,isEmbeddedRequest(hdrs,jar.get(EMBED_COOKIE)?.value==='1'));
}
export function trusted(request:Request){
  return sameOrigin(request.url,request.headers.get('origin'),configuredOrigin(),connected && process.env.NODE_ENV==='production');
}
export async function rate(scope:string,identity:string,limit:number){
  if(!connected) return true;
  const key=createHash('sha256').update(identity).digest('hex');
  const result=await service().rpc('consume_rate',{scope_arg:scope,bucket_arg:key,limit_arg:limit});
  return !result.error && result.data===true;
}
