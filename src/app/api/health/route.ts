import {privateHeaders} from '@/lib/auth/request';
import {connected} from '@/lib/supabase/server';

export const dynamic='force-dynamic';

export function GET(){
  return Response.json(
    {ok:true,mode:connected?'connected':'standalone'},
    {status:200,headers:privateHeaders}
  );
}
