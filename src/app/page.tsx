import Image from 'next/image';
import Link from 'next/link';
import {getLocale,getTranslations} from 'next-intl/server';
import {BookOpen,BookMarked,Cross,Church,Landmark,Sprout,Flame,Globe} from 'lucide-react';
import {SiteFooter,SiteHeader} from '@/components/layout/site';
import {BookGrid} from '@/components/books/card';
import {HeroArt} from '@/components/books/hero-art';
import {Button} from '@/components/ui/button';
import {catalog,listCategories} from '@/lib/catalog';
import {connected} from '@/lib/supabase/server';
import {categoryLabel,type Locale} from '@/lib/types';

export default async function Home(){
  const [t,locale,featured,recent,categories]=await Promise.all([getTranslations(),getLocale(),catalog({featured:true,limit:4,publicOnly:true}),catalog({limit:4,publicOnly:true}),listCategories()]);
  const sampleFeatured=!connected&&featured.books.length>0&&featured.books.every(book=>book.demo_cover);
  const categoryOrder=['old-testament','new-testament','christian-foundations','church-leadership','spiritual-growth','prayer-worship','evangelism-missions','biblical-theology'];
  const icons=[Landmark,BookOpen,Cross,Church,Sprout,Flame,Globe,BookMarked];
  return <><SiteHeader section="home"/><main id="main">
    <section className="hero"><div className="container hero-inner"><div className="hero-copy">
      <p className="hero-label"><span/>{t('libraryBrand')}</p>
      <h1>{t('heroFirst')}<br/><em>{t('heroSecond')}</em></h1>
      <p className="hero-description">{t('heroCopy')}</p>
      <div className="hero-actions"><Button asChild variant="gold"><Link href="/library"><BookOpen size={18}/>{t('exploreLibrary')}</Link></Button><Button asChild variant="outline"><Link href="/login">{t('studentLogin')}</Link></Button></div>
    </div><HeroArt books={recent.books} locale={locale}/></div></section>
    <section className="container content-section">
      <div className="section-heading"><div><h2>{t('featured')}</h2><p>{t(sampleFeatured?'sample':'featuredCopy')}</p></div><Button asChild variant="outline" size="small"><Link href="/library">{t('viewAll')}</Link></Button></div>
      {featured.books.length?<BookGrid books={featured.books} categories={categories}/>:<p className="empty">{t('noItems')}</p>}
    </section>
    <section id="categories" className="category-section"><div className="container content-section"><div className="section-heading"><h2>{t('popular')}</h2></div><div className="category-grid">
      {categoryOrder.map((slug,index)=>{const category=categories.find(c=>c.slug===slug);const Icon=icons[index];const href=slug==='old-testament'?'/bible?testament=old':slug==='new-testament'?'/bible?testament=new':'/library?category='+slug;return category&&<Link key={slug} href={href} className="category-tile"><Icon size={23}/><span>{categoryLabel(category,locale as Locale)}</span></Link>;})}
    </div></div></section>
    <section className="container content-section"><div className="section-heading"><h2>{t('recent')}</h2></div>{recent.books.length?<BookGrid books={recent.books} categories={categories}/>:<p className="empty">{t('noItems')}</p>}</section>
    <section id="about" className="about-band"><div className="container about-inner"><span className="about-icon"><Image src="/images/logo.png" alt="" width={76} height={76}/></span><div><h2>{t('aboutTitle')}</h2><p>{t('aboutCopy')}</p></div><Button asChild variant="outline"><Link href="/library">{t('exploreLibrary')}</Link></Button></div></section>
  </main><SiteFooter/></>;
}
