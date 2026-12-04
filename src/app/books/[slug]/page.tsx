import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getLocale,getTranslations} from 'next-intl/server';
import {BookOpen,ChevronLeft,LockKeyhole} from 'lucide-react';
import {SiteFooter,SiteHeader} from '@/components/layout/site';
import {BookGrid,Cover} from '@/components/books/card';
import {SaveBook} from '@/components/books/save-book';
import {Button} from '@/components/ui/button';
import {canRead,catalog,findBook,listCategories,publicContact} from '@/lib/catalog';
import {currentProfile} from '@/lib/auth/session';
import {bookCourses,bookReading} from '@/lib/reading';
import {documentContents} from '@/lib/documents';
import {categoryLabel,localized} from '@/lib/types';

export default async function BookDetails({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const [book,t,locale,profile,categories,contact]=await Promise.all([findBook(slug),getTranslations(),getLocale(),currentProfile(),listCategories(),publicContact()]);
  if(!book) notFound();
  const category=categories.find(c=>book.category_ids.includes(c.id));
  const [access,reading,related,courses]=await Promise.all([canRead(book),profile?bookReading(profile,book):null,
    catalog({category:category?.slug,limit:5}),profile?bookCourses(book):[]]);
  const percent=reading?.record?Math.min(100,Math.round(reading.record.furthest_page/book.total_pages*100)):0;
  const contents=access?await documentContents(book):[];
  return <><SiteHeader section="library"/><main id="main" className="container page-space">
    <Link className="back-link" href="/library"><ChevronLeft size={18}/>{t('backLibrary')}</Link>
    <article className="details-grid"><Cover book={book} priority/><div className="detail-copy">
      {category&&<Link className="book-category" href={'/library?category='+category.slug}>{categoryLabel(category,locale)}</Link>}
      <h1>{localized(book,locale)}</h1><p className="book-alternate" lang={locale==='km'?'en':'km'}>{locale==='km'?book.title_en:book.title_km}</p>
      <p className="detail-author">{book.author}</p><p>{locale==='km'?book.description_km:book.description_en}</p>
      <dl className="book-facts"><div><dt>{t('language')}</dt><dd>{t(book.language==='km'?'khmer':book.language==='both'?'bilingual':'english')}</dd></div>
      <div><dt>{t('pages')}</dt><dd>{book.total_pages}</dd></div>{book.publication_year&&<div><dt>{t('year')}</dt><dd>{book.publication_year}</dd></div>}
      {book.publisher&&<div><dt>{t('publisher')}</dt><dd>{book.publisher}</dd></div>}</dl>
      {!!courses.length&&<p>{t('relatedCourse')} · {courses.map(c=>localized(c,locale)).join(', ')}</p>}
      {reading?.record&&<div className="detail-progress"><label htmlFor="book-progress">{t('progress')} · {percent}%</label><progress id="book-progress" value={percent} max={100}/></div>}
      <div className="button-row">{access?<><Button asChild><Link href={'/read/'+book.slug}><BookOpen size={18}/>{t(reading?.record?'continueReading':'readNow')}</Link></Button><SaveBook id={book.id} saved={reading?.saved??false}/></>:profile?
        <div className="restriction"><LockKeyhole size={19}/><div><strong>{t('restricted')}</strong><p>{t('restrictedCopy')}</p>{contact&&<a href={'mailto:'+contact}>{t('contact')}</a>}</div></div>:
        <><Button asChild><Link href={'/login?next='+encodeURIComponent('/read/'+book.slug)}>{t('studentLogin')}</Link></Button><p className="muted">{t('signinRead')}</p></>}</div>
    </div></article>
    {!!contents.length&&<section className="workspace-section panel"><h2>{t('toc')}</h2><ul className="plain-list">{contents.map((row,index)=><li key={row.page+':'+index}><Link href={'/read/'+book.slug+'?page='+row.page}>{row.title}</Link><small>{t('page')} {row.page}</small></li>)}</ul></section>}
    {related.books.some(b=>b.id!==book.id)&&<section className="content-section"><h2>{t('related')}</h2><BookGrid books={related.books.filter(b=>b.id!==book.id).slice(0,4)} categories={categories}/></section>}
  </main><SiteFooter/></>;
}
