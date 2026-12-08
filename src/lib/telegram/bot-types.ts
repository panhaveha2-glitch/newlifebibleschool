import {z} from 'zod';

/**
 * Supported native Telegram Bot API button colors (`style` property).
 * - `primary`: Blue
 * - `success`: Green
 * - `danger`: Red
 */
export type TelegramButtonStyle = 'primary' | 'success' | 'danger';

export type TelegramWebAppInfo = {
  url: string;
};

export type TelegramInlineKeyboardButton = {
  text: string;
  callback_data?: string;
  url?: string;
  web_app?: TelegramWebAppInfo;
  style?: TelegramButtonStyle;
};

export type TelegramInlineKeyboardMarkup = {
  inline_keyboard: TelegramInlineKeyboardButton[][];
};

export type TelegramKeyboardButton = {
  text: string;
  web_app?: TelegramWebAppInfo;
  style?: TelegramButtonStyle;
};

export type TelegramReplyKeyboardMarkup = {
  keyboard: TelegramKeyboardButton[][];
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
  is_persistent?: boolean;
  input_field_placeholder?: string;
};

export type TelegramReplyMarkup = TelegramInlineKeyboardMarkup | TelegramReplyKeyboardMarkup;

export type TelegramSendMessageParams = {
  chat_id: number;
  text: string;
  parse_mode?: 'HTML';
  link_preview_options?: {is_disabled: boolean};
  reply_markup?: TelegramReplyMarkup;
};

export type TelegramEditMessageParams = {
  chat_id: number;
  message_id: number;
  text: string;
  parse_mode?: 'HTML';
  link_preview_options?: {is_disabled: boolean};
  reply_markup?: TelegramInlineKeyboardMarkup;
};

export type TelegramAnswerCallbackParams = {
  callback_query_id: string;
  text?: string;
  show_alert?: boolean;
};

export interface TelegramBotClient {
  sendMessage(params: TelegramSendMessageParams): Promise<{ok: boolean; message_id?: number}>;
  editMessageText(params: TelegramEditMessageParams): Promise<{ok: boolean; notModified?: boolean; failed?: boolean}>;
  answerCallbackQuery(params: TelegramAnswerCallbackParams): Promise<{ok: boolean}>;
}

const telegramUserSchema = z.object({
  id: z.number().int().positive(),
  is_bot: z.boolean().optional(),
  first_name: z.string().max(160).optional(),
  last_name: z.string().max(160).optional(),
  username: z.string().max(64).optional(),
  language_code: z.string().max(16).optional(),
});

const telegramChatSchema = z.object({
  id: z.number().int(),
  type: z.enum(['private', 'group', 'supergroup', 'channel']).or(z.string().max(32)),
  title: z.string().max(255).optional(),
  username: z.string().max(64).optional(),
});

const telegramMessageSchema = z.object({
  message_id: z.number().int(),
  from: telegramUserSchema.optional(),
  chat: telegramChatSchema,
  date: z.number().int().optional(),
  text: z.string().max(4096).optional(),
});

const telegramCallbackQuerySchema = z.object({
  id: z.string().min(1).max(128),
  from: telegramUserSchema,
  message: telegramMessageSchema.optional(),
  data: z.string().max(256).optional(),
});

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: telegramMessageSchema.optional(),
  edited_message: telegramMessageSchema.optional(),
  callback_query: telegramCallbackQuerySchema.optional(),
});

export type TelegramUser = z.infer<typeof telegramUserSchema>;
export type TelegramChat = z.infer<typeof telegramChatSchema>;
export type TelegramMessage = z.infer<typeof telegramMessageSchema>;
export type TelegramCallbackQuery = z.infer<typeof telegramCallbackQuerySchema>;
export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>;

export type BotLocale = 'en' | 'km';
export type BotPendingAction = 'search' | null;

export type BotSession = {
  telegram_user_id: number;
  chat_id: number;
  locale: BotLocale;
  pending_action: BotPendingAction;
};

export type BotLinkedProfile = {
  id: string;
  role: 'student' | 'teacher' | 'admin';
  display_name: string;
  student_id: string | null;
  telegram_user_id: number | null;
  telegram_username: string | null;
  locale: BotLocale;
  suspended: boolean;
};

export type BotCategoryItem = {
  id: string;
  slug: string;
  name_en: string;
  name_km: string;
};

export type BotBookSummary = {
  id: string;
  slug: string;
  title_en: string;
  title_km: string;
  author: string;
  language: 'en' | 'km' | 'both';
  total_pages: number;
  access_type: 'school' | 'restricted';
  canRead: boolean;
};

export type BotBookDetail = BotBookSummary & {
  description_en: string;
  description_km: string;
  publication_year: number | null;
  publisher: string | null;
  progress: {page: number; furthest_page: number} | null;
};

export type BotCourseItem = {
  id: string;
  code: string;
  title_en: string;
  title_km: string;
  class_name: string | null;
};

export type BotAssignmentItem = {
  id: string;
  course_code: string;
  course_title_en: string;
  course_title_km: string;
  book_id: string;
  book_slug: string;
  book_title_en: string;
  book_title_km: string;
  required: boolean;
};

export type BotBookmarkItem = {
  book_id: string;
  book_slug: string;
  book_title_en: string;
  book_title_km: string;
  total_pages: number;
  page: number;
  note: string;
};

export type BotProgressItem = {
  book_id: string;
  book_slug: string;
  book_title_en: string;
  book_title_km: string;
  total_pages: number;
  page: number;
  furthest_page: number;
  updated_at: string;
};

export type BotStudentSummary = {
  profile: BotLinkedProfile;
  courseCount: number;
  assignmentCount: number;
  bookmarkCount: number;
  favoriteCount: number;
  inProgressCount: number;
};

export type BotAnnouncementItem = {
  id: string;
  title_en: string;
  title_km: string;
  body_en: string;
  body_km: string;
  created_at: string;
};

export type BotBibleChapterView = {
  bookId: string;
  testament: 'old' | 'new';
  bookEn: string;
  bookKm: string;
  chapter: number;
  totalChapters: number;
  bibleComUrl: string;
  excerpt: string | null;
  versionAbbr: string | null;
  copyright: string | null;
};

export interface BotDataStore {
  getSession(telegramUserId: number, defaultLocale?: BotLocale): Promise<BotSession>;
  saveSession(session: BotSession): Promise<void>;
  findLinkedProfile(telegramUserId: number): Promise<BotLinkedProfile | null>;
  syncProfileLocale(profileId: string, locale: BotLocale): Promise<void>;
  listCategories(): Promise<BotCategoryItem[]>;
  listBooks(params: {
    query?: string;
    categoryId?: string;
    page?: number;
    pageSize?: number;
    profile?: BotLinkedProfile | null;
  }): Promise<{books: BotBookSummary[]; total: number; category?: BotCategoryItem | null}>;
  getBookById(bookId: string, profile: BotLinkedProfile | null): Promise<BotBookDetail | null>;
  getBookBySlug(slug: string, profile: BotLinkedProfile | null): Promise<BotBookDetail | null>;
  getBibleChapter(bookId: string, chapter: number, locale: BotLocale): Promise<BotBibleChapterView | null>;
  getStudentSummary(profile: BotLinkedProfile): Promise<BotStudentSummary>;
  getStudentCourses(profile: BotLinkedProfile): Promise<BotCourseItem[]>;
  getStudentAssignments(profile: BotLinkedProfile): Promise<BotAssignmentItem[]>;
  getStudentBookmarks(profile: BotLinkedProfile): Promise<BotBookmarkItem[]>;
  getStudentProgress(profile: BotLinkedProfile): Promise<BotProgressItem[]>;
  listAnnouncements(): Promise<BotAnnouncementItem[]>;
  getSupportContact(): Promise<string>;
}

