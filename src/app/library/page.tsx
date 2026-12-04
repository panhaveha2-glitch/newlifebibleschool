import Link from 'next/link';
import {getLocale,getTranslations} from 'next-intl/server';
import {Grid2X2, List, Search, BookOpen} from 'lucide-react';
import {SiteFooter,SiteHeader} from '@/components/layout/site';
import {BookGrid} from '@/components/books/card';
import {Button} from '@/components/ui/button';
import {canRead,catalog,listCategories} from '@/lib/catalog';
import {currentProfile} from '@/lib/auth/session';
import {readingData} from '@/lib/reading';
import {categoryLabel,type Locale} from '@/lib/types';
export const metadata={title:'Library'};

export default async function Library({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const [t,locale,query,categories,profile]=await Promise.all([getTranslations(),getLocale(),searchParams,listCategories(),currentProfile()]);
  const value=(key:string)=>typeof query[key]==='string'?query[key]:'';
  const page=Math.min(1000,Math.max(1,Number.parseInt(value('page')||'1',10)||1));
  const q=value('q').slice(0,100), category=value('category').slice(0,100);
  const language=['en','km','both'].includes(value('language'))?value('language'):'';
  const sort=['title','author','oldest'].includes(value('sort'))?value('sort'):'latest';
  const view=value('view')==='list'?'list':'grid';
  const limit=12;
  const {books,total}=await catalog({q,category,language,sort,page,limit,locale:locale as Locale});
  const [rights,reading]=await Promise.all([profile?Promise.all(books.map(async b=>await canRead(b)?b.id:'')):[],profile?readingData(profile):null]);
  const access=profile?new Set(rights.filter(Boolean)):undefined;
  function url(changes:Record<string,string>){
    const p=new URLSearchParams({q,category,language,sort,view,page:String(page),...changes});
    for(const [key,val] of [...p]) if(!val) p.delete(key);
    return '/library?'+p;
  }
  return <><SiteHeader section="library"/><main id="main"><div className="page-banner"><div className="container"><h1>{t('catalogTitle')}</h1><p>{t('catalogCopy')}</p></div></div>
    <div className="container content-section">
      <form className="filters" action="/library"><input type="hidden" name="view" value={view}/>
        <label className="search-field"><Search size={19}/><input name="q" defaultValue={q} placeholder={t('searchBooks')} aria-label={t('searchBooks')} maxLength={100}/></label>
        <select name="category" aria-label={t('categories')} defaultValue={category}><option value="">{t('allCategories')}</option>{categories.map(c=><option key={c.id} value={c.slug}>{categoryLabel(c,locale)}</option>)}</select>
        <select name="language" aria-label={t('language')} defaultValue={language}><option value="">{t('allLanguages')}</option><option value="en">{t('english')}</option><option value="km">{t('khmer')}</option><option value="both">{t('bilingual')}</option></select>
        <select name="sort" aria-label={t('sort')} defaultValue={sort}>{['latest','oldest','title','author'].map(k=><option key={k} value={k}>{t(k)}</option>)}</select>
        <Button type="submit">{t('search')}</Button>
      </form>
      <div className="results-header"><p>{t('results',{count:total})}</p><div className="view-switch"><Button asChild variant={view==='grid'?'primary':'ghost'} size="icon"><Link aria-label={t('grid')} aria-current={view==='grid'?'true':undefined} href={url({view:'grid'})}><Grid2X2 size={19}/></Link></Button><Button asChild variant={view==='list'?'primary':'ghost'} size="icon"><Link aria-label={t('list')} aria-current={view==='list'?'true':undefined} href={url({view:'list'})}><List size={20}/></Link></Button></div></div>
      {books.length?<BookGrid books={books} categories={categories} view={view} access={access} progress={reading?.progress} favorites={reading?.favorites}/>:<div className="empty"><BookOpen size={32}/><p>{t('emptyBooks')}</p><Button asChild variant="outline"><Link href="/library">{t('clearFilters')}</Link></Button></div>}
      {(page>1||total>limit)&&<nav className="pagination" aria-label={t('pages')}>{page>1&&<Button asChild variant="outline"><Link href={url({page:String(page-1)})}>{t('previous')}</Link></Button>}<span>{page} / {Math.max(1,Math.ceil(total/limit))}</span>{total>page*limit&&<Button asChild variant="outline"><Link href={url({page:String(page+1)})}>{t('next')}</Link></Button>}</nav>}
    </div></main><SiteFooter/></>;
}
