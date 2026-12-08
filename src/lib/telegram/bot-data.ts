import 'server-only';
import {bibleApiConfigured, fetchBibleChapter, listBibleVersions} from '@/lib/bible';
import {findBibleBook, khmerBibleComUrl, type PassageBlock} from '@/lib/bible-books';
import {bookColumns, listCategories as loadCatalogCategories, normalizeSearch} from '@/lib/catalog';
import {demo, demoCanRead, demoClass} from '@/lib/demo';
import {connected, hasServiceKey, service} from '@/lib/supabase/server';
import type {Book, Profile} from '@/lib/types';
import type {
  BotAnnouncementItem,
  BotAssignmentItem,
  BotBibleChapterView,
  BotBookDetail,
  BotBookmarkItem,
  BotCategoryItem,
  BotCourseItem,
  BotDataStore,
  BotLinkedProfile,
  BotProgressItem,
  BotSession,
  BotStudentSummary,
} from './bot-types';

const memorySessions = new Map<number, BotSession>();

function isMissingRelationOrColumn(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    /telegram_bot_sessions|telegram_user_id/i.test(error.message ?? '')
  );
}

function toLinkedProfile(row: {
  id: string;
  role: string;
  display_name: string;
  student_id: string | null;
  telegram_user_id?: number | null;
  telegram_username?: string | null;
  locale: string;
  suspended: boolean;
}): BotLinkedProfile {
  return {
    id: row.id,
    role: row.role === 'admin' ? 'admin' : row.role === 'teacher' ? 'teacher' : 'student',
    display_name: row.display_name,
    student_id: row.student_id,
    telegram_user_id: row.telegram_user_id ?? null,
    telegram_username: row.telegram_username ?? null,
    locale: row.locale === 'en' ? 'en' : 'km',
    suspended: Boolean(row.suspended),
  };
}

function toDemoProfile(profile: BotLinkedProfile): Profile {
  return {
    id: profile.id,
    role: profile.role,
    display_name: profile.display_name,
    student_id: profile.student_id,
    telegram_user_id: profile.telegram_user_id,
    telegram_username: profile.telegram_username,
    suspended: profile.suspended,
    locale: profile.locale,
    theme: 'system',
  };
}

function formatPassageExcerpt(blocks: PassageBlock[], maxChars = 1100): string | null {
  const lines: string[] = [];
  let total = 0;

  for (const block of blocks) {
    const rendered = block.parts
      .map(part => (part.type === 'verse' ? `[${part.value}] ` : part.value))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rendered) continue;
    if (total + rendered.length + 1 > maxChars) {
      const remaining = maxChars - total;
      if (remaining > 40) {
        lines.push(`${rendered.slice(0, remaining - 1).trimEnd()}…`);
      }
      break;
    }
    lines.push(rendered);
    total += rendered.length + 1;
  }

  return lines.length > 0 ? lines.join('\n') : null;
}

async function computeReadableBookIds(
  profile: BotLinkedProfile | null,
  bookIds: string[],
): Promise<{readableIds: Set<string>; assignedBookIds: Set<string>}> {
  const readableIds = new Set<string>();
  const assignedBookIds = new Set<string>();
  if (!profile || profile.suspended || bookIds.length === 0) {
    return {readableIds, assignedBookIds};
  }

  if (!connected || !hasServiceKey()) {
    const state = demo();
    const demoProfile = toDemoProfile(profile);
    for (const id of bookIds) {
      const book = state.books.find(b => b.id === id);
      if (book && demoCanRead(demoProfile, book)) readableIds.add(id);
    }
    return {readableIds, assignedBookIds};
  }

  const db = service();
  const [permRes, classRes] = await Promise.all([
    db.from('book_permissions').select('book_id,expires_at').eq('user_id', profile.id).in('book_id', bookIds),
    profile.role === 'teacher'
      ? db.from('teacher_assignments').select('class_id,classes(course_id)').eq('teacher_id', profile.id)
      : db.from('enrollments').select('class_id,classes(course_id)').eq('student_id', profile.id),
  ]);

  const now = Date.now();
  for (const row of permRes.data ?? []) {
    if (!row.expires_at || Date.parse(row.expires_at) > now) {
      readableIds.add(String(row.book_id));
    }
  }

  const classRows = (classRes.data ?? []) as unknown as Array<{
    class_id: string;
    classes: {course_id: string} | {course_id: string}[] | null;
  }>;
  const classIds = new Set<string>();
  const courseIds = new Set<string>();
  for (const row of classRows) {
    classIds.add(row.class_id);
    const courseObj = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    if (courseObj?.course_id) courseIds.add(courseObj.course_id);
  }

  if (courseIds.size > 0) {
    const cbRes = await db
      .from('course_books')
      .select('book_id,course_id,class_id')
      .in('course_id', [...courseIds])
      .in('book_id', bookIds);
    for (const row of cbRes.data ?? []) {
      if (!row.class_id || classIds.has(String(row.class_id))) {
        readableIds.add(String(row.book_id));
        assignedBookIds.add(String(row.book_id));
      }
    }
  }

  return {readableIds, assignedBookIds};
}

function evaluateCanRead(
  book: {id: string; status: string; access_type: 'school' | 'restricted'},
  profile: BotLinkedProfile | null,
  readableIds: Set<string>,
): boolean {
  if (!profile || profile.suspended) return false;
  if (profile.role === 'admin') return true;
  if (book.status !== 'published') return false;
  if (book.access_type === 'school') return true;
  return readableIds.has(book.id);
}

async function resolveUserCourseScopes(profile: BotLinkedProfile): Promise<{
  courses: Array<{id: string; code: string; title_en: string; title_km: string; class_name: string | null}>;
  courseIds: string[];
  classIds: string[];
}> {
  const db = service();
  if (profile.role === 'admin') {
    const {data} = await db.from('courses').select('id,code,title_en,title_km').order('code');
    const courses = (data ?? []).map(c => ({...c, class_name: null}));
    return {courses, courseIds: courses.map(c => c.id), classIds: []};
  }

  const membership =
    profile.role === 'teacher'
      ? await db.from('teacher_assignments').select('class_id,classes(id,name,course_id,courses(id,code,title_en,title_km))').eq('teacher_id', profile.id)
      : await db.from('enrollments').select('class_id,classes(id,name,course_id,courses(id,code,title_en,title_km))').eq('student_id', profile.id);

  const courses: BotCourseItem[] = [];
  const seen = new Set<string>();
  const courseIds: string[] = [];
  const classIds: string[] = [];

  for (const raw of (membership.data ?? []) as unknown as Array<{
    class_id: string;
    classes:
      | {
          id: string;
          name: string;
          course_id: string;
          courses: {id: string; code: string; title_en: string; title_km: string} | null;
        }
      | null;
  }>) {
    if (!raw.classes?.courses) continue;
    classIds.push(raw.class_id);
    const course = raw.classes.courses;
    const key = `${course.id}:${raw.classes.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      courses.push({
        id: course.id,
        code: course.code,
        title_en: course.title_en,
        title_km: course.title_km,
        class_name: raw.classes.name,
      });
    }
    if (!courseIds.includes(course.id)) courseIds.push(course.id);
  }

  return {courses, courseIds, classIds};
}

export function createLiveBotDataStore(): BotDataStore {
  return {
    async getSession(telegramUserId, defaultLocale = 'km') {
      if (connected && hasServiceKey()) {
        const {data, error} = await service()
          .from('telegram_bot_sessions')
          .select('telegram_user_id,chat_id,locale,pending_action')
          .eq('telegram_user_id', telegramUserId)
          .maybeSingle();
        if (!error && data) {
          return {
            telegram_user_id: Number(data.telegram_user_id),
            chat_id: Number(data.chat_id),
            locale: data.locale === 'en' ? 'en' : 'km',
            pending_action: data.pending_action === 'search' ? 'search' : null,
          };
        }
        if (error && !isMissingRelationOrColumn(error)) {
          console.error('[telegram-bot] session read failed:', error.code ?? error.message);
        }
      }

      const cached = memorySessions.get(telegramUserId);
      if (cached) return cached;

      return {
        telegram_user_id: telegramUserId,
        chat_id: telegramUserId,
        locale: defaultLocale,
        pending_action: null,
      };
    },

    async saveSession(session) {
      memorySessions.set(session.telegram_user_id, {...session});
      if (!connected || !hasServiceKey()) return;

      const {error} = await service()
        .from('telegram_bot_sessions')
        .upsert(
          {
            telegram_user_id: session.telegram_user_id,
            chat_id: session.chat_id,
            locale: session.locale,
            pending_action: session.pending_action,
            updated_at: new Date().toISOString(),
          },
          {onConflict: 'telegram_user_id'},
        );
      if (error && !isMissingRelationOrColumn(error)) {
        console.error('[telegram-bot] session upsert failed:', error.code ?? error.message);
      }
    },

    async findLinkedProfile(telegramUserId) {
      const fallbackStudentId = `tg:${telegramUserId}`;
      if (!connected || !hasServiceKey()) {
        const found = demo().profiles.find(
          p => p.telegram_user_id === telegramUserId || p.student_id === fallbackStudentId,
        );
        return found ? toLinkedProfile(found) : null;
      }

      const db = service();
      const byTg = await db
        .from('profiles')
        .select('id,role,display_name,student_id,telegram_user_id,telegram_username,locale,suspended')
        .eq('telegram_user_id', telegramUserId)
        .maybeSingle();

      if (!byTg.error) {
        if (byTg.data) return toLinkedProfile(byTg.data);
        const byFallback = await db
          .from('profiles')
          .select('id,role,display_name,student_id,telegram_user_id,telegram_username,locale,suspended')
          .eq('student_id', fallbackStudentId)
          .maybeSingle();
        return byFallback.data ? toLinkedProfile(byFallback.data) : null;
      }

      if (!isMissingRelationOrColumn(byTg.error)) return null;
      const fallback = await db
        .from('profiles')
        .select('id,role,display_name,student_id,locale,suspended')
        .eq('student_id', fallbackStudentId)
        .maybeSingle();
      return fallback.data ? toLinkedProfile(fallback.data) : null;
    },

    async syncProfileLocale(profileId, locale) {
      if (!connected || !hasServiceKey()) {
        const found = demo().profiles.find(p => p.id === profileId);
        if (found) found.locale = locale;
        return;
      }
      await service().from('profiles').update({locale}).eq('id', profileId);
    },

    async listCategories(): Promise<BotCategoryItem[]> {
      if (!connected || !hasServiceKey()) {
        return demo().categories;
      }
      return loadCatalogCategories();
    },

    async listBooks({query = '', categoryId, page = 0, pageSize = 5, profile = null}) {
      const safePage = Math.max(0, Math.floor(page));
      const search = normalizeSearch(query);
      const cats = await this.listCategories();
      const category = categoryId ? cats.find(c => c.id === categoryId) ?? null : null;
      if (categoryId && !category) return {books: [], total: 0, category: null};

      if (!connected || !hasServiceKey()) {
        const demoProfile = profile ? toDemoProfile(profile) : null;
        const filtered = demo().books.filter(book => {
          const visible =
            (book.status === 'published' && book.public_metadata) ||
            (demoProfile && (demoProfile.role === 'admin' || demoCanRead(demoProfile, book)));
          if (!visible) return false;
          if (categoryId && !book.category_ids.includes(categoryId)) return false;
          if (
            search &&
            ![book.title_en, book.title_km, book.author].some(v => v.toLowerCase().includes(search.toLowerCase()))
          ) {
            return false;
          }
          return true;
        });
        const slice = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
        return {
          total: filtered.length,
          category,
          books: slice.map(book => ({
            id: book.id,
            slug: book.slug,
            title_en: book.title_en,
            title_km: book.title_km,
            author: book.author,
            language: book.language,
            total_pages: book.total_pages,
            access_type: book.access_type,
            canRead: demoProfile ? demoCanRead(demoProfile, book) : false,
          })),
        };
      }

      const db = service();
      const selectCols = categoryId ? `${bookColumns},book_categories!inner(category_id)` : bookColumns;
      let dbQuery = db
        .from('books')
        .select(selectCols, {count: 'exact'})
        .eq('status', 'published');

      if (!profile || profile.suspended || profile.role !== 'admin') {
        dbQuery = dbQuery.eq('public_metadata', true);
      }
      if (categoryId) dbQuery = dbQuery.eq('book_categories.category_id', categoryId);
      if (search) {
        dbQuery = dbQuery.or(['title_en', 'title_km', 'author'].map(k => `${k}.ilike.%${search}%`).join(','));
      }

      const from = safePage * pageSize;
      const to = from + pageSize - 1;
      const {data, error, count} = await dbQuery
        .order('featured', {ascending: false})
        .order('published_at', {ascending: false, nullsFirst: false})
        .order('id')
        .range(from, to);

      if (error) {
        console.error('[telegram-bot] listBooks failed:', error.code ?? error.message);
        return {books: [], total: 0, category};
      }

      const rows = (data ?? []) as unknown as Array<
        Pick<
          Book,
          'id' | 'slug' | 'title_en' | 'title_km' | 'author' | 'language' | 'total_pages' | 'access_type' | 'status'
        >
      >;
      const {readableIds} = await computeReadableBookIds(
        profile,
        rows.map(r => r.id),
      );

      return {
        total: count ?? rows.length,
        category,
        books: rows.map(row => ({
          id: row.id,
          slug: row.slug,
          title_en: row.title_en,
          title_km: row.title_km,
          author: row.author,
          language: row.language,
          total_pages: row.total_pages,
          access_type: row.access_type,
          canRead: evaluateCanRead(row, profile, readableIds),
        })),
      };
    },

    async getBookById(bookId, profile) {
      return loadSingleBook({column: 'id', value: bookId, profile});
    },

    async getBookBySlug(slug, profile) {
      return loadSingleBook({column: 'slug', value: slug, profile});
    },

    async getBibleChapter(bookId, chapter, locale): Promise<BotBibleChapterView | null> {
      const book = findBibleBook(bookId);
      if (!book) return null;
      const safeChapter = Math.min(book.chapters, Math.max(1, Math.floor(chapter)));
      const bibleComUrl = khmerBibleComUrl(book.id, safeChapter);

      let excerpt: string | null = null;
      let versionAbbr: string | null = null;
      let copyright: string | null = null;

      if (bibleApiConfigured()) {
        const versions = await listBibleVersions();
        const chosen =
          locale === 'km'
            ? (versions.khmer[0] ?? versions.english[0])
            : (versions.english[0] ?? versions.khmer[0]);
        if (chosen) {
          const passage = await fetchBibleChapter(chosen, book.id, safeChapter);
          if (passage) {
            excerpt = formatPassageExcerpt(passage.blocks);
            versionAbbr = passage.version.abbreviation;
            copyright = passage.version.copyright;
          }
        }
      }

      return {
        bookId: book.id,
        testament: book.testament,
        bookEn: book.en,
        bookKm: book.km,
        chapter: safeChapter,
        totalChapters: book.chapters,
        bibleComUrl,
        excerpt,
        versionAbbr,
        copyright,
      };
    },

    async getStudentSummary(profile): Promise<BotStudentSummary> {
      const [courses, assignments, bookmarks, progress] = await Promise.all([
        this.getStudentCourses(profile),
        this.getStudentAssignments(profile),
        this.getStudentBookmarks(profile),
        this.getStudentProgress(profile),
      ]);

      let favoriteCount = 0;
      if (!connected || !hasServiceKey()) {
        favoriteCount = [...demo().favorites].filter(f => f.startsWith(`${profile.id}:`)).length;
      } else {
        const favRes = await service()
          .from('favorites')
          .select('*', {count: 'exact', head: true})
          .eq('user_id', profile.id);
        favoriteCount = favRes.count ?? 0;
      }

      return {
        profile,
        courseCount: courses.length,
        assignmentCount: assignments.length,
        bookmarkCount: bookmarks.length,
        favoriteCount,
        inProgressCount: progress.length,
      };
    },

    async getStudentCourses(profile): Promise<BotCourseItem[]> {
      if (profile.suspended) return [];
      if (!connected || !hasServiceKey()) {
        const state = demo();
        const demoProfile = toDemoProfile(profile);
        const classes = state.classes.filter(cl => demoClass(demoProfile, cl.id));
        if (profile.role === 'admin') {
          return state.courses.map(c => ({id: c.id, code: c.code, title_en: c.title_en, title_km: c.title_km, class_name: null}));
        }
        return classes
          .map((cl): BotCourseItem | null => {
            const c = state.courses.find(course => course.id === cl.course_id);
            return c ? {id: c.id, code: c.code, title_en: c.title_en, title_km: c.title_km, class_name: cl.name} : null;
          })
          .filter((item): item is BotCourseItem => Boolean(item));
      }

      const scope = await resolveUserCourseScopes(profile);
      return scope.courses;
    },

    async getStudentAssignments(profile): Promise<BotAssignmentItem[]> {
      if (profile.suspended) return [];
      if (!connected || !hasServiceKey()) {
        const state = demo();
        const demoProfile = toDemoProfile(profile);
        const classes = state.classes.filter(cl => demoClass(demoProfile, cl.id));
        const courses = state.courses.filter(c => profile.role === 'admin' || classes.some(cl => cl.course_id === c.id));
        return state.assignments
          .filter(a => (a.class_id ? classes.some(c => c.id === a.class_id) : courses.some(c => c.id === a.course_id)))
          .map(a => {
            const course = state.courses.find(c => c.id === a.course_id);
            const book = state.books.find(b => b.id === a.book_id);
            if (!course || !book || book.status !== 'published') return null;
            return {
              id: a.id,
              course_code: course.code,
              course_title_en: course.title_en,
              course_title_km: course.title_km,
              book_id: book.id,
              book_slug: book.slug,
              book_title_en: book.title_en,
              book_title_km: book.title_km,
              required: a.required,
            };
          })
          .filter((item): item is BotAssignmentItem => Boolean(item));
      }

      const scope = await resolveUserCourseScopes(profile);
      if (scope.courseIds.length === 0) return [];
      const db = service();
      const {data, error} = await db
        .from('course_books')
        .select('id,course_id,class_id,book_id,required,courses(code,title_en,title_km),books(id,slug,title_en,title_km,status)')
        .in('course_id', scope.courseIds)
        .limit(50);

      if (error) return [];
      const classSet = new Set(scope.classIds);
      const items: BotAssignmentItem[] = [];
      for (const row of (data ?? []) as unknown as Array<{
        id: string;
        class_id: string | null;
        required: boolean;
        courses: {code: string; title_en: string; title_km: string} | null;
        books: {id: string; slug: string; title_en: string; title_km: string; status: string} | null;
      }>) {
        if (!row.courses || !row.books || row.books.status !== 'published') continue;
        if (profile.role !== 'admin' && row.class_id && !classSet.has(row.class_id)) continue;
        items.push({
          id: row.id,
          course_code: row.courses.code,
          course_title_en: row.courses.title_en,
          course_title_km: row.courses.title_km,
          book_id: row.books.id,
          book_slug: row.books.slug,
          book_title_en: row.books.title_en,
          book_title_km: row.books.title_km,
          required: row.required,
        });
      }
      return items;
    },

    async getStudentBookmarks(profile): Promise<BotBookmarkItem[]> {
      if (profile.suspended) return [];
      if (!connected || !hasServiceKey()) {
        const state = demo();
        return [...state.bookmarks.values()]
          .filter(b => b.user_id === profile.id)
          .map(b => {
            const book = state.books.find(item => item.id === b.book_id);
            if (!book) return null;
            return {
              book_id: book.id,
              book_slug: book.slug,
              book_title_en: book.title_en,
              book_title_km: book.title_km,
              total_pages: book.total_pages,
              page: b.page,
              note: b.note,
            };
          })
          .filter((item): item is BotBookmarkItem => Boolean(item))
          .slice(0, 10);
      }

      const {data, error} = await service()
        .from('bookmarks')
        .select('book_id,page,note,created_at,books(id,slug,title_en,title_km,total_pages,status)')
        .eq('user_id', profile.id)
        .order('created_at', {ascending: false})
        .limit(10);

      if (error) return [];
      return (data ?? [])
        .map(raw => {
          const row = raw as unknown as {
            page: number;
            note: string;
            books: {id: string; slug: string; title_en: string; title_km: string; total_pages: number; status: string} | null;
          };
          if (!row.books || row.books.status !== 'published') return null;
          return {
            book_id: row.books.id,
            book_slug: row.books.slug,
            book_title_en: row.books.title_en,
            book_title_km: row.books.title_km,
            total_pages: row.books.total_pages,
            page: row.page,
            note: row.note,
          };
        })
        .filter((item): item is BotBookmarkItem => Boolean(item));
    },

    async getStudentProgress(profile): Promise<BotProgressItem[]> {
      if (profile.suspended) return [];
      if (!connected || !hasServiceKey()) {
        const state = demo();
        return [...state.progress.values()]
          .filter(p => p.user_id === profile.id)
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          .map(p => {
            const book = state.books.find(item => item.id === p.book_id);
            if (!book) return null;
            return {
              book_id: book.id,
              book_slug: book.slug,
              book_title_en: book.title_en,
              book_title_km: book.title_km,
              total_pages: book.total_pages,
              page: p.page,
              furthest_page: p.furthest_page,
              updated_at: p.updated_at,
            };
          })
          .filter((item): item is BotProgressItem => Boolean(item))
          .slice(0, 10);
      }

      const {data, error} = await service()
        .from('reading_progress')
        .select('book_id,page,furthest_page,updated_at,books(id,slug,title_en,title_km,total_pages,status)')
        .eq('user_id', profile.id)
        .order('updated_at', {ascending: false})
        .limit(10);

      if (error) return [];
      return (data ?? [])
        .map(raw => {
          const row = raw as unknown as {
            page: number;
            furthest_page: number;
            updated_at: string;
            books: {id: string; slug: string; title_en: string; title_km: string; total_pages: number; status: string} | null;
          };
          if (!row.books || row.books.status !== 'published') return null;
          return {
            book_id: row.books.id,
            book_slug: row.books.slug,
            book_title_en: row.books.title_en,
            book_title_km: row.books.title_km,
            total_pages: row.books.total_pages,
            page: row.page,
            furthest_page: row.furthest_page,
            updated_at: row.updated_at,
          };
        })
        .filter((item): item is BotProgressItem => Boolean(item));
    },

    async listAnnouncements(): Promise<BotAnnouncementItem[]> {
      if (!connected || !hasServiceKey()) {
        return demo().announcements.filter(a => a.published).slice(0, 5);
      }
      const {data, error} = await service()
        .from('announcements')
        .select('id,title_en,title_km,body_en,body_km,created_at')
        .eq('published', true)
        .order('created_at', {ascending: false})
        .limit(5);
      if (error) return [];
      return (data ?? []) as BotAnnouncementItem[];
    },

    async getSupportContact(): Promise<string> {
      if (!connected || !hasServiceKey()) {
        return demo().settings.contact_email || '';
      }
      const {data} = await service().from('platform_settings').select('value').eq('key', 'contact_email').maybeSingle();
      return typeof data?.value === 'string' ? data.value : '';
    },
  };
}

async function loadSingleBook({
  column,
  value,
  profile,
}: {
  column: 'id' | 'slug';
  value: string;
  profile: BotLinkedProfile | null;
}): Promise<BotBookDetail | null> {
  if (!connected || !hasServiceKey()) {
    const demoProfile = profile ? toDemoProfile(profile) : null;
    const found = demo().books.find(b => b[column] === value && b.status === 'published');
    if (!found) return null;
    const canRead = demoProfile ? demoCanRead(demoProfile, found) : false;
    if (!found.public_metadata && !canRead && demoProfile?.role !== 'admin') return null;
    const prog = demoProfile ? demo().progress.get(`${demoProfile.id}:${found.id}`) : undefined;
    return {
      id: found.id,
      slug: found.slug,
      title_en: found.title_en,
      title_km: found.title_km,
      author: found.author,
      description_en: found.description_en,
      description_km: found.description_km,
      language: found.language,
      total_pages: found.total_pages,
      publication_year: found.publication_year,
      publisher: found.publisher,
      access_type: found.access_type,
      canRead,
      progress: prog ? {page: prog.page, furthest_page: prog.furthest_page} : null,
    };
  }

  const db = service();
  const {data, error} = await db
    .from('books')
    .select(bookColumns)
    .eq(column, value)
    .eq('status', 'published')
    .maybeSingle();

  if (error || !data) return null;
  const book = data as unknown as Book;
  const {readableIds} = await computeReadableBookIds(profile, [book.id]);
  const canRead = evaluateCanRead(book, profile, readableIds);
  if (!book.public_metadata && !canRead && profile?.role !== 'admin') {
    return null;
  }

  let progress: {page: number; furthest_page: number} | null = null;
  if (profile && !profile.suspended) {
    const progRes = await db
      .from('reading_progress')
      .select('page,furthest_page')
      .eq('user_id', profile.id)
      .eq('book_id', book.id)
      .maybeSingle();
    if (progRes.data) {
      progress = {page: progRes.data.page, furthest_page: progRes.data.furthest_page};
    }
  }

  return {
    id: book.id,
    slug: book.slug,
    title_en: book.title_en,
    title_km: book.title_km,
    author: book.author,
    description_en: book.description_en,
    description_km: book.description_km,
    language: book.language,
    total_pages: book.total_pages,
    publication_year: book.publication_year,
    publisher: book.publisher,
    access_type: book.access_type,
    canRead,
    progress,
  };
}
