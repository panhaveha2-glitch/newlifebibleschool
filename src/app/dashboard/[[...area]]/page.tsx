import {notFound} from 'next/navigation';
import {requireProfile} from '@/lib/auth/session';
import {StudentArea} from '@/components/student/student-area';

export default async function Dashboard({params}:{params:Promise<{area?:string[]}>}){
  const [{area},profile]=await Promise.all([params,requireProfile()]);
  if(area&&(area.length!==1||!['library','courses','profile'].includes(area[0])))notFound();
  return <StudentArea profile={profile} area={area?.[0]??'home'}/>;
}
