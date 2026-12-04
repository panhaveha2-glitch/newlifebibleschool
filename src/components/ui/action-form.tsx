'use client';
import {useActionState} from 'react';
import {useTranslations} from 'next-intl';
import {Button} from './button';
import {workspaceAction} from '@/lib/workspace/actions';

export function ActionForm({kind,caption='save',children,confirm,inline=false,values}:{kind:string;caption?:string;children?:React.ReactNode;confirm?:string;inline?:boolean;values?:Record<string,string>}){
  const [state,action,pending]=useActionState(workspaceAction,{code:''});
  const t=useTranslations();
  return <form action={action} className={inline?'inline-form':'stack-form'} onSubmit={e=>{if(confirm&&!window.confirm(t(confirm)))e.preventDefault();}}>
    <input type="hidden" name="kind" value={kind}/>{Object.entries(values??{}).map(([key,value])=><input key={key} type="hidden" name={key} value={value}/>)}
    {children}<div className="button-row"><Button size={inline?'small':'default'} variant={inline?'outline':'primary'} type="submit" disabled={pending}>{t(pending?'loading':caption)}</Button>
    {state.code&&<span role="status" className={['saved','invited'].includes(state.code)?'form-success':'form-error'}>{t(state.code)}</span>}</div>
  </form>;
}
