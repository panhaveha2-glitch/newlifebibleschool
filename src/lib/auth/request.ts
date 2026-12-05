import 'server-only';
import {createHash} from 'node:crypto';
import {service,connected} from '@/lib/supabase/server';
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
export function cookieFlags(https:boolean){
  return https
    ? {sameSite:'none' as const,secure:true,partitioned:true}
    : {sameSite:'lax' as const,secure:false};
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
