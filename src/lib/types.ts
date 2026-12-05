export type Locale = 'en' | 'km';
export type Role = 'student' | 'teacher' | 'admin';
export type BookStatus = 'draft' | 'published' | 'archived';
export type Book = {
  id: string; slug: string; title_en: string; title_km: string; author: string;
  description_en: string; description_km: string; language: 'en' | 'km' | 'both';
  total_pages: number; publication_year: number | null; publisher: string | null;
  access_type: 'school' | 'restricted'; allow_download: boolean; status: BookStatus;
  public_metadata: boolean; featured: boolean; created_at: string;
  updated_at: string; published_at: string | null; category_ids: string[];
  pdf_uploaded_at?: string | null;
  demo_cover?: string; has_pdf?: boolean; has_cover?: boolean;
};
export type Category = {id: string; slug: string; name_en: string; name_km: string};
export type Profile = {
  id: string; role: Role; display_name: string; student_id: string | null;
  telegram_user_id?: number | null; telegram_username?: string | null;
  suspended: boolean; locale: Locale; theme: 'system' | 'light' | 'dark';
};
export type Progress = {book_id: string; user_id: string; page: number; furthest_page: number; updated_at: string};
export type Bookmark = {book_id: string; page: number; note: string; created_at: string};
export type Course = {id: string; code: string; title_en: string; title_km: string; description: string};
export type CourseClass = {id: string; course_id: string; semester_id: string | null; name: string};
export type CourseBook = {id: string; course_id: string; class_id: string | null; book_id: string; required: boolean; assigned_by: string | null};
export type Announcement = {id: string; title_en: string; title_km: string; body_en: string; body_km: string; published: boolean; created_at: string};
export const localized = (row: {title_en: string; title_km: string}, locale: string) =>
  locale === 'km' ? row.title_km : row.title_en;
export const categoryLabel = (row: Category, locale: string) => locale === 'km' ? row.name_km : row.name_en;
