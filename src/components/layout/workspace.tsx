import Link from 'next/link';
import {getTranslations} from 'next-intl/server';
import {BookOpen,BookMarked,BookText,GraduationCap,Home,User,Users,Settings,LayoutDashboard,Bell,Tags,School,Shield} from 'lucide-react';
import {SignOut} from '@/components/auth/auth-form';
import {Brand} from './site';
import {LocaleToggle,ThemeToggle} from './controls';
import type {Profile} from '@/lib/types';

const personal=[
  {href:'/dashboard',label:'home',icon:Home},{href:'/library',label:'explore',icon:BookOpen},
  {href:'/dashboard/library',label:'myLibrary',icon:BookMarked},{href:'/dashboard/courses',label:'courses',icon:GraduationCap},
  {href:'/dashboard/profile',label:'profile',icon:User}
];
const sidebarPersonal=[
  ...personal,
  {href:'/bible',label:'bible',icon:BookText}
];
const staff=[
  {href:'/admin',label:'overview',icon:LayoutDashboard},{href:'/admin/books',label:'books',icon:BookOpen},
  {href:'/admin/categories',label:'categories',icon:Tags},{href:'/admin/people',label:'people',icon:Users},
  {href:'/admin/access',label:'access',icon:Shield},{href:'/admin/courses',label:'courses',icon:GraduationCap},
  {href:'/admin/announcements',label:'announcements',icon:Bell},{href:'/admin/settings',label:'settings',icon:Settings}
];

export async function Workspace({profile,current,admin=false,children}:{profile:Profile;current:string;admin?:boolean;children:React.ReactNode}){
  const t=await getTranslations();
  const links=admin?staff:sidebarPersonal;
  const portal=profile.role==='admin'?{href:admin?'/dashboard':'/admin',label:admin?'dashboard':'adminPortal',icon:Shield}:
    profile.role==='teacher'?{href:'/teacher',label:'teacherPortal',icon:School}:null;
  return <div className={'workspace'+(admin?' staff-workspace':'')}>
    <header className="workspace-header"><Brand/><div className="header-actions"><LocaleToggle/><ThemeToggle/>{portal&&!admin&&<Link className="mobile-portal button button-ghost button-icon" href={portal.href} aria-label={t(portal.label)}><portal.icon size={18}/></Link>}<SignOut/></div></header>
    <aside className="workspace-sidebar"><nav aria-label={t(admin?'adminPortal':'dashboard')}>
      {[...links,...(portal?[portal]:[])].map(({href,label,icon:Icon})=><Link href={href} key={href} aria-current={current===href?'page':undefined}><Icon size={19}/><span>{t(label)}</span></Link>)}
    </nav></aside>
    <main id="main" className="workspace-main">{children}</main>
    {!admin&&<nav className="bottom-navigation" aria-label={t('dashboard')}>{personal.map(({href,label,icon:Icon})=><Link href={href} key={href} aria-current={current===href?'page':undefined}><Icon size={20}/><span>{t(label)}</span></Link>)}</nav>}
  </div>;
}
