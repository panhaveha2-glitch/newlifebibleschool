import {z} from 'zod';
import {api,privateHeaders,rate,trusted} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {attachDemo,createUpload,finalizeUpload,pendingUpload,uploadRequest} from '@/lib/admin/files';
import {connected} from '@/lib/supabase/server';
import {uuid} from '@/lib/validation/security';

export const maxDuration=60;

export async function POST(request:Request){
  if(!trusted(request))return api(403,'error403');
  const profile=await currentProfile();
  if(profile?.role!=='admin')return api(403,'error403');
  const body=await request.json().catch(()=>null);
  try{
    if(!await rate('uploads',profile.id,20))return api(429,'rate');
    const finalize=z.object({finalize:uuid}).safeParse(body);
    if(finalize.success&&connected){
      const entry=await pendingUpload(profile.id,finalize.data.finalize);
      if(!entry)return api(404,'missing');
      return await finalizeUpload(entry)?api(200,'saved'):api(400,'uploadError');
    }
    const parsed=uploadRequest.safeParse(body);
    if(!parsed.success)return api(400,'uploadError');
    const result=await createUpload(profile.id,parsed.data);
    return result?Response.json(result,{headers:privateHeaders}):api(400,'uploadError');
  }catch{return api(503,'failed');}
}
export async function PUT(request:Request){
  if(connected||!trusted(request))return api(403,'error403');
  const profile=await currentProfile();
  if(profile?.role!=='admin')return api(403,'error403');
  const id=uuid.safeParse(new URL(request.url).searchParams.get('id'));
  if(!id.success)return api(400,'invalid');
  const entry=await pendingUpload(profile.id,id.data);
  if(!entry||request.headers.get('content-type')!==entry.expected_type||
    Number(request.headers.get('content-length'))!==entry.expected_size)return api(400,'uploadError');
  try{return await attachDemo(entry,new Uint8Array(await request.arrayBuffer()))?api(200,'saved'):api(409,'failed');}
  catch{return api(400,'uploadError');}
}
