'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {z} from 'zod';
import {Button} from '@/components/ui/button';
import {TelegramAuthButton} from '@/components/telegram/telegram-auth-button';
import {TELEGRAM_SIGNED_OUT_KEY} from '@/components/telegram/telegram-provider';
import {normalizePhone,password} from '@/lib/validation/security';

function embeddedHeader():Record<string,string>{
  try{return window.self!==window.top?{'X-NLBS-Embedded':'1'}:{};}catch{return {'X-NLBS-Embedded':'1'};}
}

export function AuthForm({mode,connected,demo,error,next}:{mode:'login'|'forgot'|'reset';connected:boolean;demo?:boolean;error?:string;next?:string}){
  const t=useTranslations();
  const [notice,setNotice]=useState(error??'');
  const [busy,setBusy]=useState(false);
  const [portal,setPortal]=useState<'student'|'teacher'|'admin'>('student');
  const [studentUseEmail,setStudentUseEmail]=useState(false);
  const quickStudent=mode==='login' && portal==='student' && !studentUseEmail;

  const emailSchema=z.object({
    email:mode==='reset'?z.string().optional():z.email(),
    password:mode==='forgot'?z.string().optional():mode==='reset'?password:z.string().min(1).max(256)
  });
  const studentSchema=z.object({
    name:z.string().trim().min(1).max(120),
    phone:z.string().trim().refine(v=>normalizePhone(v)!==null)
  });

  const emailForm=useForm<z.infer<typeof emailSchema>>({resolver:zodResolver(emailSchema)});
  const studentForm=useForm<z.infer<typeof studentSchema>>({resolver:zodResolver(studentSchema)});

  async function submit(payload:Record<string,string|undefined>){
    setBusy(true);setNotice('');
    try{
      const response=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...embeddedHeader()},body:JSON.stringify(payload)});
      const result=await response.json();
      if(result.path){window.location.assign(new URL(result.path,window.location.origin).href);return;}
      else setNotice(result.code || 'failed');
    }catch{setNotice('failed');}finally{setBusy(false);}
  }

  return <>
    {mode==='login'&&<TelegramAuthButton mode="login" next={next}/>}
    {connected?<>
      {mode==='login'&&<fieldset className="role-picker"><legend>{t('accountType')}</legend><div>{(['student','teacher','admin'] as const).map(role=><Button key={role} type="button" size="small" variant={portal===role?'primary':'outline'} aria-pressed={portal===role} onClick={()=>{setPortal(role);setNotice('');}}>{t(role)}</Button>)}</div></fieldset>}
      {quickStudent?<form className="auth-fields" onSubmit={studentForm.handleSubmit(fields=>submit({mode:'student',...fields,next}))} noValidate>
        <p className="muted">{t('studentQuickCopy')}</p>
        <label>{t('name')}<input type="text" autoComplete="name" maxLength={120} {...studentForm.register('name')} aria-invalid={!!studentForm.formState.errors.name} required/></label>
        <label>{t('phone')}<input type="tel" inputMode="tel" autoComplete="tel" maxLength={32} placeholder={t('phonePlaceholder')} {...studentForm.register('phone')} aria-invalid={!!studentForm.formState.errors.phone} required/></label>
        {Object.keys(studentForm.formState.errors).length>0&&<p role="alert" className="form-error">{t('invalid')}</p>}
        <Button type="submit" disabled={busy}>{t('startReading')}</Button>
      </form>:<form className="auth-fields" onSubmit={emailForm.handleSubmit(fields=>submit({mode,...fields,...(mode==='login'?{portal,next}:{})}))} noValidate>
        {mode!=='reset'&&<label>{t('email')}<input type="email" autoComplete="email" {...emailForm.register('email')} aria-invalid={!!emailForm.formState.errors.email} required/></label>}
        {mode!=='forgot'&&<label>{t('password')}<input type="password" autoComplete={mode==='reset'?'new-password':'current-password'} {...emailForm.register('password')} aria-invalid={!!emailForm.formState.errors.password} required/></label>}
        {Object.keys(emailForm.formState.errors).length>0&&<p role="alert" className="form-error">{t('invalid')}</p>}
        <Button type="submit" disabled={busy}>{t(mode==='login'?'login':mode==='forgot'?'sendReset':'save')}</Button>
      </form>}
    </>:!demo&&<p>{t('connectionRequired')}</p>}
    {notice&&<p role="status" className={notice==='resetSent'?'form-success':'form-error'}>{t(notice)}</p>}
    {mode==='login'&&connected&&<div className="auth-links">
      {portal==='student'?<button type="button" className="link-button" onClick={()=>{setStudentUseEmail(v=>!v);setNotice('');}}>{t(studentUseEmail?'usePhone':'useEmail')}</button>:<Link href="/forgot-password">{t('forgot')}</Link>}
      {!quickStudent&&<p>{t('inviteOnly')}</p>}
    </div>}
    {mode!=='login'&&<Link href="/login">{t('backLogin')}</Link>}
    {demo&&<section className="demo-box"><h2>{t('demoTitle')}</h2><p>{t('demoCopy')}</p><div>{(['student','teacher','admin'] as const).map(role=><Button key={role} type="button" size="small" variant="outline" onClick={()=>submit({mode:'demo',role})} disabled={busy}>{t(role)}</Button>)}</div></section>}
  </>;
}
export function SignOut(){
  const t=useTranslations();
  const [issue,setIssue]=useState(false);
  return <><Button size="small" variant="outline" onClick={async()=>{
    try{
      try{window.sessionStorage.setItem(TELEGRAM_SIGNED_OUT_KEY,'1');}catch{/* Ignore storage restrictions. */}
      const result=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...embeddedHeader()},body:'{"mode":"logout"}'});
      if(!result.ok) throw new Error();
      window.location.assign(new URL('/',window.location.origin).href);
    }catch{setIssue(true);}
  }}>{t('logout')}</Button>{issue&&<small role="alert">{t('failed')}</small>}</>;
}
