import Link from 'next/link';
import {localized,type Book} from '@/lib/types';
import {Cover} from './card';
import {HeroBookRow} from './hero-book-row';

export function HeroArt({books,locale}:{books:Book[];locale:string}){
  return <div className="hero-art">
    <div className="hero-ring hero-ring-one" aria-hidden="true"/>
    <div className="hero-ring hero-ring-two" aria-hidden="true"/>
    <div className="hero-ring hero-ring-three" aria-hidden="true"/>
    <span className="hero-star star-one" aria-hidden="true">✦</span>
    <span className="hero-star star-two" aria-hidden="true">✦</span>
    <HeroBookRow>
      {books.map((book,index)=><Link key={book.id} href={'/books/'+book.slug} className="hero-book" aria-label={localized(book,locale)}>
        <Cover book={book} priority={index===0} sizes="(max-width: 690px) 22vw, 132px"/>
      </Link>)}
    </HeroBookRow>
  </div>;
}
