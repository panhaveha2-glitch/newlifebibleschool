'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {Heart} from 'lucide-react';
import {Button} from '@/components/ui/button';
export function SaveBook({id,saved,compact=false}:{id:string;saved:boolean;compact?:boolean}){
  const t=useTranslations(),router=useRouter();
  const [state,setState]=useState({busy:false,error:false});
  const label=t(saved?'removeLibrary':'addLibrary');
  async function toggle(){
    setState({busy:true,error:false});
    try{
      const response=await fetch('/api/reading',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'favorite',book:id,enabled:!saved})});
      if(!response.ok) throw new Error();
      router.refresh();
      setState({busy:false,error:false});
    }catch{setState({busy:false,error:true});}
  }
  return <span><Button type="button" variant="outline" size={compact?'icon':'default'} disabled={state.busy} aria-label={label} aria-pressed={saved} onClick={toggle}><Heart size={17} fill={saved?'currentColor':'none'}/>{!compact&&label}</Button>{state.error&&<small role="alert">{t('saveFailed')}</small>}</span>;
}
