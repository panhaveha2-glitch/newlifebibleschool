import {describe, expect, it, vi} from 'vitest';

vi.mock('server-only', () => ({}));

import {createTelegramBotClient, stripButtonStyles} from '../../src/lib/telegram/bot-api';
import {handleTelegramUpdate} from '../../src/lib/telegram/bot-handler';
import {REPLY_BUTTONS} from '../../src/lib/telegram/bot-messages';
import {configureTelegramBot} from '../../src/lib/telegram/bot-setup';
import {
  telegramUpdateSchema,
  type BotAnnouncementItem,
  type BotAssignmentItem,
  type BotBookDetail,
  type BotBookSummary,
  type BotBookmarkItem,
  type BotCategoryItem,
  type BotCourseItem,
  type BotDataStore,
  type BotLinkedProfile,
  type BotProgressItem,
  type BotSession,
  type TelegramBotClient,
  type TelegramEditMessageParams,
  type TelegramInlineKeyboardMarkup,
  type TelegramReplyKeyboardMarkup,
  type TelegramSendMessageParams,
} from '../../src/lib/telegram/bot-types';
import {isValidWebhookSecretFormat, verifyTelegramWebhookSecret} from '../../src/lib/telegram/webhook-auth';

const LINKED_TG_ID = 900111222;
const UNLINKED_TG_ID = 800111222;
const SUSPENDED_TG_ID = 700111222;

const LINKED_PROFILE: BotLinkedProfile = {
  id: '31000000-0000-4000-8000-000000000010',
  role: 'student',
  display_name: 'Sophea <Chan>',
  student_id: '012345678',
  telegram_user_id: LINKED_TG_ID,
  telegram_username: 'sophea_nlbs',
  locale: 'en',
  suspended: false,
};

const SUSPENDED_PROFILE: BotLinkedProfile = {
  id: '31000000-0000-4000-8000-000000000011',
  role: 'student',
  display_name: 'Suspended User',
  student_id: '099888777',
  telegram_user_id: SUSPENDED_TG_ID,
  telegram_username: null,
  locale: 'km',
  suspended: true,
};

const CATEGORIES: BotCategoryItem[] = [
  {id: '10000000-0000-4000-8000-000000000001', slug: 'old-testament', name_en: 'Old Testament', name_km: 'សញ្ញាចាស់'},
  {id: '10000000-0000-4000-8000-000000000002', slug: 'new-testament', name_en: 'New Testament', name_km: 'សញ្ញាថ្មី'},
];

const BOOKS: Array<BotBookDetail & {categoryIds: string[]}> = Array.from({length: 7}, (_, idx) => ({
  id: `20000000-0000-4000-8000-00000000000${idx + 1}`,
  slug: idx === 0 ? 'servant-of-god' : `sample-book-${idx + 1}`,
  title_en: idx === 0 ? 'Servant of God <Study>' : `Theology Volume ${idx + 1}`,
  title_km: idx === 0 ? 'អ្នកបម្រើរបស់ព្រះ' : `សៀវភៅសិក្សា ${idx + 1}`,
  author: idx === 0 ? 'Pastor Sokha' : `Author ${idx + 1}`,
  description_en: 'Published NLBS study textbook.',
  description_km: 'សៀវភៅសិក្សារបស់សាលាព្រះគម្ពីរជីវិតថ្មី។',
  language: 'both',
  total_pages: 120 + idx * 10,
  publication_year: 2025,
  publisher: 'NLBS',
  access_type: idx < 5 ? 'school' : 'restricted',
  canRead: idx < 5,
  progress: idx === 0 ? {page: 25, furthest_page: 40} : null,
  categoryIds: [CATEGORIES[idx % 2].id],
}));

const COURSES: BotCourseItem[] = [
  {id: '40000000-0000-4000-8000-000000000001', code: 'BIB-101', title_en: 'Biblical Foundations', title_km: 'មូលដ្ឋានគ្រឹះព្រះគម្ពីរ', class_name: 'Morning Class'},
];

const ASSIGNMENTS: BotAssignmentItem[] = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    course_code: 'BIB-101',
    course_title_en: 'Biblical Foundations',
    course_title_km: 'មូលដ្ឋានគ្រឹះព្រះគម្ពីរ',
    book_id: BOOKS[0].id,
    book_slug: BOOKS[0].slug,
    book_title_en: BOOKS[0].title_en,
    book_title_km: BOOKS[0].title_km,
    required: true,
  },
];

const BOOKMARKS: BotBookmarkItem[] = [
  {
    book_id: BOOKS[0].id,
    book_slug: BOOKS[0].slug,
    book_title_en: BOOKS[0].title_en,
    book_title_km: BOOKS[0].title_km,
    total_pages: BOOKS[0].total_pages,
    page: 18,
    note: 'Key memory verse',
  },
];

const PROGRESS: BotProgressItem[] = [
  {
    book_id: BOOKS[0].id,
    book_slug: BOOKS[0].slug,
    book_title_en: BOOKS[0].title_en,
    book_title_km: BOOKS[0].title_km,
    total_pages: BOOKS[0].total_pages,
    page: 25,
    furthest_page: 60,
    updated_at: '2026-12-08T10:00:00Z',
  },
];

const ANNOUNCEMENTS: BotAnnouncementItem[] = [
  {
    id: '60000000-0000-4000-8000-000000000001',
    title_en: 'New Semester <Orientation>',
    title_km: 'ការណែនាំឆមាសថ្មី',
    body_en: 'Welcome back to class this Monday.',
    body_km: 'សូមស្វាគមន៍ការត្រឡប់មកសិក្សានៅថ្ងៃចន្ទនេះ។',
    created_at: '2026-12-08T08:00:00Z',
  },
];

function createMockBotEnv() {
  const sessions = new Map<number, BotSession>();
  const sent: TelegramSendMessageParams[] = [];
  const edited: TelegramEditMessageParams[] = [];
  const callbacksAnswered: string[] = [];
  let messageCounter = 100;

  const api: TelegramBotClient = {
    async sendMessage(params) {
      sent.push(params);
      return {ok: true, message_id: ++messageCounter};
    },
    async editMessageText(params) {
      edited.push(params);
      return {ok: true};
    },
    async answerCallbackQuery(params) {
      callbacksAnswered.push(params.callback_query_id);
      return {ok: true};
    },
  };

  const store: BotDataStore = {
    async getSession(telegramUserId, defaultLocale = 'km') {
      return (
        sessions.get(telegramUserId) ?? {
          telegram_user_id: telegramUserId,
          chat_id: telegramUserId,
          locale: defaultLocale,
          pending_action: null,
        }
      );
    },
    async saveSession(session) {
      sessions.set(session.telegram_user_id, {...session});
    },
    async findLinkedProfile(telegramUserId) {
      if (telegramUserId === LINKED_TG_ID) return {...LINKED_PROFILE};
      if (telegramUserId === SUSPENDED_TG_ID) return {...SUSPENDED_PROFILE};
      return null;
    },
    async syncProfileLocale(profileId, locale) {
      if (profileId === LINKED_PROFILE.id) LINKED_PROFILE.locale = locale;
    },
    async listCategories() {
      return CATEGORIES;
    },
    async listBooks({query = '', categoryId, page = 0, pageSize = 5, profile = null}) {
      const q = query.trim().toLowerCase();
      const filtered = BOOKS.filter(b => {
        if (categoryId && !b.categoryIds.includes(categoryId)) return false;
        if (q && ![b.title_en, b.title_km, b.author].some(v => v.toLowerCase().includes(q))) return false;
        return true;
      }).map<BotBookSummary>(b => ({
        id: b.id,
        slug: b.slug,
        title_en: b.title_en,
        title_km: b.title_km,
        author: b.author,
        language: b.language,
        total_pages: b.total_pages,
        access_type: b.access_type,
        canRead: Boolean(profile && !profile.suspended && b.access_type === 'school'),
      }));
      return {
        books: filtered.slice(page * pageSize, (page + 1) * pageSize),
        total: filtered.length,
        category: categoryId ? CATEGORIES.find(c => c.id === categoryId) ?? null : null,
      };
    },
    async getBookById(bookId) {
      return BOOKS.find(b => b.id === bookId) ?? null;
    },
    async getBookBySlug(slug) {
      return BOOKS.find(b => b.slug === slug) ?? null;
    },
    async getBibleChapter(bookId, chapter) {
      if (bookId !== '1PE') return null;
      return {
        bookId: '1PE',
        testament: 'new',
        bookEn: '1 Peter',
        bookKm: '១ ពេត្រុស',
        chapter,
        totalChapters: 5,
        bibleComUrl: `https://www.bible.com/bible/85/1PE.${chapter}.%E1%9E%82%E1%9E%81%E1%9E%94`,
        excerpt: '[1] Therefore, rid yourselves of all malice...',
        versionAbbr: 'NIV',
        copyright: 'Test excerpt copyright',
      };
    },
    async getStudentSummary(profile) {
      return {
        profile,
        courseCount: COURSES.length,
        assignmentCount: ASSIGNMENTS.length,
        bookmarkCount: BOOKMARKS.length,
        favoriteCount: 2,
        inProgressCount: PROGRESS.length,
      };
    },
    async getStudentCourses() {
      return COURSES;
    },
    async getStudentAssignments() {
      return ASSIGNMENTS;
    },
    async getStudentBookmarks() {
      return BOOKMARKS;
    },
    async getStudentProgress() {
      return PROGRESS;
    },
    async listAnnouncements() {
      return ANNOUNCEMENTS;
    },
    async getSupportContact() {
      return 'library@newlifebibleschool.org';
    },
  };

  return {
    api,
    store,
    sessions,
    sent,
    edited,
    callbacksAnswered,
    config: {appOrigin: 'https://newlifebibleschool.vercel.app', botUsername: 'NewLifeBibleSchoolBot'},
  };
}

function collectAllInlineButtons(markups: Array<TelegramInlineKeyboardMarkup | TelegramReplyKeyboardMarkup | undefined>) {
  const callbacks: string[] = [];
  const styles: string[] = [];
  const webApps: string[] = [];
  const urls: string[] = [];

  for (const m of markups) {
    if (!m) continue;
    if ('inline_keyboard' in m) {
      for (const row of m.inline_keyboard) {
        for (const btn of row) {
          if (btn.callback_data) callbacks.push(btn.callback_data);
          if (btn.style) styles.push(btn.style);
          if (btn.web_app) webApps.push(btn.web_app.url);
          if (btn.url) urls.push(btn.url);
        }
      }
    } else {
      for (const row of m.keyboard) {
        for (const btn of row) {
          if (btn.style) styles.push(btn.style);
        }
      }
    }
  }
  return {callbacks, styles, webApps, urls};
}

describe('Telegram bot security, commands, inline menus, and workflows', () => {
  it('verifies webhook secret tokens in constant time and validates secret format', () => {
    expect(isValidWebhookSecretFormat('short')).toBe(false);
    expect(isValidWebhookSecretFormat('invalid secret with spaces!')).toBe(false);
    expect(isValidWebhookSecretFormat('valid_webhook_secret_token_123456')).toBe(true);

    expect(verifyTelegramWebhookSecret('abc_123_secret_value', 'abc_123_secret_value')).toBe(true);
    expect(verifyTelegramWebhookSecret('abc_123_secret_valuX', 'abc_123_secret_value')).toBe(false);
    expect(verifyTelegramWebhookSecret('different_len', 'abc_123_secret_value')).toBe(false);
    expect(verifyTelegramWebhookSecret(null, 'abc_123_secret_value')).toBe(false);
    expect(verifyTelegramWebhookSecret('abc_123_secret_value', '')).toBe(false);
  });

  it('validates webhook JSON updates with Zod and rejects malformed payloads', () => {
    expect(telegramUpdateSchema.safeParse({update_id: 1, message: {message_id: 2, chat: {id: 10, type: 'private'}, text: '/start'}}).success).toBe(true);
    expect(telegramUpdateSchema.safeParse({not_an_update: true}).success).toBe(false);
  });

  it('handles /start, /help, bilingual welcome, native button colors, and persistent reply keyboard', async () => {
    const env = createMockBotEnv();
    const res = await handleTelegramUpdate(
      {
        update_id: 1,
        message: {
          message_id: 10,
          chat: {id: LINKED_TG_ID, type: 'private'},
          from: {id: LINKED_TG_ID, first_name: 'Sophea', language_code: 'en'},
          text: '/start@NewLifeBibleSchoolBot',
        },
      },
      env,
    );

    expect(res).toEqual({handled: true, action: 'welcome_with_reply'});
    expect(env.sent).toHaveLength(2);

    const replyBar = env.sent[0];
    expect(replyBar.reply_markup && 'keyboard' in replyBar.reply_markup).toBe(true);
    const replyKb = replyBar.reply_markup as TelegramReplyKeyboardMarkup;
    expect(replyKb.is_persistent).toBe(true);
    expect(replyKb.resize_keyboard).toBe(true);
    expect(replyKb.keyboard).toHaveLength(3);

    const welcomeCard = env.sent[1];
    expect(welcomeCard.text).toContain('Welcome to New Life Bible School!');
    expect(welcomeCard.text).toContain('សូមស្វាគមន៍មកកាន់សាលាព្រះគម្ពីរជីវិតថ្មី!');
    // HTML special characters in display_name are escaped
    expect(welcomeCard.text).toContain('Sophea &lt;Chan&gt;');

    const inspected = collectAllInlineButtons([replyKb, welcomeCard.reply_markup]);
    expect(inspected.styles).toContain('primary');
    expect(inspected.styles).toContain('success');
    expect(inspected.webApps).toContain('https://newlifebibleschool.vercel.app/');
    for (const data of inspected.callbacks) {
      expect(Buffer.byteLength(data, 'utf8')).toBeLessThanOrEqual(64);
    }

    // Check /help
    const helpRes = await handleTelegramUpdate(
      {
        update_id: 2,
        message: {
          message_id: 11,
          chat: {id: LINKED_TG_ID, type: 'private'},
          from: {id: LINKED_TG_ID, first_name: 'Sophea'},
          text: '/help',
        },
      },
      env,
    );
    expect(helpRes).toEqual({handled: true, action: 'help'});
    expect(env.sent[2].text).toContain('/bible');
  });

  it('exercises all persistent reply keyboard buttons and language toggle', async () => {
    const env = createMockBotEnv();
    const replyInputs = [
      {text: REPLY_BUTTONS.library.en, expectedAction: 'library'},
      {text: REPLY_BUTTONS.profile.en, expectedAction: 'profile'},
      {text: REPLY_BUTTONS.courses.en, expectedAction: 'courses'},
      {text: REPLY_BUTTONS.support.en, expectedAction: 'support'},
      {text: REPLY_BUTTONS.language.en, expectedAction: 'toggle_language'},
      {text: REPLY_BUTTONS.menu.km, expectedAction: 'welcome_with_reply'},
    ];

    for (let i = 0; i < replyInputs.length; i++) {
      const res = await handleTelegramUpdate(
        {
          update_id: 10 + i,
          message: {
            message_id: 20 + i,
            chat: {id: LINKED_TG_ID, type: 'private'},
            from: {id: LINKED_TG_ID, first_name: 'Sophea'},
            text: replyInputs[i].text,
          },
        },
        env,
      );
      expect(res.action).toBe(replyInputs[i].expectedAction);
    }

    expect((await env.store.getSession(LINKED_TG_ID)).locale).toBe('km');
  });

  it('handles every inline callback query, pagination, interactive search, and cancellation', async () => {
    const env = createMockBotEnv();
    const callbacks = [
      'm:home',
      'm:lib:0',
      'm:lib:1',
      'm:cats',
      `m:c:${CATEGORIES[0].id}:0`,
      `m:bk:${BOOKS[0].id}`,
      'm:bib:home',
      'm:bib:old:0',
      'm:bib:new:0',
      'm:bbk:1PE:2',
      'm:crs',
      'm:asg',
      'm:prf',
      'm:bmk',
      'm:prg',
      'm:ann',
      'm:sup',
      'm:hlp',
      'm:src',
      'm:cancel',
      'm:lng',
    ];

    for (let i = 0; i < callbacks.length; i++) {
      const cbData = callbacks[i];
      expect(Buffer.byteLength(cbData, 'utf8')).toBeLessThanOrEqual(64);
      const res = await handleTelegramUpdate(
        {
          update_id: 100 + i,
          callback_query: {
            id: `cb-${i}`,
            from: {id: LINKED_TG_ID, first_name: 'Sophea'},
            data: cbData,
            message: {message_id: 500, chat: {id: LINKED_TG_ID, type: 'private'}},
          },
        },
        env,
      );
      expect(res.handled).toBe(true);
    }

    expect(env.callbacksAnswered).toHaveLength(callbacks.length);

    // Every emitted callback_data across all responses stays <= 64 bytes
    const allMarkups = [...env.sent.map(m => m.reply_markup), ...env.edited.map(m => m.reply_markup)];
    const {callbacks: emittedCallbacks, styles} = collectAllInlineButtons(allMarkups);
    for (const c of emittedCallbacks) {
      expect(Buffer.byteLength(c, 'utf8')).toBeLessThanOrEqual(64);
    }
    expect(styles).toContain('danger');

    // Interactive search workflow: trigger m:src -> send query -> matches book & clears pending_action
    await handleTelegramUpdate(
      {
        update_id: 200,
        callback_query: {
          id: 'cb-search',
          from: {id: LINKED_TG_ID, first_name: 'Sophea'},
          data: 'm:src',
          message: {message_id: 501, chat: {id: LINKED_TG_ID, type: 'private'}},
        },
      },
      env,
    );
    expect((await env.store.getSession(LINKED_TG_ID)).pending_action).toBe('search');

    const searchResult = await handleTelegramUpdate(
      {
        update_id: 201,
        message: {
          message_id: 502,
          chat: {id: LINKED_TG_ID, type: 'private'},
          from: {id: LINKED_TG_ID, first_name: 'Sophea'},
          text: 'Servant',
        },
      },
      env,
    );
    expect(searchResult.action).toBe('search_run');
    expect((await env.store.getSession(LINKED_TG_ID)).pending_action).toBeNull();
    expect(env.sent.at(-1)?.text).toContain('Servant of God &lt;Study&gt;');
  });

  it('never fabricates student data for unlinked accounts, respects suspended users, and falls back from web_app in group chats', async () => {
    const env = createMockBotEnv();

    for (const cmd of ['/courses', '/assignments', '/profile', '/bookmarks', '/progress']) {
      await handleTelegramUpdate(
        {
          update_id: 300,
          message: {
            message_id: 600,
            chat: {id: UNLINKED_TG_ID, type: 'private'},
            from: {id: UNLINKED_TG_ID, first_name: 'Guest', language_code: 'km'},
            text: cmd,
          },
        },
        env,
      );
      const last = env.sent.at(-1)!;
      expect(last.text).not.toContain('BIB-101');
      expect(last.text).not.toContain('Key memory verse');
      expect(JSON.stringify(last.reply_markup)).toContain('/dashboard');
    }

    // Suspended user blocked from student endpoints
    await handleTelegramUpdate(
      {
        update_id: 301,
        message: {
          message_id: 601,
          chat: {id: SUSPENDED_TG_ID, type: 'private'},
          from: {id: SUSPENDED_TG_ID, first_name: 'Suspended'},
          text: '/profile',
        },
      },
      env,
    );
    expect(env.sent.at(-1)?.text).toContain('library@newlifebibleschool.org');

    // Group chat falls back to url instead of web_app
    await handleTelegramUpdate(
      {
        update_id: 302,
        message: {
          message_id: 602,
          chat: {id: -100123456, type: 'supergroup', title: 'NLBS Group'},
          from: {id: LINKED_TG_ID, first_name: 'Sophea'},
          text: '/bible 1PE 2',
        },
      },
      env,
    );
    const groupMarkup = env.sent.at(-1)?.reply_markup as TelegramInlineKeyboardMarkup;
    const inspected = collectAllInlineButtons([groupMarkup]);
    expect(inspected.webApps).toHaveLength(0);
    expect(inspected.urls).toContain('https://newlifebibleschool.vercel.app/bible?book=1PE&chapter=2');
  });

  it('strips button styles automatically if Telegram API rejects style parameters', async () => {
    const payloads: Array<{reply_markup?: unknown}> = [];
    const mockFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as {reply_markup?: unknown};
      payloads.push(parsed);
      if (payloads.length === 1) {
        return new Response(
          JSON.stringify({ok: false, error_code: 400, description: 'Bad Request: BUTTON_STYLE unsupported'}),
          {status: 400},
        );
      }
      return new Response(JSON.stringify({ok: true, result: {message_id: 77}}), {status: 200});
    });

    const client = createTelegramBotClient('123:TEST_TOKEN', mockFetch as unknown as typeof fetch);
    const result = await client.sendMessage({
      chat_id: 1,
      text: 'Hello',
      reply_markup: {inline_keyboard: [[{text: 'Open', callback_data: 'm:home', style: 'primary'}]]},
    });

    expect(result).toEqual({ok: true, message_id: 77});
    expect(payloads).toHaveLength(2);
    expect(JSON.stringify(payloads[0].reply_markup)).toContain('"style":"primary"');
    expect(JSON.stringify(payloads[1].reply_markup)).not.toContain('style');

    const stripped = stripButtonStyles({
      keyboard: [[{text: 'Library', style: 'primary'}]],
      resize_keyboard: true,
    });
    expect(stripped.keyboard[0][0]).toEqual({text: 'Library'});
  });

  it('configures Telegram bot commands, menu button, and webhook via configureTelegramBot without exposing secrets', async () => {
    const calls: Array<{method: string; body: unknown}> = [];
    const botToken = '123456:SECRET_TEST_BOT_TOKEN_VALUE';
    const webhookSecret = 'super_secret_webhook_token_123456';

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = url.split('/').pop() ?? '';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({method, body});
      if (method === 'getMe') {
        return new Response(JSON.stringify({ok: true, result: {username: 'NewLifeBibleSchoolBot'}}), {status: 200});
      }
      if (method === 'getWebhookInfo') {
        return new Response(
          JSON.stringify({
            ok: true,
            result: {url: 'https://newlifebibleschool.vercel.app/api/telegram/webhook', pending_update_count: 0},
          }),
          {status: 200},
        );
      }
      return new Response(JSON.stringify({ok: true, result: true}), {status: 200});
    });

    const result = await configureTelegramBot({
      botToken,
      webhookSecret,
      appOrigin: 'https://newlifebibleschool.vercel.app/',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(calls.map(c => c.method)).toEqual([
      'getMe',
      'setMyCommands',
      'setMyCommands',
      'setChatMenuButton',
      'setWebhook',
      'getWebhookInfo',
    ]);
    expect(calls[4].body).toEqual({
      url: 'https://newlifebibleschool.vercel.app/api/telegram/webhook',
      secret_token: webhookSecret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });
    expect(result).toEqual({
      ok: true,
      botUsername: 'NewLifeBibleSchoolBot',
      webhookUrl: 'https://newlifebibleschool.vercel.app/api/telegram/webhook',
      pendingUpdateCount: 0,
      lastErrorMessage: null,
      commandsCount: {en: 13, km: 13},
    });
    expect(JSON.stringify(result)).not.toContain(botToken);
    expect(JSON.stringify(result)).not.toContain(webhookSecret);

    await expect(
      configureTelegramBot({
        botToken,
        webhookSecret,
        appOrigin: 'http://localhost:3000',
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/https:\/\//);
  });
});
