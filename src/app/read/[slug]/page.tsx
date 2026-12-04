import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getLocale,getTranslations} from 'next-intl/server';
import {requireProfile} from '@/lib/auth/session';
import {canRead,findBook} from '@/lib/catalog';
import {bookReading} from '@/lib/reading';
import {downloadAllowed} from '@/lib/documents';
import {localized} from '@/lib/types';
import {PdfReader} from '@/components/reader/pdf-reader';
import {SiteHeader} from '@/components/layout/site';
import {Button} from '@/components/ui/button';

export default async function Reader({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{page?:string}>}){
  const [{slug},query,profile,locale,t]=await Promise.all([params,searchParams,requireProfile(),getLocale(),getTranslations()]);
  const book=await findBook(slug);
  if(!book) notFound();
  if(!await canRead(book)) return <><SiteHeader/><main id="main" className="container page-space"><h1>{t('restricted')}</h1><p>{t('restrictedCopy')}</p><Button asChild variant="outline"><Link href={'/books/'+slug}>{localized(book,locale)}</Link></Button></main></>;
  const [reading,download]=await Promise.all([bookReading(profile,book),downloadAllowed(book)]);
  const page=typeof query.page==='string'&&/^\d{1,5}$/.test(query.page)?Number(query.page):reading.record?.page??1;
  return <PdfReader key={book.id+':'+page} book={book.id} slug={slug} title={localized(book,locale)} initial={Math.min(book.total_pages,Math.max(1,page))} initialMarks={reading.bookmarks.map(b=>b.page)} download={download}/>;
}
