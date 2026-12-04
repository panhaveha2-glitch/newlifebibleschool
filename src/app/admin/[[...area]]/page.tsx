import {notFound} from 'next/navigation';
import {requireProfile} from '@/lib/auth/session';
import {AdminArea} from '@/components/admin/admin-area';

export default async function Admin({params,searchParams}:{params:Promise<{area?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const [{area},query,profile]=await Promise.all([params,searchParams,requireProfile(['admin'])]);
  if(area&&area.length>2)notFound();
  return <AdminArea profile={profile} area={area?.[0]??'overview'} sub={area?.[1]} query={query}/>;
}
