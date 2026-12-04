import 'server-only';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {fileSignature,uuid} from '@/lib/validation/security';
import {connected,service} from '@/lib/supabase/server';
import {demo} from '@/lib/demo';
import {COVER_BUCKET,DOCUMENT_BUCKET,privateAsset} from '@/lib/documents';

export const types={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const;
export const MAX_PDF=100*1024*1024;
export const MAX_COVER=5*1024*1024;
type ContentType=keyof typeof types;
type Toc={title:string;page:number};
const allowed=z.enum(['application/pdf','image/jpeg','image/png','image/webp']);
export const uploadRequest=z.object({book:uuid,kind:z.enum(['pdf','cover']),type:allowed,size:z.number().int().min(1).max(MAX_PDF)})
  .refine(v=>v.kind==='pdf'?v.type==='application/pdf':v.type!=='application/pdf'&&v.size<=MAX_COVER);
type UploadRequest=z.infer<typeof uploadRequest>;
type Pending={id:string;actor_id:string;book_id:string;kind:'pdf'|'cover';object_path:string;expected_type:ContentType;expected_size:number;expires_at:string};
const globalUploads=globalThis as typeof globalThis & {nlbsUploads?:Map<string,Pending>};
const uploads=()=>globalUploads.nlbsUploads??=new Map<string,Pending>();
const bucket=(kind:Pending['kind'])=>kind==='pdf'?DOCUMENT_BUCKET:COVER_BUCKET;

export async function createUpload(actor:string,input:UploadRequest){
  const upload={id:randomUUID(),actor_id:actor,book_id:input.book,kind:input.kind,
    object_path:input.book+'/'+randomUUID()+'.'+types[input.type],expected_type:input.type,expected_size:input.size,
    expires_at:new Date(Date.now()+7200_000).toISOString()};
  if(!connected){
    if(!demo().books.some(b=>b.id===input.book))return null;
    if(input.size>12*1024*1024)return null;
    for(const [id,entry] of uploads()) if(Date.parse(entry.expires_at)<Date.now())uploads().delete(id);
    uploads().set(upload.id,upload);
    return {id:upload.id,url:'/api/admin/upload?id='+upload.id,local:true};
  }
  const db=service();
  const insert=await db.from('pending_uploads').insert(upload);
  if(insert.error)throw insert.error;
  const signed=await db.storage.from(bucket(input.kind)).createSignedUploadUrl(upload.object_path,{upsert:false});
  if(signed.error){await db.from('pending_uploads').delete().eq('id',upload.id);throw signed.error;}
  return {id:upload.id,url:signed.data.signedUrl,local:false};
}
export async function pendingUpload(actor:string,id:string):Promise<Pending|null>{
  if(!connected){
    const entry=uploads().get(id);
    return entry&&entry.actor_id===actor&&Date.parse(entry.expires_at)>Date.now()?entry:null;
  }
  const {data,error}=await service().from('pending_uploads').select('*').eq('id',id).eq('actor_id',actor).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(error) throw error;
  return data as Pending|null;
}
async function checkAsset(upload:Pending,bytes:Uint8Array){
  if(bytes.length!==upload.expected_size||!fileSignature(bytes,upload.expected_type))throw new TypeError('Invalid file');
  if(upload.kind==='cover'){
    const sharp=(await import('sharp')).default;
    const info=await sharp(Buffer.from(bytes),{limitInputPixels:36_000_000}).metadata();
    if(!info.width||!info.height||info.width*info.height>36_000_000||(info.pages??1)>1) throw new TypeError('Invalid cover');
    await sharp(Buffer.from(bytes),{limitInputPixels:36_000_000}).stats();
    return {pages:null,contents:[] as Toc[]};
  }
  const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task=pdf.getDocument({data:bytes,isEvalSupported:false,stopAtErrors:true,useSystemFonts:false});
  try{
    const doc=await task.promise;
    if(doc.numPages<1||doc.numPages>10000)throw new TypeError('Invalid page count');
    await Promise.all([doc.getPage(1),doc.getPage(doc.numPages)]);
    const contents:Toc[]=[];
    const outline=await doc.getOutline().catch(()=>null);
    const items=outline?.slice(0,100)??[];
    for(const item of items){
      if(!item.dest)continue;
      try{
        const dest=typeof item.dest==='string'?await doc.getDestination(item.dest):item.dest;
        if(dest?.length){
          const page=(typeof dest[0]==='number'?dest[0]:await doc.getPageIndex(dest[0]))+1;
          if(page>=1&&page<=doc.numPages)contents.push({title:item.title.trim().slice(0,200),page});
        }
      }catch{/* A malformed destination does not invalidate an otherwise readable PDF. */}
    }
    return {pages:doc.numPages,contents};
  }finally{await task.destroy();}
}
export async function attachDemo(upload:Pending,bytes:Uint8Array){
  const parsed=await checkAsset(upload,bytes.slice());
  if(!uploads().has(upload.id))return false;
  const state=demo(),book=state.books.find(b=>b.id===upload.book_id);
  if(!book)return false;
  state.assets.set(book.id+':'+upload.kind,{bytes,type:upload.expected_type});
  book.updated_at=new Date().toISOString();
  if(upload.kind==='cover'){book.has_cover=true;delete book.demo_cover;}
  else if(parsed.pages){
    book.has_pdf=true;book.total_pages=parsed.pages;book.pdf_uploaded_at=book.updated_at;
    state.contents.set(book.id,parsed.contents);
    for(const value of state.progress.values())if(value.book_id===book.id){value.page=Math.min(value.page,parsed.pages);value.furthest_page=Math.min(value.furthest_page,parsed.pages);}
    for(const [key,value] of state.bookmarks)if(value.book_id===book.id&&value.page>parsed.pages)state.bookmarks.delete(key);
  }
  uploads().delete(upload.id);
  state.audits.unshift({id:Date.now(),table_name:'books',action:'UPDATE',created_at:book.updated_at});
  return true;
}
export async function finalizeUpload(upload:Pending){
  const container=bucket(upload.kind);
  const source=await privateAsset(container,upload.object_path);
  if(!source.ok){await source.body?.cancel();return false;}
  const db=service();
  const cleanup=async()=>{
    await db.storage.from(container).remove([upload.object_path]);
    await db.from('pending_uploads').delete().eq('id',upload.id);
  };
  const headerLength=source.headers.get('content-length');
  if(headerLength!==null && Number(headerLength)!==upload.expected_size){
    await source.body?.cancel();
    await cleanup();
    return false;
  }
  let parsed;
  try{
    const raw=new Uint8Array(await source.arrayBuffer());
    parsed=await checkAsset(upload,raw);
  }catch{
    await cleanup();
    return false;
  }
  const result=await db.rpc('attach_verified_asset',{upload_id:upload.id,actor:upload.actor_id,pages:parsed.pages,contents_arg:parsed.contents});
  if(result.error)throw result.error;
  if(typeof result.data==='string'&&result.data!==upload.object_path)await db.storage.from(container).remove([result.data]);
  return true;
}
