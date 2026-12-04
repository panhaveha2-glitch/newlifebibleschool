'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {z} from 'zod';
import {Button} from '@/components/ui/button';
import {password} from '@/lib/validation/security';

export function AuthForm({mode,connected,demo,error}:{mode:'login'|'forgot'|'reset';connected:boolean;demo?:boolean;error?:string}){
  const t=useTranslations(),router=useRouter();
  const [notice,setNotice]=useState(error??'');
  const [busy,setBusy]=useState(false);
  const [portal,setPortal]=useState<'student'|'teacher'|'admin'|undefined>(undefined);
  const schema=z.object({email:mode==='reset'?z.string().optional():z.email(),password:mode==='forgot'?z.string().optional():mode==='reset'?password:z.string().min(1).max(256)});
  const {register,handleSubmit,formState}=useForm<z.infer<typeof schema>>({resolver:zodResolver(schema)});
  async function submit(fields:Record<string,string|undefined>){
    setBusy(true);setNotice('');
    try{
      const payload=mode==='login'&&portal&&fields.mode!=='demo'?{mode,...fields,portal}:{mode,...fields};
      const response=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();
      if(result.path){router.replace(result.path);router.refresh();}
      else setNotice(result.code || 'failed');
    }catch{setNotice('failed');}finally{setBusy(false);}
  }
  return <>
    {connected?<form className="auth-fields" onSubmit={handleSubmit(fields=>submit(fields))} noValidate>
      {mode==='login'&&<fieldset className="role-picker"><legend>{t('accountType')}</legend><div>{(['student','teacher','admin'] as const).map(role=><Button key={role} type="button" size="small" variant={portal===role?'primary':'outline'} aria-pressed={portal===role} onClick={()=>setPortal(current=>current===role?undefined:role)}>{t(role)}</Button>)}</div></fieldset>}
      {mode!=='reset'&&<label>{t('email')}<input type="email" autoComplete="email" {...register('email')} aria-invalid={!!formState.errors.email} required/></label>}
      {mode!=='forgot'&&<label>{t('password')}<input type="password" autoComplete={mode==='reset'?'new-password':'current-password'} {...register('password')} aria-invalid={!!formState.errors.password} required/></label>}
      {Object.keys(formState.errors).length>0&&<p role="alert" className="form-error">{t('invalid')}</p>}
      <Button type="submit" disabled={busy}>{t(mode==='login'?'login':mode==='forgot'?'sendReset':'save')}</Button>
    </form>:!demo&&<p>{t('connectionRequired')}</p>}
    {notice&&<p role="status" className={notice==='resetSent'?'form-success':'form-error'}>{t(notice)}</p>}
    {mode==='login'&&connected&&<div className="auth-links"><Link href="/forgot-password">{t('forgot')}</Link><p>{t('inviteOnly')}</p></div>}
    {mode!=='login'&&<Link href="/login">{t('backLogin')}</Link>}
    {demo&&<section className="demo-box"><h2>{t('demoTitle')}</h2><p>{t('demoCopy')}</p><div>{(['student','teacher','admin'] as const).map(role=><Button key={role} type="button" size="small" variant="outline" onClick={()=>submit({mode:'demo',role})} disabled={busy}>{t(role)}</Button>)}</div></section>}
  </>;
}
export function SignOut(){
  const t=useTranslations(),router=useRouter();
  const [issue,setIssue]=useState(false);
  return <><Button size="small" variant="outline" onClick={async()=>{
    try{const result=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"mode":"logout"}'});
      if(!result.ok) throw new Error();
      router.replace('/');router.refresh();
    }catch{setIssue(true);}
  }}>{t('logout')}</Button>{issue&&<small role="alert">{t('failed')}</small>}</>;
}
