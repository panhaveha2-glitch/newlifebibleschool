import {BIBLE_BOOKS, findBibleBook} from '../bible-books';
import {
  buildPersistentReplyKeyboard,
  REPLY_BUTTONS,
  renderAnnouncementsView,
  renderAssignmentsView,
  renderBibleChapterView,
  renderBibleHomeView,
  renderBibleTestamentView,
  renderBookDetailView,
  renderBookmarksView,
  renderCategoriesView,
  renderCoursesView,
  renderHelpView,
  renderLibraryView,
  renderProfileView,
  renderProgressView,
  renderReplyKeyboardBarText,
  renderSearchPromptView,
  renderSupportView,
  renderSuspendedView,
  renderUnlinkedView,
  renderWelcomeView,
  type RenderContext,
  type RenderedBotView,
} from './bot-messages';
import type {
  BotDataStore,
  BotLinkedProfile,
  BotLocale,
  BotSession,
  TelegramBotClient,
  TelegramMessage,
  TelegramUpdate,
} from './bot-types';

export type BotHandlerConfig = {
  appOrigin: string;
  botUsername: string;
};

export type HandleUpdateDeps = {
  api: TelegramBotClient;
  store: BotDataStore;
  config: BotHandlerConfig;
};

type DeliveryMode = 'send' | 'edit';

const BOOK_PAGE_SIZE = 5;

function parseCommand(rawText: string, botUsername: string): {command: string; arg: string} | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('/')) return null;
  const firstSpace = trimmed.search(/\s/);
  const head = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const arg = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();

  const atIdx = head.indexOf('@');
  if (atIdx !== -1) {
    const targetBot = head.slice(atIdx + 1).toLowerCase();
    if (botUsername && targetBot && targetBot !== botUsername.toLowerCase()) {
      return null; // Command addressed to a different bot in a group chat.
    }
    return {command: head.slice(0, atIdx).toLowerCase(), arg};
  }
  return {command: head.toLowerCase(), arg};
}

function resolveBibleArgs(rawArg: string): {bookId: string; chapter: number} | null {
  const cleaned = rawArg.trim();
  if (!cleaned) return null;

  const chapterMatch = /^(.*?)(?:\s+|[:.])(\d{1,3})$/.exec(cleaned);
  const bookPart = (chapterMatch ? chapterMatch[1] : cleaned).trim();
  const chapter = chapterMatch ? Number.parseInt(chapterMatch[2], 10) : 1;
  if (!bookPart) return null;

  const byId = findBibleBook(bookPart);
  if (byId) return {bookId: byId.id, chapter};

  return matchBibleBookByName(bookPart.toLowerCase(), chapter);
}

function matchBibleBookByName(lowerName: string, chapter: number): {bookId: string; chapter: number} | null {
  const exact = BIBLE_BOOKS.find(
    b => b.id.toLowerCase() === lowerName || b.en.toLowerCase() === lowerName || b.km.toLowerCase() === lowerName,
  );
  if (exact) return {bookId: exact.id, chapter};

  const prefix = BIBLE_BOOKS.find(
    b => b.en.toLowerCase().startsWith(lowerName) || b.km.toLowerCase().startsWith(lowerName),
  );
  if (prefix) return {bookId: prefix.id, chapter};

  return null;
}

async function deliverView(
  api: TelegramBotClient,
  chatId: number,
  view: RenderedBotView,
  mode: DeliveryMode,
  editMessageId?: number,
): Promise<void> {
  if (mode === 'edit' && editMessageId) {
    const res = await api.editMessageText({
      chat_id: chatId,
      message_id: editMessageId,
      text: view.text,
      parse_mode: 'HTML',
      link_preview_options: {is_disabled: true},
      reply_markup: view.inlineKeyboard,
    });
    if (res.ok) return;
  }

  await api.sendMessage({
    chat_id: chatId,
    text: view.text,
    parse_mode: 'HTML',
    link_preview_options: {is_disabled: true},
    reply_markup: view.inlineKeyboard,
  });
}

async function sendMainMenuWithReplyKeyboard(
  api: TelegramBotClient,
  chatId: number,
  locale: BotLocale,
  profile: BotLinkedProfile | null,
  ctx: RenderContext,
  switchedLocale = false,
): Promise<void> {
  await api.sendMessage({
    chat_id: chatId,
    text: renderReplyKeyboardBarText(locale, switchedLocale),
    parse_mode: 'HTML',
    reply_markup: buildPersistentReplyKeyboard(locale),
  });
  const welcome = renderWelcomeView(locale, profile, ctx);
  await api.sendMessage({
    chat_id: chatId,
    text: welcome.text,
    parse_mode: 'HTML',
    link_preview_options: {is_disabled: true},
    reply_markup: welcome.inlineKeyboard,
  });
}

async function ensureLinkedActiveProfile(
  store: BotDataStore,
  locale: BotLocale,
  profile: BotLinkedProfile | null,
  sectionLabel: {en: string; km: string},
  ctx: RenderContext,
): Promise<{ok: true; profile: BotLinkedProfile} | {ok: false; view: RenderedBotView}> {
  if (!profile) {
    return {ok: false, view: renderUnlinkedView(locale, sectionLabel, ctx)};
  }
  if (profile.suspended) {
    const contact = await store.getSupportContact();
    return {ok: false, view: renderSuspendedView(locale, contact, ctx)};
  }
  return {ok: true, profile};
}

async function executeAction(
  action: string,
  params: {
    api: TelegramBotClient;
    store: BotDataStore;
    session: BotSession;
    profile: BotLinkedProfile | null;
    ctx: RenderContext;
    chatId: number;
    mode: DeliveryMode;
    editMessageId?: number;
    query?: string;
    categoryId?: string;
    page?: number;
    bookId?: string;
    bookSlug?: string;
    testament?: 'old' | 'new';
    bibleBookId?: string;
    bibleChapter?: number;
  },
): Promise<string> {
  const {api, store, session, profile, ctx, chatId, mode, editMessageId} = params;
  const locale = session.locale;

  if (session.pending_action && action !== 'search_prompt' && action !== 'search_run') {
    session.pending_action = null;
    await store.saveSession(session);
  }

  switch (action) {
    case 'welcome_with_reply': {
      await sendMainMenuWithReplyKeyboard(api, chatId, locale, profile, ctx, false);
      return 'welcome_with_reply';
    }
    case 'home': {
      await deliverView(api, chatId, renderWelcomeView(locale, profile, ctx), mode, editMessageId);
      return 'home';
    }
    case 'help': {
      await deliverView(api, chatId, renderHelpView(locale, ctx), mode, editMessageId);
      return 'help';
    }
    case 'toggle_language': {
      const nextLocale: BotLocale = locale === 'km' ? 'en' : 'km';
      session.locale = nextLocale;
      session.pending_action = null;
      await store.saveSession(session);
      if (profile) {
        await store.syncProfileLocale(profile.id, nextLocale);
      }
      await sendMainMenuWithReplyKeyboard(api, chatId, nextLocale, profile, ctx, true);
      return 'toggle_language';
    }
    case 'library': {
      const page = params.page ?? 0;
      const result = await store.listBooks({
        categoryId: params.categoryId,
        page,
        pageSize: BOOK_PAGE_SIZE,
        profile,
      });
      await deliverView(
        api,
        chatId,
        renderLibraryView(locale, {...result, page, pageSize: BOOK_PAGE_SIZE}, ctx),
        mode,
        editMessageId,
      );
      return 'library';
    }
    case 'categories': {
      const categories = await store.listCategories();
      await deliverView(api, chatId, renderCategoriesView(locale, categories, ctx), mode, editMessageId);
      return 'categories';
    }
    case 'book_detail': {
      const book = params.bookId
        ? await store.getBookById(params.bookId, profile)
        : params.bookSlug
          ? await store.getBookBySlug(params.bookSlug, profile)
          : null;
      if (!book) {
        await deliverView(
          api,
          chatId,
          renderLibraryView(
            locale,
            {...(await store.listBooks({page: 0, pageSize: BOOK_PAGE_SIZE, profile})), page: 0, pageSize: BOOK_PAGE_SIZE},
            ctx,
          ),
          mode,
          editMessageId,
        );
        return 'book_not_found';
      }
      await deliverView(api, chatId, renderBookDetailView(locale, book, ctx), mode, editMessageId);
      return 'book_detail';
    }
    case 'search_prompt': {
      session.pending_action = 'search';
      await store.saveSession(session);
      await deliverView(api, chatId, renderSearchPromptView(locale), mode, editMessageId);
      return 'search_prompt';
    }
    case 'search_cancel': {
      session.pending_action = null;
      await store.saveSession(session);
      await deliverView(api, chatId, renderWelcomeView(locale, profile, ctx), mode, editMessageId);
      return 'search_cancel';
    }
    case 'search_run': {
      const query = params.query?.trim() ?? '';
      session.pending_action = null;
      await store.saveSession(session);
      const result = await store.listBooks({
        query,
        page: 0,
        pageSize: 8,
        profile,
      });
      await deliverView(
        api,
        chatId,
        renderLibraryView(locale, {...result, page: 0, pageSize: 8, query}, ctx),
        'send',
      );
      return 'search_run';
    }
    case 'bible_home': {
      await deliverView(api, chatId, renderBibleHomeView(locale, ctx), mode, editMessageId);
      return 'bible_home';
    }
    case 'bible_testament': {
      await deliverView(
        api,
        chatId,
        renderBibleTestamentView(locale, params.testament ?? 'old', params.page ?? 0, ctx),
        mode,
        editMessageId,
      );
      return 'bible_testament';
    }
    case 'bible_chapter': {
      const chapterView = await store.getBibleChapter(params.bibleBookId ?? 'GEN', params.bibleChapter ?? 1, locale);
      if (!chapterView) {
        await deliverView(api, chatId, renderBibleHomeView(locale, ctx), mode, editMessageId);
        return 'bible_home';
      }
      await deliverView(api, chatId, renderBibleChapterView(locale, chapterView, ctx), mode, editMessageId);
      return 'bible_chapter';
    }
    case 'courses': {
      const gate = await ensureLinkedActiveProfile(store, locale, profile, {en: 'My Bible Courses', km: 'វគ្គសិក្សារបស់ខ្ញុំ'}, ctx);
      if (!gate.ok) {
        await deliverView(api, chatId, gate.view, mode, editMessageId);
        return 'courses_unlinked';
      }
      const courses = await store.getStudentCourses(gate.profile);
      await deliverView(api, chatId, renderCoursesView(locale, courses, ctx), mode, editMessageId);
      return 'courses';
    }
    case 'assignments': {
      const gate = await ensureLinkedActiveProfile(store, locale, profile, {en: 'My Assignments', km: 'កិច្ចការសិក្សា'}, ctx);
      if (!gate.ok) {
        await deliverView(api, chatId, gate.view, mode, editMessageId);
        return 'assignments_unlinked';
      }
      const assignments = await store.getStudentAssignments(gate.profile);
      await deliverView(api, chatId, renderAssignmentsView(locale, assignments, ctx), mode, editMessageId);
      return 'assignments';
    }
    case 'profile': {
      const gate = await ensureLinkedActiveProfile(store, locale, profile, {en: 'My Student Profile', km: 'ប្រវត្តិរូបសិស្ស'}, ctx);
      if (!gate.ok) {
        await deliverView(api, chatId, gate.view, mode, editMessageId);
        return 'profile_unlinked';
      }
      const summary = await store.getStudentSummary(gate.profile);
      await deliverView(api, chatId, renderProfileView(locale, summary, ctx), mode, editMessageId);
      return 'profile';
    }
    case 'bookmarks': {
      const gate = await ensureLinkedActiveProfile(store, locale, profile, {en: 'My Bookmarks', km: 'ចំណាំទំព័រ'}, ctx);
      if (!gate.ok) {
        await deliverView(api, chatId, gate.view, mode, editMessageId);
        return 'bookmarks_unlinked';
      }
      const bookmarks = await store.getStudentBookmarks(gate.profile);
      await deliverView(api, chatId, renderBookmarksView(locale, bookmarks, ctx), mode, editMessageId);
      return 'bookmarks';
    }
    case 'progress': {
      const gate = await ensureLinkedActiveProfile(store, locale, profile, {en: 'Reading Progress', km: 'វឌ្ឍនភាពនៃការអាន'}, ctx);
      if (!gate.ok) {
        await deliverView(api, chatId, gate.view, mode, editMessageId);
        return 'progress_unlinked';
      }
      const progress = await store.getStudentProgress(gate.profile);
      await deliverView(api, chatId, renderProgressView(locale, progress, ctx), mode, editMessageId);
      return 'progress';
    }
    case 'announcements': {
      const announcements = await store.listAnnouncements();
      await deliverView(api, chatId, renderAnnouncementsView(locale, announcements, ctx), mode, editMessageId);
      return 'announcements';
    }
    case 'support': {
      const contact = await store.getSupportContact();
      await deliverView(api, chatId, renderSupportView(locale, contact, ctx), mode, editMessageId);
      return 'support';
    }
    default: {
      await deliverView(api, chatId, renderWelcomeView(locale, profile, ctx), mode, editMessageId);
      return 'home';
    }
  }
}

async function resolveUserContext(
  store: BotDataStore,
  userId: number,
  chatId: number,
  telegramLangCode?: string,
): Promise<{session: BotSession; profile: BotLinkedProfile | null}> {
  const profile = await store.findLinkedProfile(userId);
  const fallbackLocale: BotLocale = profile
    ? profile.locale
    : telegramLangCode?.toLowerCase().startsWith('en')
      ? 'en'
      : 'km';
  const session = await store.getSession(userId, fallbackLocale);
  session.chat_id = chatId;
  return {session, profile};
}

function matchReplyButton(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === REPLY_BUTTONS.library.en || trimmed === REPLY_BUTTONS.library.km) return 'library';
  if (trimmed === REPLY_BUTTONS.profile.en || trimmed === REPLY_BUTTONS.profile.km) return 'profile';
  if (trimmed === REPLY_BUTTONS.courses.en || trimmed === REPLY_BUTTONS.courses.km) return 'courses';
  if (trimmed === REPLY_BUTTONS.support.en || trimmed === REPLY_BUTTONS.support.km) return 'support';
  if (trimmed === REPLY_BUTTONS.language.en || trimmed === REPLY_BUTTONS.language.km) return 'toggle_language';
  if (trimmed === REPLY_BUTTONS.menu.en || trimmed === REPLY_BUTTONS.menu.km) return 'welcome_with_reply';
  return null;
}

async function handleMessage(message: TelegramMessage, deps: HandleUpdateDeps): Promise<{handled: boolean; action: string}> {
  const {api, store, config} = deps;
  if (!message.from || message.from.is_bot || !message.text) {
    return {handled: false, action: 'ignored_message'};
  }

  const chatId = message.chat.id;
  const ctx: RenderContext = {
    appOrigin: config.appOrigin,
    botUsername: config.botUsername,
    isPrivate: message.chat.type === 'private',
  };

  const {session, profile} = await resolveUserContext(store, message.from.id, chatId, message.from.language_code);
  const text = message.text.trim();

  const replyAction = matchReplyButton(text);
  if (replyAction) {
    const action = await executeAction(replyAction, {api, store, session, profile, ctx, chatId, mode: 'send'});
    return {handled: true, action};
  }

  const parsedCmd = parseCommand(text, config.botUsername);
  if (parsedCmd) {
    const {command, arg} = parsedCmd;
    switch (command) {
      case '/start': {
        if (!arg) {
          const action = await executeAction('welcome_with_reply', {api, store, session, profile, ctx, chatId, mode: 'send'});
          return {handled: true, action};
        }
        // Deep-link payloads: /start library, /start bible, /start book_<slug>, etc.
        if (arg === 'library') {
          const action = await executeAction('library', {api, store, session, profile, ctx, chatId, mode: 'send'});
          return {handled: true, action};
        }
        if (arg === 'bible') {
          const action = await executeAction('bible_home', {api, store, session, profile, ctx, chatId, mode: 'send'});
          return {handled: true, action};
        }
        if (arg === 'bible_old' || arg === 'bible_new') {
          const action = await executeAction('bible_testament', {
            api,
            store,
            session,
            profile,
            ctx,
            chatId,
            mode: 'send',
            testament: arg === 'bible_new' ? 'new' : 'old',
            page: 0,
          });
          return {handled: true, action};
        }
        if (arg.startsWith('book_')) {
          const slug = arg.slice(5);
          const action = await executeAction('book_detail', {
            api,
            store,
            session,
            profile,
            ctx,
            chatId,
            mode: 'send',
            bookSlug: slug,
          });
          return {handled: true, action};
        }
        const deepLinkMap: Record<string, string> = {
          search: 'search_prompt',
          courses: 'courses',
          assignments: 'assignments',
          profile: 'profile',
          bookmarks: 'bookmarks',
          progress: 'progress',
          announcements: 'announcements',
          support: 'support',
          help: 'help',
        };
        const mapped = deepLinkMap[arg] ?? 'welcome_with_reply';
        const action = await executeAction(mapped, {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/menu': {
        const action = await executeAction('welcome_with_reply', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/help': {
        const action = await executeAction('help', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/library': {
        if (arg) {
          const action = await executeAction('search_run', {api, store, session, profile, ctx, chatId, mode: 'send', query: arg});
          return {handled: true, action};
        }
        const action = await executeAction('library', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/search': {
        if (!arg) {
          const action = await executeAction('search_prompt', {api, store, session, profile, ctx, chatId, mode: 'send'});
          return {handled: true, action};
        }
        const action = await executeAction('search_run', {api, store, session, profile, ctx, chatId, mode: 'send', query: arg});
        return {handled: true, action};
      }
      case '/bible': {
        const ref = resolveBibleArgs(arg);
        if (!ref) {
          const action = await executeAction('bible_home', {api, store, session, profile, ctx, chatId, mode: 'send'});
          return {handled: true, action};
        }
        const action = await executeAction('bible_chapter', {
          api,
          store,
          session,
          profile,
          ctx,
          chatId,
          mode: 'send',
          bibleBookId: ref.bookId,
          bibleChapter: ref.chapter,
        });
        return {handled: true, action};
      }
      case '/courses': {
        const action = await executeAction('courses', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/assignments': {
        const action = await executeAction('assignments', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/profile': {
        const action = await executeAction('profile', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/bookmarks': {
        const action = await executeAction('bookmarks', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/progress': {
        const action = await executeAction('progress', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/announcements': {
        const action = await executeAction('announcements', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/support': {
        const action = await executeAction('support', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      case '/language':
      case '/lang': {
        const action = await executeAction('toggle_language', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
      default: {
        const action = await executeAction('help', {api, store, session, profile, ctx, chatId, mode: 'send'});
        return {handled: true, action};
      }
    }
  }

  if (session.pending_action === 'search') {
    const action = await executeAction('search_run', {api, store, session, profile, ctx, chatId, mode: 'send', query: text});
    return {handled: true, action};
  }

  // Helpful fallback for free-form text in private chats: run a direct catalog search
  if (ctx.isPrivate && text.length >= 2) {
    const action = await executeAction('search_run', {api, store, session, profile, ctx, chatId, mode: 'send', query: text});
    return {handled: true, action};
  }

  return {handled: false, action: 'ignored_text'};
}

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  deps: HandleUpdateDeps,
): Promise<{handled: boolean; action: string}> {
  if (update.callback_query) {
    const cb = update.callback_query;
    // Always answer callback queries promptly so the Telegram client stops spinning.
    await deps.api.answerCallbackQuery({callback_query_id: cb.id}).catch(() => ({ok: false}));

    const message = cb.message;
    if (!message) {
      return {handled: true, action: 'callback_no_message'};
    }

    const chatId = message.chat.id;
    const ctx: RenderContext = {
      appOrigin: deps.config.appOrigin,
      botUsername: deps.config.botUsername,
      isPrivate: message.chat.type === 'private',
    };
    const {session, profile} = await resolveUserContext(deps.store, cb.from.id, chatId, cb.from.language_code);
    const data = cb.data ?? 'm:home';
    const base = {
      api: deps.api,
      store: deps.store,
      session,
      profile,
      ctx,
      chatId,
      mode: 'edit' as const,
      editMessageId: message.message_id,
    };

    if (data === 'm:home') return {handled: true, action: await executeAction('home', base)};
    if (data === 'm:hlp') return {handled: true, action: await executeAction('help', base)};
    if (data === 'm:lng') return {handled: true, action: await executeAction('toggle_language', base)};
    if (data === 'm:cats') return {handled: true, action: await executeAction('categories', base)};
    if (data === 'm:src') return {handled: true, action: await executeAction('search_prompt', base)};
    if (data === 'm:cancel') return {handled: true, action: await executeAction('search_cancel', base)};
    if (data === 'm:crs') return {handled: true, action: await executeAction('courses', base)};
    if (data === 'm:asg') return {handled: true, action: await executeAction('assignments', base)};
    if (data === 'm:prf') return {handled: true, action: await executeAction('profile', base)};
    if (data === 'm:bmk') return {handled: true, action: await executeAction('bookmarks', base)};
    if (data === 'm:prg') return {handled: true, action: await executeAction('progress', base)};
    if (data === 'm:ann') return {handled: true, action: await executeAction('announcements', base)};
    if (data === 'm:sup') return {handled: true, action: await executeAction('support', base)};
    if (data === 'm:bib:home') return {handled: true, action: await executeAction('bible_home', base)};

    const libMatch = /^m:lib:(\d+)$/.exec(data);
    if (libMatch) {
      return {handled: true, action: await executeAction('library', {...base, page: Number.parseInt(libMatch[1], 10)})};
    }

    const catMatch = /^m:c:([A-Za-z0-9_-]{1,50}):(\d+)$/.exec(data);
    if (catMatch) {
      return {
        handled: true,
        action: await executeAction('library', {...base, categoryId: catMatch[1], page: Number.parseInt(catMatch[2], 10)}),
      };
    }

    const bookMatch = /^m:bk:([A-Za-z0-9_-]{1,50})$/.exec(data);
    if (bookMatch) {
      return {handled: true, action: await executeAction('book_detail', {...base, bookId: bookMatch[1]})};
    }

    const bibTestamentMatch = /^m:bib:(old|new):(\d+)$/.exec(data);
    if (bibTestamentMatch) {
      return {
        handled: true,
        action: await executeAction('bible_testament', {
          ...base,
          testament: bibTestamentMatch[1] as 'old' | 'new',
          page: Number.parseInt(bibTestamentMatch[2], 10),
        }),
      };
    }

    const bibChapterMatch = /^m:bbk:([A-Z0-9]{3}):(\d+)$/.exec(data);
    if (bibChapterMatch) {
      return {
        handled: true,
        action: await executeAction('bible_chapter', {
          ...base,
          bibleBookId: bibChapterMatch[1],
          bibleChapter: Number.parseInt(bibChapterMatch[2], 10),
        }),
      };
    }

    return {handled: true, action: await executeAction('home', base)};
  }

  if (update.message) {
    return handleMessage(update.message, deps);
  }

  return {handled: false, action: 'unhandled_update'};
}
