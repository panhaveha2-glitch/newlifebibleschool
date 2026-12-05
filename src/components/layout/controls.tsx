'use client';
import {useEffect,useSyncExternalStore,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {useLocale,useTranslations} from 'next-intl';
import {Globe2,Moon,Sun} from 'lucide-react';
import {Button} from '@/components/ui/button';

function isFramed(){
  try{return window.self!==window.top;}catch{return true;}
}
function clientCookieSuffix(){
  if(location.protocol!=='https:') return '; Path=/; Max-Age=31536000; SameSite=Lax';
  return isFramed()
    ? '; Path=/; Max-Age=31536000; SameSite=None; Secure; Partitioned'
    : '; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
}

export function LocaleToggle(){
  const locale=useLocale(),t=useTranslations(),router=useRouter();
  const [busy,transition]=useTransition();
  function toggle(){
    const next=locale==='en'?'km':'en';
    document.cookie='nlbs_locale='+next+clientCookieSuffix();
    transition(()=>router.refresh());
  }
  return <Button type="button" variant="ghost" size="small" className="lang-control" disabled={busy} onClick={toggle} aria-label={t('language')+' · '+(locale==='en'?'ខ្មែរ':'English')}><Globe2 size={16}/><span lang={locale==='en'?'km':'en'}>{locale==='en'?'ខ្មែរ':'EN'}</span></Button>;
}
const isDark=()=>document.documentElement.dataset.theme==='dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
function subscribeTheme(fn:()=>void){
  const media=matchMedia('(prefers-color-scheme: dark)');
  const observer=new MutationObserver(fn);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  media.addEventListener('change',fn);
  return ()=>{observer.disconnect();media.removeEventListener('change',fn);};
}
export function ThemeToggle(){
  const t=useTranslations();
  const dark=useSyncExternalStore(subscribeTheme,isDark,()=>false);
  function toggle(){
    const choice=isDark()?'light':'dark';
    document.documentElement.dataset.theme=choice;
    document.cookie='nlbs_theme='+choice+clientCookieSuffix();
  }
  return <Button type="button" variant="ghost" size="icon" onClick={toggle} aria-label={t('theme')} aria-pressed={dark}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button>;
}
export function ServiceWorker(){
  useEffect(()=>{if('serviceWorker' in navigator && process.env.NODE_ENV==='production') void navigator.serviceWorker.register('/sw.js').catch(()=>{});},[]);
  return null;
}
