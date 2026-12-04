import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getLocale,getTranslations} from 'next-intl/server';
import {Book,BookOpen,GraduationCap,Plus,Users,UserRound,ChartNoAxesCombined,ChevronLeft} from 'lucide-react';
import {adminBooks,listCategories} from '@/lib/catalog';
import {administrationOverview,announcementsAdmin,people,permissions,progressRows,settingsAdmin} from '@/lib/workspace/data';
import {localized,categoryLabel,type Profile,type Book as BookRecord,type Announcement} from '@/lib/types';
import {connected} from '@/lib/supabase/server';
import {Workspace} from '@/components/layout/workspace';
import {ActionForm} from '@/components/ui/action-form';
import {Button} from '@/components/ui/button';
import {BookEditor} from './book-editor';
import {Choice,Field,TextArea} from './fields';
import {AcademicAdmin} from './academic-admin';

const areas=['overview','books','categories','people','access','courses','announcements','settings'];
type Query=Record<string,string|string[]|undefined>;
const field=(query:Query,key:string)=>typeof query[key]==='string'?query[key].slice(0,100):'';

export async function AdminArea({profile,area,sub,query}:{profile:Profile;area:string;sub?:string;query:Query}){
  if(!areas.includes(area)||sub&&!['books','people'].includes(area))notFound();
  const t=await getTranslations();
  let content:React.ReactNode;
  switch(area){
    case 'overview':content=<Overview/>;break;
    case 'books':content=<BooksArea sub={sub} query={query}/>;break;
    case 'categories':content=<CategoriesArea/>;break;
    case 'people':content=<PeopleArea sub={sub} query={query}/>;break;
    case 'access':content=<AccessArea/>;break;
    case 'courses':content=<AcademicAdmin/>;break;
    case 'announcements':content=<AnnouncementsArea/>;break;
    case 'settings':content=<SettingsArea/>;break;
  }
  return <Workspace admin current={area==='overview'?'/admin':'/admin/'+area} profile={profile}>
    <div className="workspace-page-title"><p className="eyeline">{t('adminPortal')}</p><h1>{t(area)}</h1></div>
    {content}
  </Workspace>;
}

async function Overview(){
  const [t,locale,summary]=await Promise.all([getTranslations(),getLocale(),administrationOverview()]);
  const {metrics,books,audit}=summary;
  const stats=[['students',Users],['teachers',UserRound],['books',Book],['publishedBooks',BookOpen],['activeReaders',ChartNoAxesCombined],['courses',GraduationCap]] as const;
  const format=(time:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Phnom_Penh'}).format(new Date(time));
  const activityLabels:Record<string,string>={profiles:'people',books:'books',categories:'categories',book_categories:'categories',academic_years:'years',
    semesters:'semesters',courses:'courses',classes:'classes',enrollments:'students',teacher_assignments:'teachers',course_books:'assigned',book_permissions:'access',announcements:'announcements',platform_settings:'settings'};
  return <><div className="stats-grid">{stats.map(([key,Icon])=><article className="panel stat" key={key}><Icon size={21}/><strong>{new Intl.NumberFormat(locale).format(metrics[key])}</strong><span>{t(key)}</span></article>)}</div>
    <div className="workspace-cards workspace-section"><section className="panel"><h2>{t('recentUploads')}</h2><ul className="plain-list">{books.filter(b=>b.pdf_uploaded_at).sort((a,b)=>b.pdf_uploaded_at!.localeCompare(a.pdf_uploaded_at!)).slice(0,7).map(b=><li key={b.id}><Link href={'/admin/books/'+b.id}>{localized(b,locale)}</Link><small>{format(b.pdf_uploaded_at!)}</small></li>)}{!books.some(b=>b.pdf_uploaded_at)&&<li>{t('noItems')}</li>}</ul></section>
    <section className="panel"><h2>{t('mostRead')}</h2><ul className="plain-list">{metrics.mostRead.length?metrics.mostRead.map(r=>{const b=books.find(book=>book.id===r.book_id);return <li key={r.book_id}>{b?localized(b,locale):t('book')}<small>{r.reads}</small></li>;}):<li>{t('noItems')}</li>}</ul></section></div>
    <section className="panel workspace-section"><h2>{t('audit')}</h2><ul className="plain-list">{audit.length?audit.map((row,i)=><li key={row.id+':'+i}>{t(activityLabels[row.table_name]??'manage')}<small>{format(row.created_at)}</small></li>):<li>{t('noItems')}</li>}</ul></section>
  </>;
}

async function BooksArea({sub,query}:{sub?:string;query:Query}){
  const [t,locale,books,categories]=await Promise.all([getTranslations(),getLocale(),adminBooks(),listCategories()]);
  const book=sub&&sub!=='new'?books.find(b=>b.id===sub):undefined;
  if(sub&&sub!=='new'&&!book)notFound();
  if(sub)return <><Link className="back-link" href="/admin/books"><ChevronLeft size={17}/>{t('books')}</Link>
    <div className="split-heading"><h2>{t(book?'editBook':'addBook')}</h2>{book&&<StatusActions book={book}/>}</div><BookEditor key={sub} book={book} categories={categories}/></>;
  const q=field(query,'q'),status=field(query,'status');
  const items=books.filter(b=>(!q||[b.title_en,b.title_km,b.author].some(value=>value.toLowerCase().includes(q.toLowerCase())))&&(!status||b.status===status));
  return <><div className="split-heading admin-toolbar"><form className="button-row" action="/admin/books">
    <input type="search" name="q" aria-label={t('searchBooks')} placeholder={t('searchBooks')} defaultValue={q}/>
    <select name="status" aria-label={t('status')} defaultValue={status}><option value="">{t('allStatuses')}</option>{['draft','published','archived'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select><Button>{t('search')}</Button></form>
    <Button asChild><Link href="/admin/books/new"><Plus size={18}/>{t('addBook')}</Link></Button></div>
    <div className="panel table-panel"><table><thead><tr><th scope="col">{t('title')}</th><th scope="col">{t('access')}</th><th scope="col">{t('status')}</th><th scope="col">{t('manage')}</th></tr></thead>
    <tbody>{items.map(b=><tr key={b.id}><th scope="row"><Link href={'/admin/books/'+b.id}>{localized(b,locale)}</Link><small>{b.author}</small></th><td>{t(b.access_type==='school'?'schoolAccess':'assignedAccess')}</td><td><span className={'status-chip status-'+b.status}>{t(b.status)}</span></td><td><StatusActions book={b}/></td></tr>)}</tbody></table>
    {!items.length&&<p className="empty">{t('noItems')}</p>}</div></>;
}
async function StatusActions({book}:{book:BookRecord}){
  const t=await getTranslations();
  return <div className="button-row">
    {book.status==='published'?<ActionForm kind="bookStatus" caption="unpublish" values={{id:book.id,status:'draft'}} inline/>:
      book.has_pdf?<ActionForm kind="bookStatus" caption="publish" values={{id:book.id,status:'published'}} inline/>:null}
    {book.status!=='archived'&&<ActionForm kind="bookStatus" caption="archive" confirm="confirmArchive" values={{id:book.id,status:'archived'}} inline/>}
    {book.has_pdf&&<Button asChild size="small" variant="ghost"><Link href={'/read/'+book.slug}>{t('preview')}</Link></Button>}
  </div>;
}

async function CategoriesArea(){
  const [t,locale,categories]=await Promise.all([getTranslations(),getLocale(),listCategories()]);
  return <div className="workspace-cards"><article className="panel"><h2>{t('categories')}</h2><ActionForm kind="category" values={{id:''}}>
    <Field label={t('slug')} name="slug"/><Field label={t('name')+' · '+t('english')} name="name_en"/><Field label={t('name')+' · '+t('khmer')} name="name_km"/>
  </ActionForm></article><section className="panel"><div className="accordion-list">{categories.map(category=><details key={category.id}><summary>{categoryLabel(category,locale)}</summary><ActionForm kind="category" values={{id:category.id}}>
    <Field label={t('slug')} name="slug" value={category.slug}/><Field label={t('name')+' · '+t('english')} name="name_en" value={category.name_en}/><Field label={t('name')+' · '+t('khmer')} name="name_km" value={category.name_km}/>
  </ActionForm></details>)}</div></section></div>;
}

async function PeopleArea({sub,query}:{sub?:string;query:Query}){
  const [t,locale,list]=await Promise.all([getTranslations(),getLocale(),people()]);
  const roles=['student','teacher','admin'];
  const current=list.find(p=>p.id===sub);
  if(sub&&!current)notFound();
  if(current){
    const [rows,books]=await Promise.all([progressRows(current.id),adminBooks()]);
    return <><Link className="back-link" href="/admin/people"><ChevronLeft size={17}/>{t('people')}</Link>
      <div className="workspace-cards"><div className="panel"><h2>{current.display_name||t(current.role)}</h2>
        <ActionForm kind="person" values={{id:current.id}}><Field label={t('name')} name="name" value={current.display_name} limit={120}/><Field label={t('studentId')} name="student_id" value={current.student_id??''} required={false} limit={80}/><Choice label={t('role')} name="role" value={current.role} options={roles.map(id=>({id,name:t(id)}))}/></ActionForm>
        <div className="workspace-section"><ActionForm kind="suspend" caption={current.suspended?'reactivate':'suspend'} values={{id:current.id,suspended:current.suspended?'no':'yes'}} inline/></div>
      </div><div className="panel"><h2>{t('progress')}</h2><ul className="plain-list">{rows.length?rows.map(row=>{const book=books.find(b=>b.id===row.book_id);return <li key={row.book_id}>{book?localized(book,locale):t('book')}<small>{book?t('pageOf',{page:row.page,total:book.total_pages}):row.page}</small></li>;}):<li>{t('noItems')}</li>}</ul></div></div></>;
  }
  const name=field(query,'q').toLowerCase(),role=field(query,'role'),status=field(query,'status');
  const results=list.filter(p=>(!name||p.display_name.toLowerCase().includes(name)||p.student_id?.toLowerCase().includes(name))&&(!role||p.role===role)&&(!status||p.suspended===(status==='suspended')));
  return <><div className="workspace-cards"><section className="panel"><h2>{t('invite')}</h2>{connected?
    <ActionForm kind="invite" caption="invite"><Field label={t('email')} name="email" type="email" limit={254}/><Field label={t('name')} name="name" limit={120}/></ActionForm>:
    <p>{t('connectionRequired')}</p>}</section></div>
    <form className="filters people-filter workspace-section" action="/admin/people"><input type="search" name="q" aria-label={t('search')} placeholder={t('name')} defaultValue={name}/>
    <select name="role" defaultValue={role} aria-label={t('role')}><option value="">{t('allRoles')}</option>{roles.map(role=><option key={role} value={role}>{t(role)}</option>)}</select>
    <select name="status" defaultValue={status} aria-label={t('status')}><option value="">{t('allStatuses')}</option><option value="active">{t('active')}</option><option value="suspended">{t('suspended')}</option></select><Button>{t('search')}</Button></form>
    <div className="panel table-panel"><table><thead><tr><th>{t('name')}</th><th>{t('role')}</th><th>{t('studentId')}</th><th>{t('status')}</th></tr></thead><tbody>
    {results.map(p=><tr key={p.id}><th scope="row"><Link href={'/admin/people/'+p.id}>{p.display_name||t(p.role)}</Link></th><td>{t(p.role)}</td><td>{p.student_id??'—'}</td><td>{t(p.suspended?'suspended':'active')}</td></tr>)}
    </tbody></table>{!results.length&&<p className="empty">{t('noItems')}</p>}</div></>;
}

async function AccessArea(){
  const [t,locale,list,books,grants]=await Promise.all([getTranslations(),getLocale(),people(),adminBooks(),permissions()]);
  return <div className="workspace-cards"><div className="panel"><h2>{t('grant')}</h2><ActionForm kind="grant" caption="grant" values={{enabled:'yes'}}>
    <Choice label={t('people')} name="user_id" placeholder={t('choose')} options={list.filter(p=>p.role!=='admin').map(p=>({id:p.id,name:p.display_name||t(p.role)}))}/>
    <Choice label={t('book')} name="book_id" placeholder={t('choose')} options={books.map(b=>({id:b.id,name:localized(b,locale)}))}/>
    <Field type="date" label={t('expires')} name="expires" required={false}/>
  </ActionForm></div><div className="panel"><h2>{t('access')}</h2><ul className="plain-list">
    {grants.length?grants.map(grant=>{
      const user=list.find(p=>p.id===grant.user_id),book=books.find(b=>b.id===grant.book_id);
      return <li key={grant.user_id+':'+grant.book_id}><div>{user?.display_name??t('student')} · {book?localized(book,locale):t('book')}{grant.expires_at&&<small>{grant.expires_at.slice(0,10)}</small>}</div>
      <ActionForm kind="grant" caption="revoke" inline values={{enabled:'no',user_id:grant.user_id,book_id:grant.book_id,expires:''}}/></li>;
    }):<li>{t('noItems')}</li>}
  </ul></div></div>;
}

async function AnnouncementsArea(){
  const [t,locale,items]=await Promise.all([getTranslations(),getLocale(),announcementsAdmin()]);
  const form=(a?:Announcement)=><ActionForm kind="announcement" values={{id:a?.id??''}}>
    <Field label={t('title')+' · '+t('english')} name="title_en" value={a?.title_en}/>
    <Field label={t('title')+' · '+t('khmer')} name="title_km" value={a?.title_km}/>
    <TextArea label={t('body')+' · '+t('english')} name="body_en" value={a?.body_en} required/>
    <TextArea label={t('body')+' · '+t('khmer')} name="body_km" value={a?.body_km} required/>
    <Choice label={t('status')} name="published" value={a?.published?'yes':'no'} options={[{id:'no',name:t('draft')},{id:'yes',name:t('published')}]}/>
  </ActionForm>;
  return <div className="workspace-cards"><section className="panel">{form()}</section><section className="panel"><div className="accordion-list">
    {items.length?items.map(a=><details key={a.id}><summary>{localized(a,locale)}</summary>{form(a)}</details>):<p>{t('noItems')}</p>}
  </div></section></div>;
}

async function SettingsArea(){
  const [t,settings]=await Promise.all([getTranslations(),settingsAdmin()]);
  return <div className="panel narrow-panel"><ActionForm kind="settings"><Field label={t('email')} name="contact_email" value={settings.contact_email} limit={254} type="email" required={false}/>
    <Choice label={t('allowDownload')} name="downloads_enabled" value={settings.downloads_enabled?'yes':'no'} options={[{id:'no',name:t('restricted')},{id:'yes',name:t('available')}]}/>
  </ActionForm></div>;
}
