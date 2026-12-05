import Image from 'next/image';
import Link from 'next/link';
import {BookOpen,Menu,LogIn,LayoutDashboard,LibraryBig,Home,User} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {currentProfile} from '@/lib/auth/session';
import {publicContact} from '@/lib/catalog';
import {Button} from '@/components/ui/button';
import {LocaleToggle,ThemeToggle} from './controls';

export async function Brand(){
  const t=await getTranslations();
  return <Link href="/" className="brand"><span className="brand-mark"><Image src="/images/logo.png" alt="" width={44} height={44} priority/></span><span><strong>{t('brand')}</strong><small>{t('libraryBrand')}</small></span></Link>;
}
export async function SiteHeader({section}:{section?:string}){
  const [t,profile]=await Promise.all([getTranslations(),currentProfile()]);
  const links=[['/', 'home'],['/library','library'],['/bible','bible'],['/#categories','categories'],['/#about','about']];
  return <><header className="site-header"><div className="container header-inner"><Brand/>
    <nav className="desktop-navigation" aria-label={t('menu')}>{links.map(([url,label])=><Link key={label} href={url} aria-current={section===label?'page':undefined}>{t(label)}</Link>)}</nav>
    <div className="header-actions"><LocaleToggle/><ThemeToggle/><span className="header-divider"/>
      <Button asChild size="small" className="header-login"><Link href={profile?'/dashboard':'/login'}>{profile?<LayoutDashboard size={15}/>:<LogIn size={15}/>}<span>{t(profile?'dashboard':'studentLogin')}</span></Link></Button>
      <details className="mobile-navigation"><summary aria-label={t('menu')}><Menu size={24}/></summary><nav>{links.map(([url,label])=><Link key={label} href={url}>{t(label)}</Link>)}<Link href={profile?'/dashboard':'/login'}>{t(profile?'dashboard':'studentLogin')}</Link></nav></details>
    </div>
  </div></header>
  <nav className="site-bottom-nav" aria-label={t('menu')}>
    <Link href="/" aria-current={section==='home'?'page':undefined}><Home size={20}/><span>{t('home')}</span></Link>
    <Link href="/library" aria-current={section==='library'?'page':undefined}><LibraryBig size={20}/><span>{t('library')}</span></Link>
    <Link href="/bible" aria-current={section==='bible'?'page':undefined}><BookOpen size={20}/><span>{t('bible')}</span></Link>
    <Link href={profile?'/dashboard':'/login'} aria-current={section==='account'?'page':undefined}>{profile?<LayoutDashboard size={20}/>:<User size={20}/>}<span>{t(profile?'dashboard':'account')}</span></Link>
  </nav></>;
}
export async function SiteFooter(){
  const [t,contact]=await Promise.all([getTranslations(),publicContact()]);
  return <footer className="site-footer"><div className="container footer-grid"><div><Brand/><p>{t('tagline')}</p></div><div><h2>{t('library')}</h2><Link href="/library"><LibraryBig size={16}/>{t('exploreLibrary')}</Link><Link href="/bible"><BookOpen size={16}/>{t('bible')}</Link><Link href="/login"><LogIn size={16}/>{t('studentLogin')}</Link></div><div><h2>{t('contact')}</h2>{contact?<a href={'mailto:'+contact}>{contact}</a>:<p>{t('contactPlaceholder')}</p>}</div></div><div className="container footer-bottom">© {new Date().getFullYear()} {t('brand')}</div></footer>;
}
