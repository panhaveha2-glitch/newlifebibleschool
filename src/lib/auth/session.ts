import 'server-only';
import {cache} from 'react';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {connected,supabase} from '@/lib/supabase/server';
import {demo,demoEnabled} from '@/lib/demo';
import type {Profile,Role} from '@/lib/types';

export const currentProfile = cache(async ():Promise<Profile|null> => {
  if(!connected){
    if(!await demoEnabled()) return null;
    const value=(await cookies()).get('nlbs_demo')?.value;
    const session=value && demo().tokens.get(value);
    return session && session.expires>Date.now()
      ? demo().profiles.find(row=>row.id===session.id && !row.suspended) ?? null : null;
  }
  const db=await supabase();
  const {data}=await db.auth.getClaims();
  const user=data?.claims?.sub;
  if(!user) return null;
  const {data:profile}=await db.from('profiles').select('*').eq('id',user).eq('suspended',false).maybeSingle();
  return profile as Profile|null;
});
export async function requireProfile(roles?:Role[]) {
  const profile=await currentProfile();
  if(!profile) redirect('/login');
  if(roles && !roles.includes(profile.role)) redirect('/dashboard');
  return profile;
}
