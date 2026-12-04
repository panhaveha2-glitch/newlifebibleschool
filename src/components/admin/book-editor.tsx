'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {useForm,type Resolver} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {useLocale,useTranslations} from 'next-intl';
import {FileText,Upload} from 'lucide-react';
import type {z} from 'zod';
import {bookSchema} from '@/lib/validation/security';
import {categoryLabel,type Book,type Category} from '@/lib/types';
import {Button} from '@/components/ui/button';

type Fields=z.infer<typeof bookSchema>;
const initial:Fields={slug:'',title_en:'',title_km:'',author:'',description_en:'',description_km:'',
  language:'en',total_pages:1,publication_year:null,publisher:null,access_type:'restricted',allow_download:false,public_metadata:false,featured:false,category_ids:[]};

async function post(url:string,body:unknown){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  if(!response.ok)throw new Error(result.code||'failed');
  return result;
}
async function sendFile(book:string,kind:'pdf'|'cover',file:File,progress:(value:number)=>void){
  const type=file.type||({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[file.name.toLowerCase().split('.').at(-1)??'']);
  if(!type)throw new Error('uploadError');
  const upload=await post('/api/admin/upload',{book,kind,type,size:file.size});
  if(upload.local){
    const response=await fetch(upload.url,{method:'PUT',headers:{'Content-Type':type},body:file,signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw new Error('uploadError');
    progress(100);
    return;
  }
  await new Promise<void>((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('PUT',upload.url);
    xhr.timeout=600000;
    xhr.setRequestHeader('Content-Type',type);
    xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.min(99,Math.round(e.loaded/e.total*100)));};
    xhr.onerror=()=>reject(new Error('uploadError'));
    xhr.onabort=()=>reject(new Error('uploadError'));
    xhr.ontimeout=()=>reject(new Error('uploadError'));
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error('uploadError'));
    xhr.send(file);
  });
  await post('/api/admin/upload',{finalize:upload.id});
  progress(100);
}
export function BookEditor({book,categories}:{book?:Book;categories:Category[]}){
  const t=useTranslations(),locale=useLocale(),router=useRouter();
  const [id,setId]=useState(book?.id);
  const [notice,setNotice]=useState('');
  const [files,setFiles]=useState<{pdf?:File;cover?:File}>({});
  const [pdfPresent,setPdfPresent]=useState(!!book?.has_pdf);
  const [upload,setUpload]=useState<{kind:'pdf'|'cover';percent:number}|null>(null);
  const {register,handleSubmit,formState,setValue,getValues}=useForm<Fields>({
    resolver:zodResolver(bookSchema) as Resolver<Fields>,
    defaultValues:book?{...book,publication_year:book.publication_year??null,publisher:book.publisher??null}:initial
  });
  async function save(fields:Fields){
    setNotice('');
    try{
      const result=await post('/api/admin/books',{...fields,id});
      const key=result.id as string;
      setId(key);
      if(files.pdf){setUpload({kind:'pdf',percent:0});await sendFile(key,'pdf',files.pdf,percent=>setUpload({kind:'pdf',percent}));setPdfPresent(true);setFiles(current=>({...current,pdf:undefined}));}
      if(files.cover){setUpload({kind:'cover',percent:0});await sendFile(key,'cover',files.cover,percent=>setUpload({kind:'cover',percent}));setFiles(current=>({...current,cover:undefined}));}
      setNotice('saved');
      if(!book)router.replace('/admin/books/'+key);
      router.refresh();
    }catch(error){setNotice(error instanceof Error&&['invalid','saveFailed','uploadError','failed','rate','error403','missing'].includes(error.message)?error.message:'failed');}
    finally{setUpload(null);}
  }
  return <form className="panel stack-form book-editor" onSubmit={handleSubmit(save)}>
    <div className="form-grid">
      <label>{t('title')} · {t('english')}<input {...register('title_en',{onBlur:()=>{if(!getValues('slug')){
        const slug=getValues('title_en').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100);
        if(slug)setValue('slug',slug);
      }}})} maxLength={200} required/></label>
      <label>{t('title')} · {t('khmer')}<input {...register('title_km')} lang="km" maxLength={200} required/></label>
      <label>{t('slug')}<input {...register('slug')} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} required/></label>
      <label>{t('author')}<input {...register('author')} maxLength={160} required/></label>
      <label>{t('description')} · {t('english')}<textarea {...register('description_en')} maxLength={10000}/></label>
      <label>{t('description')} · {t('khmer')}<textarea {...register('description_km')} lang="km" maxLength={10000}/></label>
      <label>{t('language')}<select {...register('language')}><option value="en">{t('english')}</option><option value="km">{t('khmer')}</option><option value="both">{t('bilingual')}</option></select></label>
      <label>{t('access')}<select {...register('access_type')}><option value="restricted">{t('assignedAccess')}</option><option value="school">{t('schoolAccess')}</option></select></label>
      <label>{t('publisher')}<input {...register('publisher')} maxLength={160}/></label>
      <label>{t('year')}<input type="number" min={1400} max={2200} {...register('publication_year',{setValueAs:v=>v==null||v===''?null:Number(v)})}/></label>
    </div>
    <fieldset><legend>{t('categories')}</legend><div className="check-grid">{categories.map(c=><label className="check" key={c.id}><input type="checkbox" value={c.id} {...register('category_ids')}/>{categoryLabel(c,locale)}</label>)}</div></fieldset>
    <div className="form-grid">
      <label>{t('pdf')}<input type="file" accept=".pdf,application/pdf" onChange={e=>setFiles(current=>({...current,pdf:e.target.files?.[0]}))}/></label>
      <label>{t('cover')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFiles(current=>({...current,cover:e.target.files?.[0]}))}/></label>
    </div>
    <p className="muted">{t('uploadLimits')}</p>
    {pdfPresent&&<p className="file-present"><FileText size={16}/>{t('validatedPdf')}</p>}
    <div className="check-grid">{(['public_metadata','featured','allow_download'] as const).map((field,index)=><label className="check" key={field}><input type="checkbox" {...register(field)}/>{t(['publicMetadata','featureBook','allowDownload'][index])}</label>)}</div>
    {upload&&<label>{t('uploading')} {upload.percent}%<progress max={100} value={upload.percent}/></label>}
    {Object.keys(formState.errors).length>0&&<p role="alert" className="form-error">{t('invalid')}</p>}
    <div className="button-row"><Button type="submit" disabled={formState.isSubmitting}><Upload size={16}/>{t(formState.isSubmitting?'uploading':'save')}</Button>
      {book&&pdfPresent&&<Button asChild variant="outline"><Link href={'/read/'+book.slug}>{t('preview')}</Link></Button>}
      {notice&&<span role="status" className={notice==='saved'?'form-success':'form-error'}>{t(notice)}</span>}</div>
  </form>;
}
