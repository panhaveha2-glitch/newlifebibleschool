import Link from 'next/link';
import {getLocale,getTranslations} from 'next-intl/server';
import {Bell,Bookmark,BookOpen,GraduationCap} from 'lucide-react';
import {BookGrid,Cover} from '@/components/books/card';
import {Workspace} from '@/components/layout/workspace';
import {Button} from '@/components/ui/button';
import {ActionForm} from '@/components/ui/action-form';
import {TelegramAuthButton} from '@/components/telegram/telegram-auth-button';
import {readingData} from '@/lib/reading';
import {canRead,listCategories} from '@/lib/catalog';
import {localized,type Book,type Profile} from '@/lib/types';

export async function StudentArea({profile,area}:{profile:Profile;area:string}){
  const [t,locale,categories,data]=await Promise.all([getTranslations(),getLocale(),listCategories(),readingData(profile)]);
  const title=area==='home'?'dashboard':area==='library'?'myLibrary':area==='courses'?'courses':'profile';
  const fromIds=(ids:string[])=>[...new Set(ids)].map(id=>data.books.find(b=>b.id===id)).filter((b):b is Book=>!!b);
  const assigned=fromIds(data.assignments.map(a=>a.book_id));
  const favorites=fromIds(data.favorites);
  const recent=fromIds(data.progress.map(p=>p.book_id));
  const first=recent[0];
  const firstRecord=data.progress.find(p=>p.book_id===first?.id);
  async function shelf(label:string,books:Book[]){
    const visible=books.slice(0,8);
    const rights=await Promise.all(visible.map(async b=>await canRead(b)?b.id:''));
    return <section className="workspace-section"><h2>{t(label)}</h2>{books.length?<BookGrid books={visible} categories={categories} access={new Set(rights)} progress={data.progress} favorites={data.favorites}/>:<p className="empty">{t('noItems')}</p>}</section>;
  }
  const courseList=<div className="workspace-cards">{data.courses.map(course=>{
    const courseBooks=fromIds(data.assignments.filter(a=>a.course_id===course.id).map(a=>a.book_id));
    return <article className="panel" key={course.id}><div className="eyeline"><GraduationCap size={17}/>{course.code}</div><h3>{localized(course,locale)}</h3>
      {course.description&&<p>{course.description}</p>}
      {courseBooks.length?<ul className="plain-list">{courseBooks.map(book=><li key={book.id}><Link href={'/books/'+book.slug}>{localized(book,locale)}</Link><small>{t(data.assignments.some(a=>a.course_id===course.id&&a.book_id===book.id&&a.required)?'required':'recommended')}</small></li>)}</ul>:<p className="muted">{t('noItems')}</p>}
    </article>;
  })}</div>;
  return <Workspace profile={profile} current={area==='home'?'/dashboard':'/dashboard/'+area}>
    <div className="workspace-page-title"><h1>{t(title)}</h1></div>
    {area==='home'&&<>
      <section className="student-welcome"><div><h2>{t('welcome',{name:profile.display_name||t(profile.role)})}</h2><p>{t('tagline')}</p><Button asChild variant="gold"><Link href="/library"><BookOpen size={17}/>{t('exploreLibrary')}</Link></Button></div>
        {first&&firstRecord&&<div className="resume-card"><Cover book={first}/><div><h3>{localized(first,locale)}</h3><p>{t('pageOf',{page:firstRecord.page,total:first.total_pages})}</p><Button asChild size="small" variant="gold"><Link href={'/read/'+first.slug}>{t('continueReading')}</Link></Button></div></div>}</section>
      {await shelf('assigned',assigned)}
      {await shelf('recentRead',recent)}
      <section className="workspace-section"><h2>{t('courses')}</h2>{data.courses.length?courseList:<p className="empty">{t('noItems')}</p>}</section>
      <section className="workspace-section"><h2>{t('announcements')}</h2>{data.announcements.length?<div className="workspace-cards">{data.announcements.map(a=>{
        const notification=data.notifications.find(n=>n.announcement_id===a.id);
        return <article className="panel" key={a.id}><h3><Bell size={17}/>{localized(a,locale)}</h3><p className="preserve-lines">{locale==='km'?a.body_km:a.body_en}</p>{notification&&!notification.read_at&&<ActionForm kind="notification" caption="markRead" values={{id:notification.id}} inline/>}</article>;
      })}</div>:<p className="empty">{t('noItems')}</p>}</section>
    </>}
    {area==='library'&&<>
      {await shelf('favorites',favorites)}
      <section className="workspace-section"><h2>{t('bookmarks')}</h2><ul className="plain-list panel">{data.bookmarks.length?data.bookmarks.map(mark=>{
        const book=data.books.find(b=>b.id===mark.book_id);
        return book?<li key={mark.book_id+':'+mark.page}><Link href={'/read/'+book.slug+'?page='+mark.page}><Bookmark size={16}/>{localized(book,locale)}</Link><small>{t('pageOf',{page:mark.page,total:book.total_pages})}</small></li>:null;
      }):<li>{t('noItems')}</li>}</ul></section>
      <section className="workspace-section"><h2>{t('history')}</h2><ul className="plain-list panel">{recent.length?recent.map(book=>{
        const row=data.progress.find(p=>p.book_id===book.id)!;
        return <li key={book.id}><Link href={'/books/'+book.slug}>{localized(book,locale)}</Link><small>{t('pageOf',{page:row.page,total:book.total_pages})} · {Math.min(100,Math.round(row.furthest_page/book.total_pages*100))}%</small></li>;
      }):<li>{t('noItems')}</li>}</ul></section>
    </>}
    {area==='courses'&&(data.courses.length?courseList:<p className="empty">{t('noItems')}</p>)}
    {area==='profile'&&<div className="panel narrow-panel"><h2>{t('preferences')}</h2>{profile.student_id&&<p>{t('studentId')} · {profile.student_id}</p>}
      <ActionForm kind="profile"><label>{t('name')}<input name="name" defaultValue={profile.display_name} required maxLength={120}/></label><label>{t('language')}<select name="locale" defaultValue={profile.locale}><option value="en">{t('english')}</option><option value="km">{t('khmer')}</option></select></label><label>{t('theme')}<select name="theme" defaultValue={profile.theme}>{['system','light','dark'].map(key=><option key={key} value={key}>{t(key)}</option>)}</select></label></ActionForm>
      <TelegramAuthButton mode="link" linked={Boolean(profile.telegram_user_id || profile.student_id?.startsWith('tg:'))} telegramUsername={profile.telegram_username ?? null}/>
    </div>}
  </Workspace>;
}
