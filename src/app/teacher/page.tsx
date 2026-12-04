import Link from 'next/link';
import {getLocale,getTranslations} from 'next-intl/server';
import {requireProfile} from '@/lib/auth/session';
import {canRead} from '@/lib/catalog';
import {teacherData,teachingBooks} from '@/lib/workspace/data';
import {readingData} from '@/lib/reading';
import {localized} from '@/lib/types';
import {Workspace} from '@/components/layout/workspace';
import {ActionForm} from '@/components/ui/action-form';
import {Choice} from '@/components/admin/fields';

export default async function Teacher(){
  const profile=await requireProfile(['teacher']);
  const [t,locale,data,catalog,personal]=await Promise.all([getTranslations(),getLocale(),teacherData(profile),teachingBooks(),readingData(profile)]);
  const selectable=(await Promise.all(catalog.map(async b=>await canRead(b)?b:null))).filter(b=>!!b);
  const books=new Map([...catalog,...personal.books].map(b=>[b.id,b]));
  return <Workspace profile={profile} current="/teacher"><h1>{t('teacherPortal')}</h1>
    <section className="workspace-section"><h2>{t('classes')}</h2><div className="workspace-cards">{data.classes.map(cl=>{
      const course=personal.courses.find(c=>c.id===cl.course_id);
      return <article className="panel" key={cl.id}><h3>{cl.name}</h3>{course&&<p>{localized(course,locale)}</p>}
        <ActionForm kind="assignment" caption="assignBook" values={{class_id:cl.id,course_id:cl.course_id}}>
          <Choice name="book_id" label={t('book')} options={selectable.map(b=>({id:b.id,name:localized(b,locale)}))} placeholder={t('choose')}/>
          <Choice name="required" label={t('access')} value="no" options={[{id:'no',name:t('recommended')},{id:'yes',name:t('required')}]}/>
        </ActionForm>
        <ul className="plain-list">{personal.assignments.filter(a=>a.class_id===cl.id||a.class_id===null&&a.course_id===cl.course_id).map(a=><li key={a.id}>
          {books.has(a.book_id)&&<Link href={'/books/'+books.get(a.book_id)!.slug}>{localized(books.get(a.book_id)!,locale)}</Link>}
          {a.assigned_by===profile.id&&<ActionForm kind="removeAssignment" caption="remove" values={{id:a.id}} inline/>}
        </li>)}</ul>
      </article>;
    })}</div>{!data.classes.length&&<p className="empty">{t('noItems')}</p>}</section>
    <section className="workspace-section"><h2>{t('students')} · {t('progress')}</h2>
      <div className="panel"><ul className="plain-list">{data.progress.length?data.progress.map(p=>{
        const book=books.get(p.book_id),student=data.profiles.find(row=>p.user_id===row.id);
        return <li key={p.user_id+':'+p.book_id}>{student?.display_name??t('student')} · {book?localized(book,locale):t('book')} <small>{book?t('pageOf',{page:p.page,total:book.total_pages}):p.page}</small></li>;
      }):<li>{t('noItems')}</li>}</ul></div>
    </section>
  </Workspace>;
}
