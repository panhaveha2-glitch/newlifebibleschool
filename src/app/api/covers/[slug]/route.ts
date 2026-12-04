import {api} from '@/lib/auth/request';
import {findBook} from '@/lib/catalog';
import {coverResponse} from '@/lib/documents';
import {slug as validSlug} from '@/lib/validation/security';
export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  if(!validSlug.safeParse(slug).success) return api(404,'missing');
  try{const book=await findBook(slug);return book?await coverResponse(book):api(404,'missing');}catch{return api(503,'failed');}
}
