import {z} from 'zod';

export const roleSchema=z.enum(['student','teacher','admin']);
export const uuid=z.uuid();
export const slug=z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const date=z.iso.date();
export const password=z.string().min(12).max(72).refine(value=>new TextEncoder().encode(value).length<=72);
export const bookSchema=z.object({
  slug,title_en:z.string().trim().min(1).max(200),title_km:z.string().trim().min(1).max(200),
  author:z.string().trim().min(1).max(160),description_en:z.string().max(10000),description_km:z.string().max(10000),
  language:z.enum(['en','km','both']),total_pages:z.number().int().min(1).max(10000),
  publication_year:z.number().int().min(1400).max(2200).nullable(),
  publisher:z.string().max(160).nullable(),access_type:z.enum(['school','restricted']),
  allow_download:z.boolean(),public_metadata:z.boolean(),featured:z.boolean(),category_ids:z.array(uuid).max(14)
});
export const readingSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('progress'),book:uuid,page:z.number().int().min(1).max(10000),open:z.boolean().optional()}),
  z.object({kind:z.literal('favorite'),book:uuid,enabled:z.boolean()}),
  z.object({kind:z.literal('bookmark'),book:uuid,page:z.number().int().min(1).max(10000),enabled:z.boolean()})
]);
export function sameOrigin(url:string,origin:string|null,configured?:string,strict=false){
  if(!origin || (strict && !configured)) return false;
  try{return new URL(origin).origin==origin && origin===new URL(configured || url).origin;}
  catch{return false;}
}
export function parseRange(range:string|null,size:number){
  if(!range) return null;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match || !size || (!match[1]&&!match[2])) return false;
  const a=Number(match[1]), b=Number(match[2]);
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)) return false;
  if(!match[1]) return b>0?{start:Math.max(0,size-b),end:size-1}:false;
  return a<size && (!match[2]||b>=a)?{start:a,end:match[2]?Math.min(b,size-1):size-1}:false;
}
export function fileSignature(bytes:Uint8Array,type:string){
  const begins=(v:number[],at=0)=>v.every((n,i)=>bytes[at+i]===n);
  switch(type){
    case 'application/pdf': return begins([37,80,68,70,45]);
    case 'image/jpeg': return begins([255,216,255]);
    case 'image/png': return begins([137,80,78,71,13,10,26,10]);
    case 'image/webp': return begins([82,73,70,70])&&begins([87,69,66,80],8);
    default:return false;
  }
}
export function storageAuthHeaders(key:string):Record<string,string>{
  const trimmed=key.trim();
  const headers:Record<string,string>={apikey:trimmed,'Accept-Encoding':'identity'};
  if(!trimmed.startsWith('sb_secret_') && !trimmed.startsWith('sb_publishable_')){
    headers.Authorization='Bearer '+trimmed;
  }
  return headers;
}
export function resolveAppOrigin(env:Record<string,string|undefined>):string|undefined{
  const explicit=env.APP_ORIGIN?.trim();
  if(explicit){
    try{return new URL(explicit).origin;}catch{return undefined;}
  }
  if(env.VERCEL==='1'){
    const host=env.VERCEL_ENV==='production'
      ? (env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim())
      : env.VERCEL_URL?.trim();
    if(host){
      try{return new URL('https://'+host.replace(/^https?:\/\//i,'')).origin;}catch{return undefined;}
    }
  }
  return undefined;
}
export function normalizePhone(raw:string):string|null{
  const ascii=raw.trim().replace(/[\u17e0-\u17e9]/g,ch=>String(ch.charCodeAt(0)-0x17e0));
  if(!/^\+?[\d\s().-]+$/.test(ascii)) return null;
  let digits=ascii.replace(/\D/g,'');
  if(digits.startsWith('8550') && digits.length>=12 && digits.length<=13) digits='0'+digits.slice(4);
  else if(digits.startsWith('855') && digits.length>=11 && digits.length<=12) digits='0'+digits.slice(3);
  return digits.length>=8 && digits.length<=15 ? digits : null;
}
export function safeNextPath(raw?:string|null):string|null{
  if(!raw) return null;
  const value=raw.trim();
  if(value.length>200 || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n\t]/.test(value)) return null;
  return value;
}
