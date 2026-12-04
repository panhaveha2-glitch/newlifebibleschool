import Image from 'next/image';
import Link from 'next/link';
import {BookOpen,LockKeyhole} from 'lucide-react';
import {getLocale,getTranslations} from 'next-intl/server';
import {categoryLabel,localized,type Book,type Category,type Progress} from '@/lib/types';
import {Button} from '@/components/ui/button';
import {SaveBook} from './save-book';
import {CoverImage} from './cover-image';

export function Cover({book,priority=false,sizes='(max-width: 660px) 43vw, 240px'}:{book:Book;priority?:boolean;sizes?:string}){
  return <div className="book-cover"><div className="cover-fallback"><BookOpen size={30}/><span>{book.title_en}</span></div>
    {book.demo_cover?<Image src={book.demo_cover} alt="" fill sizes={sizes} priority={priority}/>:<CoverImage slug={book.slug} sizes={sizes} priority={priority}/>}
  </div>;
}

export async function BookGrid({books,categories,view='grid',access,progress=[],favorites=[]}:{
  books:Book[];categories:Category[];view?:string;access?:Set<string>;progress?:Progress[];favorites?:string[]
}){
  const [locale,t]=await Promise.all([getLocale(),getTranslations()]);
  return <div className={view==='list'?'book-list':'book-grid'}>{books.map(book=>{
    const title=localized(book,locale);
    const category=categories.find(row=>book.category_ids.includes(row.id));
    const record=progress.find(r=>r.book_id===book.id);
    const readable=access?.has(book.id);
    const alternate=locale==='km'?book.title_en:book.title_km;
    const percent=record?Math.min(100,Math.round(record.furthest_page/book.total_pages*100)):0;
    return <article className="book-card" key={book.id}>
      <Link href={'/books/'+book.slug} className="cover-link" tabIndex={-1} aria-hidden="true"><Cover book={book}/></Link>
      <div className="book-info">{category && <p className="book-category">{categoryLabel(category,locale)}</p>}
        <h3><Link href={'/books/'+book.slug}>{title}</Link></h3>
        <p className="book-author">{book.author}</p>
        {view==='list' && <><p className="book-alternate" lang={locale==='en'?'km':'en'}>{alternate}</p><p>{locale==='km'?book.description_km:book.description_en}</p><p className="book-author">{t(book.language==='km'?'khmer':book.language==='both'?'bilingual':'english')} · {book.total_pages} {t('pages')}</p></>}
        {!!record && <progress value={percent} max={100} aria-label={t('progress')}/>}
        {access && <div className="book-tools">{readable?<><Button asChild size="small" variant="outline"><Link href={'/read/'+book.slug}>{t(record?'continueReading':'readNow')}</Link></Button><SaveBook id={book.id} saved={favorites.includes(book.id)} compact/></>:<span className="access-label"><LockKeyhole size={13}/>{t('restricted')}</span>}</div>}
      </div>
    </article>;
  })}</div>;
}
