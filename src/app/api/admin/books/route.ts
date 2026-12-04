import {randomUUID} from 'node:crypto';
import {currentProfile} from '@/lib/auth/session';
import {api,privateHeaders,rate,trusted} from '@/lib/auth/request';
import {connected,supabase} from '@/lib/supabase/server';
import {demo} from '@/lib/demo';
import {bookSchema,uuid} from '@/lib/validation/security';

const schema=bookSchema.extend({id:uuid.optional()});
export async function POST(request:Request){
  if(!trusted(request))return api(403,'error403');
  const profile=await currentProfile();
  if(profile?.role!=='admin')return api(403,'error403');
  const data=schema.safeParse(await request.json().catch(()=>null));
  if(!data.success)return api(400,'invalid');
  const {id,category_ids,...fields}=data.data;
  try{
    if(!await rate('book-metadata',profile.id,40))return api(429,'rate');
    if(!connected){
      const state=demo();
      const existing=state.books.find(b=>b.id===id);
      if(id&&!existing)return api(404,'missing');
      if(state.books.some(b=>b.slug===fields.slug&&b.id!==id)||category_ids.some(c=>!state.categories.some(row=>row.id===c)))return api(409,'saveFailed');
      const now=new Date().toISOString();
      const key=id??randomUUID();
      if(existing)Object.assign(existing,fields,{total_pages:existing.has_pdf?existing.total_pages:fields.total_pages,category_ids,updated_at:now});
      else state.books.unshift({...fields,id:key,category_ids,status:'draft',created_at:now,updated_at:now,published_at:null,has_pdf:false,has_cover:false});
      state.audits.unshift({id:Date.now(),table_name:'books',action:id?'UPDATE':'INSERT',created_at:now});
      return Response.json({id:key},{headers:privateHeaders});
    }
    const {data:result,error}=await (await supabase()).rpc('save_book',{target:id??null,fields,categories_arg:[...new Set(category_ids)]});
    return error?api(400,'saveFailed'):Response.json({id:result},{headers:privateHeaders});
  }catch{return api(503,'failed');}
}
