import 'server-only';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {connected,service,serviceKey,supabaseUrl} from './supabase/server';
import {demo} from './demo';
import {sampleBooks} from './sample';
import {privateHeaders} from './auth/request';
import {parseRange,storageAuthHeaders} from './validation/security';
import type {Book} from './types';

const fixture=path.join(process.cwd(),'fixtures','nlbs-sample.pdf');
export const DOCUMENT_BUCKET='book-documents';
export const COVER_BUCKET='book-covers';

export async function downloadAllowed(book:Book){
  if(!book.allow_download) return false;
  if(!connected) return demo().settings.downloads_enabled;
  const {data}=await service().from('platform_settings').select('value').eq('key','downloads_enabled').maybeSingle();
  return data?.value===true;
}
export async function privateAsset(bucket:string,object:string,range?:string|null){
  const key=serviceKey();
  if(!key || !supabaseUrl) throw new Error('Storage not configured');
  const headers=new Headers(storageAuthHeaders(key));
  if(range) headers.set('Range',range);
  const encoded=object.split('/').map(encodeURIComponent).join('/');
  return fetch(supabaseUrl.replace(/\/$/,'')+'/storage/v1/object/authenticated/'+bucket+'/'+encoded,{headers,cache:'no-store',redirect:'error'});
}
function bytesResponse(bytes:Uint8Array,type:string,range:string|null,extra:Record<string,string>={}){
  const part=parseRange(range,bytes.length);
  const headers={...privateHeaders,...extra,'Content-Type':type,'Accept-Ranges':'bytes'};
  if(part===false) return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+bytes.length}});
  const data=part?bytes.slice(part.start,part.end+1):bytes;
  return new Response(data as Uint8Array<ArrayBuffer>,{status:part?206:200,headers:{...headers,'Content-Length':String(data.length),
    ...(part?{'Content-Range':'bytes '+part.start+'-'+part.end+'/'+bytes.length}:{})}});
}
export async function documentResponse(book:Book,range:string|null,download:boolean){
  const disposition={'Content-Disposition':(download?'attachment':'inline')+'; filename="'+book.slug+'.pdf"'};
  if(!connected){
    const asset=demo().assets.get(book.id+':pdf');
    if(asset) return bytesResponse(asset.bytes,asset.type,range,disposition);
    if(!sampleBooks.some(sample=>sample.id===book.id)||!(await stat(fixture).catch(()=>null))) return new Response(null,{status:404,headers:privateHeaders});
    return bytesResponse(new Uint8Array(await readFile(fixture)),'application/pdf',range,disposition);
  }
  const {data,error}=await service().from('books').select('pdf_path').eq('id',book.id).maybeSingle();
  if(error || !data?.pdf_path) return new Response(null,{status:404,headers:privateHeaders});
  if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new Response(null,{status:416,headers:privateHeaders});
  const source=await privateAsset(DOCUMENT_BUCKET,data.pdf_path,range);
  const headers=new Headers({...privateHeaders,...disposition,'Content-Type':'application/pdf'});
  for(const name of ['accept-ranges','content-range','content-length']){
    const value=source.headers.get(name);if(value) headers.set(name,value);
  }
  if(source.status===416){await source.body?.cancel();headers.delete('content-length');return new Response(null,{status:416,headers});}
  if(!source.ok){await source.body?.cancel();return new Response(null,{status:502,headers:privateHeaders});}
  return new Response(source.body,{status:source.status,headers});
}
export async function documentContents(book:Book):Promise<{title:string;page:number}[]>{
  if(!connected){
    return demo().contents.get(book.id)??(sampleBooks.some(sample=>sample.id===book.id)?
      ['Foundations of Faith','Read with attention','Learn in community','Grow through service'].map((title,index)=>({title,page:index+1})):[]);
  }
  const {data,error}=await service().from('books').select('contents').eq('id',book.id).maybeSingle();
  if(error)throw error;
  return Array.isArray(data?.contents)?data.contents:[];
}
export async function coverResponse(book:Book){
  if(!connected){
    const asset=demo().assets.get(book.id+':cover');
    return asset?bytesResponse(asset.bytes,asset.type,null):new Response(null,{status:404,headers:privateHeaders});
  }
  const {data,error}=await service().from('books').select('cover_path').eq('id',book.id).maybeSingle();
  if(error||!data?.cover_path) return new Response(null,{status:404,headers:privateHeaders});
  const source=await privateAsset(COVER_BUCKET,data.cover_path);
  if(!source.ok){await source.body?.cancel();return new Response(null,{status:404,headers:privateHeaders});}
  const type=data.cover_path.endsWith('.png')?'image/png':data.cover_path.endsWith('.webp')?'image/webp':'image/jpeg';
  return new Response(source.body,{headers:{...privateHeaders,'Content-Type':type}});
}
