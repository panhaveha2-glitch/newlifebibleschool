import {getLocale,getTranslations} from 'next-intl/server';
import {adminBooks} from '@/lib/catalog';
import {courseAdmin,people} from '@/lib/workspace/data';
import {localized,type Course,type CourseClass} from '@/lib/types';
import {ActionForm} from '@/components/ui/action-form';
import {Choice,Field,TextArea} from './fields';

export async function AcademicAdmin(){
  const [t,locale,data,profiles,books]=await Promise.all([getTranslations(),getLocale(),courseAdmin(),people(),adminBooks()]);
  const courseOptions=data.courses.map(c=>({id:c.id,name:c.code+' · '+localized(c,locale)}));
  const classOptions=data.classes.map(c=>({id:c.id,name:c.name}));
  const bookOptions=books.filter(b=>b.status==='published').map(b=>({id:b.id,name:localized(b,locale)}));
  const profileLabel=(id:string)=>profiles.find(p=>p.id===id)?.display_name||t('student');
  function courseForm(c?:Course){
    return <ActionForm kind="course" values={{id:c?.id??''}}>
      <Field label={t('code')} name="code" value={c?.code} limit={40}/>
      <Field label={t('title')+' · '+t('english')} name="title_en" value={c?.title_en}/>
      <Field label={t('title')+' · '+t('khmer')} name="title_km" value={c?.title_km}/>
      <TextArea label={t('description')} name="description" value={c?.description}/>
    </ActionForm>;
  }
  function classForm(c?:CourseClass){
    return <ActionForm kind="class" values={{id:c?.id??''}}>
      <Field label={t('class')} name="name" value={c?.name}/>
      <Choice label={t('course')} name="course_id" value={c?.course_id} options={courseOptions} placeholder={t('choose')}/>
      <Choice label={t('semesters')} name="semester_id" value={c?.semester_id??''} options={data.terms} placeholder={t('choose')} required={false}/>
    </ActionForm>;
  }
  function dates(){
    return <div className="form-grid"><Field type="date" label={t('starts')} name="starts_on"/><Field type="date" label={t('ends')} name="ends_on"/></div>;
  }
  return <>
    <div className="workspace-cards">
      <section className="panel"><h2>{t('courses')}</h2>{courseForm()}<div className="accordion-list">{data.courses.map(c=><details key={c.id}><summary>{c.code} · {localized(c,locale)}</summary>{courseForm(c)}</details>)}</div></section>
      <section className="panel"><h2>{t('classes')}</h2>{classForm()}<div className="accordion-list">{data.classes.map(c=><details key={c.id}><summary>{c.name}</summary>{classForm(c)}<ul className="plain-list">
        {data.enrollments.filter(e=>e.class_id===c.id).map(e=><li key={e.student_id}>{profileLabel(e.student_id)}<ActionForm kind="enroll" caption="remove" values={{class_id:c.id,user:e.student_id,enabled:'no'}} inline/></li>)}
        {data.teachers.filter(e=>e.class_id===c.id).map(e=><li key={e.teacher_id}>{profileLabel(e.teacher_id)}<ActionForm kind="assignTeacher" caption="remove" values={{class_id:c.id,user:e.teacher_id,enabled:'no'}} inline/></li>)}
      </ul></details>)}</div></section>
      <section className="panel"><h2>{t('years')}</h2><ActionForm kind="year"><Field label={t('name')} name="name"/>{dates()}</ActionForm><ul className="plain-list">{data.years.map(y=><li key={y.id}>{y.name}<small>{y.starts_on} · {y.ends_on}</small></li>)}</ul></section>
      <section className="panel"><h2>{t('semesters')}</h2><ActionForm kind="semester"><Choice label={t('years')} name="academic_year_id" options={data.years} placeholder={t('choose')}/><Field label={t('name')} name="name"/>{dates()}</ActionForm><ul className="plain-list">{data.terms.map(y=><li key={y.id}>{y.name}<small>{y.starts_on} · {y.ends_on}</small></li>)}</ul></section>
      {(['enroll','assignTeacher'] as const).map(kind=><section className="panel" key={kind}><h2>{t(kind)}</h2><ActionForm kind={kind} caption={kind} values={{enabled:'yes'}}>
        <Choice label={t('class')} name="class_id" options={classOptions} placeholder={t('choose')}/>
        <Choice label={t(kind==='enroll'?'student':'teacher')} name="user" options={profiles.filter(p=>p.role===(kind==='enroll'?'student':'teacher')).map(p=>({id:p.id,name:p.display_name||t(p.role)}))} placeholder={t('choose')}/>
      </ActionForm></section>)}
      <section className="panel"><h2>{t('assignBook')}</h2><ActionForm kind="assignment" caption="assignBook">
        <Choice label={t('course')} name="course_id" options={courseOptions} placeholder={t('choose')}/>
        <Choice label={t('class')} name="class_id" options={classOptions} placeholder={t('courseWide')} required={false}/>
        <Choice label={t('book')} name="book_id" options={bookOptions} placeholder={t('choose')}/>
        <Choice label={t('access')} name="required" value="no" options={[{id:'no',name:t('recommended')},{id:'yes',name:t('required')}]}/>
      </ActionForm></section>
      <section className="panel"><h2>{t('assigned')}</h2><ul className="plain-list">{data.assignments.length?data.assignments.map(a=>{
        const b=books.find(book=>book.id===a.book_id),c=data.courses.find(course=>course.id===a.course_id);
        return <li key={a.id}><div>{b?localized(b,locale):t('book')}<small>{c?.code} · {a.class_id?data.classes.find(cl=>cl.id===a.class_id)?.name:t('courseWide')} · {t(a.required?'required':'recommended')}</small></div><ActionForm kind="removeAssignment" caption="remove" values={{id:a.id}} inline/></li>;
      }):<li>{t('noItems')}</li>}</ul></section>
    </div>
  </>;
}
