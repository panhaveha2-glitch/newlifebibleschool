import 'server-only';
import {cache} from 'react';
import categories from './categories.json';
import {connected,hasServiceKey,service,supabase} from './supabase/server';
import {demo,demoCanRead,demoEnabled} from './demo';
import {currentProfile} from './auth/session';
import type {Book,Category,Locale} from './types';

export const bookColumns='id,slug,title_en,title_km,author,description_en,description_km,language,total_pages,publication_year,publisher,access_type,allow_download,status,public_metadata,featured,created_at,updated_at,published_at';
const visibleByDemo=async()=> {
  if(!await demoEnabled()) return [];
  const profile=await currentProfile();
  return demo().books.filter(book=>(book.status==='published' && book.public_metadata) ||
    (profile?.role==='admin' || demoCanRead(profile,book)));
};
export const listCategories=cache(async ():Promise<Category[]>=>{
  if(!connected) return await demoEnabled() ? demo().categories : categories;
  const result=await (await supabase()).from('categories').select('*').order('name_en');
  if(result.error) throw result.error;
  return result.data;
});
type Filter={q?:string; category?:string; language?:string; sort?:string; page?:number; limit?:number; featured?:boolean; locale?:Locale; publicOnly?:boolean};
export function normalizeSearch(q:string){
  return q.normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}\s'-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
}
export async function catalog({q='',category,language,sort='latest',page=1,limit=12,featured,locale='en',publicOnly=false}:Filter={}){
  const categoryId=category ? (await listCategories()).find(row=>row.slug===category)?.id : undefined;
  if(category && !categoryId) return {books:[] as Book[],total:0};
  const start=(page-1)*limit;
  const search=normalizeSearch(q);
  const sortColumn=sort==='title' ? (locale==='km' ? 'title_km' : 'title_en') :
    sort==='author' ? 'author' : sort==='oldest' ? 'published_at' : 'published_at';
  const ascending=['title','author','oldest'].includes(sort);
  if(!connected){
    const items=(await visibleByDemo()).filter(b=>b.status==='published' && (!publicOnly || b.public_metadata) &&
      (!featured || b.featured) && (!categoryId || b.category_ids.includes(categoryId)) && (!language || b.language===language) &&
      (!search || [b.title_en,b.title_km,b.author].some(v=>v.toLowerCase().includes(search.toLowerCase()))));
    items.sort((a,b)=>String(a[sortColumn]).localeCompare(String(b[sortColumn]),locale)*(ascending?1:-1));
    return {books:items.slice(start,start+limit),total:items.length};
  }
  const db=await supabase();
  let query=db.from('books').select(bookColumns+(categoryId?',book_categories!inner(category_id)':',book_categories(category_id)'),{count:'exact'}).eq('status','published');
  if(publicOnly) query=query.eq('public_metadata',true);
  if(categoryId) query=query.eq('book_categories.category_id',categoryId);
  if(language) query=query.eq('language',language);
  if(featured) query=query.eq('featured',true);
  if(search) query=query.or(['title_en','title_km','author'].map(key=>key+'.ilike.%'+search+'%').join(','));
  const {data,error,count}=await query.order(sortColumn,{ascending,nullsFirst:false}).order('id').range(start,start+limit-1);
  if(error) throw error;
  const rows=data as unknown as (Book & {book_categories:{category_id:string}[]})[];
  let books=rows.map(({book_categories,...book})=>({...book,category_ids:book_categories.map(r=>r.category_id)}));
  if(categoryId && books.length){
    const links=await db.from('book_categories').select('book_id,category_id').in('book_id',books.map(b=>b.id));
    if(links.error) throw links.error;
    books=books.map(b=>({...b,category_ids:links.data.filter(l=>l.book_id===b.id).map(l=>l.category_id)}));
  }
  return {books,total:count ?? 0};
}
export const findBook=cache(async (slug:string):Promise<Book|null>=>{
  if(!connected) return (await visibleByDemo()).find(b=>b.slug===slug) ?? null;
  const {data,error}=await (await supabase()).from('books').select(bookColumns+',book_categories(category_id)').eq('slug',slug).maybeSingle();
  if(error) throw error;
  if(!data) return null;
  const {book_categories,...book}=data as unknown as Book & {book_categories:{category_id:string}[]};
  return {...book,category_ids:book_categories.map(r=>r.category_id)};
});
export async function canRead(book:Book) {
  const profile=await currentProfile();
  if(!profile) return false;
  if(!connected) return demoCanRead(profile,book);
  const {data,error}=await (await supabase()).rpc('can_read',{target:book.id});
  if(error) throw error;
  return data===true;
}
export async function publicContact() {
  if(!connected) return await demoEnabled() ? demo().settings.contact_email : '';
  if(!hasServiceKey()) return '';
  const {data}=await service().from('platform_settings').select('value').eq('key','contact_email').maybeSingle();
  return typeof data?.value==='string'?data.value:'';
}
export async function adminBooks():Promise<Book[]> {
  const profile=await currentProfile();
  if(profile?.role!=='admin') throw new Error('Forbidden');
  if(!connected) return demo().books;
  const {data,error}=await service().from('books').select(bookColumns+',pdf_path,cover_path,pdf_uploaded_at,book_categories(category_id)').order('updated_at',{ascending:false});
  if(error) throw error;
  return (data as unknown as (Book & {pdf_path:string|null;cover_path:string|null;book_categories:{category_id:string}[]})[])
    .map(({pdf_path,cover_path,book_categories,...row})=>({...row,has_pdf:!!pdf_path,has_cover:!!cover_path,category_ids:book_categories.map(x=>x.category_id)}));
}
