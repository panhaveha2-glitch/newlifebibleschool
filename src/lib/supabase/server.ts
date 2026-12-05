import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {createClient} from '@supabase/supabase-js';
import {cookies,headers} from 'next/headers';
import {cookieFlags,EMBED_COOKIE,isEmbeddedRequest} from '@/lib/auth/cookies';

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined;
export const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined;
export const connected = Boolean(supabaseUrl && publishableKey);
export function serviceKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || undefined;
}
export function hasServiceKey() {
  return Boolean(supabaseUrl && serviceKey());
}
export async function supabase() {
  if (!supabaseUrl || !publishableKey) throw new Error('Supabase is not configured');
  const [jar,hdrs] = await Promise.all([cookies(),headers()]);
  const https = process.env.VERCEL === '1' || (process.env.APP_ORIGIN ?? '').trim().startsWith('https:');
  const embedded = https && isEmbeddedRequest(hdrs, jar.get(EMBED_COOKIE)?.value === '1');
  const flags = cookieFlags(https, embedded);
  return createServerClient(supabaseUrl,publishableKey,{
    cookies:{
      getAll:()=>jar.getAll(),
      setAll(values){try{for(const {name,value,options} of values) jar.set(name,value,{...options,...flags});}catch{/* Proxy refreshes cookies for server components. */}}
    }
  });
}
export function service() {
  const key=serviceKey();
  if(!supabaseUrl || !key) throw new Error('Supabase server key is not configured');
  return createClient(supabaseUrl,key,{auth:{autoRefreshToken:false,persistSession:false}});
}
