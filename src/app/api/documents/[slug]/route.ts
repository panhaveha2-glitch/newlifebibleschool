import {api,rate} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {canRead,findBook} from '@/lib/catalog';
import {documentResponse,downloadAllowed} from '@/lib/documents';
import {slug as validSlug} from '@/lib/validation/security';

export const maxDuration=60;

export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
  const profile=await currentProfile();
  if(!profile) return api(401,'error403');
  const {slug}=await params;
  if(!validSlug.safeParse(slug).success) return api(404,'missing');
  try{
    const book=await findBook(slug);
    if(!book||!await canRead(book)) return api(403,'error403');
    const wantsDownload=new URL(request.url).searchParams.get('download')==='1';
    if(wantsDownload&&!await downloadAllowed(book)) return api(403,'error403');
    if(!await rate('document',profile.id,300)) return api(429,'rate');
    return await documentResponse(book,request.headers.get('range'),wantsDownload);
  }catch{return api(503,'failed');}
}
