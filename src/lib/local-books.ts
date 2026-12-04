import 'server-only';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {z} from 'zod';
import type {Book} from './types';
import {bookSchema, uuid} from './validation/security';

const manifestSchema=z.array(bookSchema.extend({id:uuid,added_at:z.iso.datetime()}));

export function loadLocalBooks(){
  const books:Book[]=[];
  const assets=new Map<string,{bytes:Uint8Array;type:string}>();
  const directorySetting=process.env.NLBS_LOCAL_LIBRARY_DIR;
  if(!directorySetting||process.env.NLBS_DEMO!=='1'||process.env.VERCEL)return {books,assets};

  const root=resolve(directorySetting);
  let manifest:string;
  try{
    manifest=readFileSync(join(root,'books.json'),'utf8');
  }catch(error){
    if((error as NodeJS.ErrnoException).code==='ENOENT')return {books,assets};
    throw error;
  }

  for(const {added_at,...book} of manifestSchema.parse(JSON.parse(manifest))){
    const directory=join(root,book.slug);
    const pdf=readFileSync(join(directory,'book.pdf'));
    const cover=readFileSync(join(directory,'cover.jpg'));
    books.push({...book,status:'published',created_at:added_at,updated_at:added_at,published_at:added_at,
      pdf_uploaded_at:added_at,has_pdf:true,has_cover:true});
    assets.set(book.id+':pdf',{bytes:pdf,type:'application/pdf'});
    assets.set(book.id+':cover',{bytes:cover,type:'image/jpeg'});
  }
  return {books,assets};
}
