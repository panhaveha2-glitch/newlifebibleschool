import Image from 'next/image';
import {cookies} from 'next/headers';
import {getTranslations} from 'next-intl/server';
import {redirect} from 'next/navigation';
import {SiteHeader} from '@/components/layout/site';
import {connected} from '@/lib/supabase/server';
import {demoEnabled} from '@/lib/demo';
import {currentProfile} from '@/lib/auth/session';
import {AuthForm} from './auth-form';

export async function AuthScreen({mode,error,next}:{mode:'login'|'forgot'|'reset';error?:string;next?:string}){
  const [t,profile,demo,jar]=await Promise.all([getTranslations(),currentProfile(),demoEnabled(),cookies()]);
  if(mode==='login'&&profile) redirect(profile.role==='admin'?'/admin':profile.role==='teacher'?'/teacher':'/dashboard');
  const expired=mode==='reset' && (!profile || jar.get('nlbs_reset')?.value!==profile.id);
  return <><SiteHeader section="account"/><main id="main" className="auth-background"><div className="auth-card">
    <span className="auth-mark"><Image src="/images/logo.png" alt="" width={64} height={64} priority/></span>
    <h1>{t(mode==='login'?'loginTitle':mode==='forgot'?'forgot':'resetTitle')}</h1>
    <p>{t(mode==='reset'?'resetCopy':'loginCopy')}</p>
    <AuthForm mode={mode} connected={connected&&!expired} demo={demo&&mode==='login'} error={expired?'resetExpired':error} next={next}/>
  </div></main></>;
}
