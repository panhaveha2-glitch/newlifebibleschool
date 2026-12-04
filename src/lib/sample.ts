import type {Book, Course, CourseClass, Profile} from './types';

export const samples = [
  ['foundations-of-faith','Foundations of Faith','គ្រឹះនៃជំនឿ','NLBS Learning Resources','An introduction to the core beliefs of the Christian faith and how they shape everyday discipleship.','សេចក្តីណែនាំអំពីជំនឿគ្រីស្ទបរិស័ទ និងការអនុវត្តក្នុងជីវិតប្រចាំថ្ងៃ។',4],
  ['journey-through-the-old-testament','Journey Through the Old Testament','ដំណើរឆ្លងកាត់សញ្ញាចាស់','NLBS Learning Resources','Trace the story of covenant, promise, worship, and hope across the Old Testament.','សិក្សាពីសម្ពន្ធមេត្រី សេចក្តីសន្យា ការថ្វាយបង្គំ និងសេចក្តីសង្ឃឹមក្នុងសញ្ញាចាស់។',1],
  ['the-life-and-teaching-of-jesus','The Life and Teaching of Jesus','ជីវិត និងការបង្រៀនរបស់ព្រះយេស៊ូវ','NLBS Learning Resources','Explore the life and teaching of Jesus in the four Gospels with guided reflection.','សិក្សាជីវិត និងការបង្រៀនរបស់ព្រះយេស៊ូវតាមរយៈដំណឹងល្អទាំងបួន។',2],
  ['called-to-serve','Called to Serve','ត្រាស់ហៅឱ្យបម្រើ','NLBS Learning Resources','Study Christian leadership through practices that put service and community first.','សិក្សាភាពជាអ្នកដឹកនាំគ្រីស្ទបរិស័ទតាមរយៈការបម្រើសហគមន៍។',6],
  ['a-life-of-prayer','A Life of Prayer','ជីវិតនៃការអធិស្ឋាន','NLBS Learning Resources','Develop a regular rhythm of prayer, worship, and reflection.','អភិវឌ្ឍទម្លាប់អធិស្ឋាន ថ្វាយបង្គំ និងសញ្ជឹងគិត។',8],
  ['reading-scripture-well','Reading Scripture Well','ការអានព្រះគម្ពីរដោយយល់ដឹង','NLBS Learning Resources','Practice reading Scripture attentively with attention to literary and historical context.','អនុវត្តការអានព្រះគម្ពីរដោយយកចិត្តទុកដាក់លើបរិបទអក្សរសាស្ត្រ និងប្រវត្តិសាស្ត្រ។',12],
  ['growing-in-grace','Growing in Grace','លូតលាស់ក្នុងព្រះគុណ','NLBS Learning Resources','Reflect on habits that sustain spiritual growth, individually and in community.','សញ្ជឹងគិតអំពីទម្លាប់ដែលគាំទ្រការលូតលាស់ខាងវិញ្ញាណ។',5],
  ['witness-and-mission','Witness and Mission','ការធ្វើបន្ទាល់ និងបេសកកម្ម','NLBS Learning Resources','Connect faithful witness and practical service to the communities around you.','ភ្ជាប់ការធ្វើបន្ទាល់ និងការបម្រើទៅនឹងសហគមន៍ជុំវិញអ្នក។',9]
] as const;
export const sampleBooks: Book[] = samples.map(([slug,title_en,title_km,author,description_en,description_km,category], i) => ({
  id: '20000000-0000-4000-8000-' + String(i+1).padStart(12,'0'), slug,title_en,title_km,author,description_en,description_km,
  language: 'en', total_pages: 4, publication_year: 2026, publisher: 'NLBS Learning Resources', access_type: i===3 ? 'restricted' : 'school',
  allow_download: false, status: 'published', public_metadata: true, featured: i<4,
  created_at: '2026-11-26T12:00:00Z', updated_at: '2026-11-26T12:00:00Z', published_at: '2026-11-' + (20+i) + 'T12:00:00Z',
  category_ids: ['10000000-0000-4000-8000-' + String(category).padStart(12,'0')],
  demo_cover: '/images/covers/' + slug + '.png',has_pdf:true,has_cover:true,pdf_uploaded_at:'2026-11-' + (20+i) + 'T12:00:00Z',
}));
export const sampleProfiles: Profile[] = [
  {id:'30000000-0000-4000-8000-000000000001',role:'student',display_name:'Dara (Demo)',student_id:'NLBS-DEMO-01',suspended:false,locale:'en',theme:'system'},
  {id:'30000000-0000-4000-8000-000000000002',role:'teacher',display_name:'Sophea (Demo)',student_id:null,suspended:false,locale:'en',theme:'system'},
  {id:'30000000-0000-4000-8000-000000000003',role:'admin',display_name:'Administrator (Demo)',student_id:null,suspended:false,locale:'en',theme:'system'}
];
export const sampleCourse: Course = {id:'40000000-0000-4000-8000-000000000001',code:'BIB-101',title_en:'Introduction to Biblical Studies',title_km:'សេចក្តីណែនាំអំពីការសិក្សាព្រះគម្ពីរ',description:''};
export const sampleClass: CourseClass = {id:'50000000-0000-4000-8000-000000000001',course_id:sampleCourse.id,semester_id:null,name:'Demo class A'};
