import {BIBLE_BOOKS, type Testament} from '../bible-books';
import type {
  BotAnnouncementItem,
  BotAssignmentItem,
  BotBibleChapterView,
  BotBookDetail,
  BotBookSummary,
  BotBookmarkItem,
  BotCategoryItem,
  BotCourseItem,
  BotLinkedProfile,
  BotLocale,
  BotProgressItem,
  BotStudentSummary,
  TelegramButtonStyle,
  TelegramInlineKeyboardButton,
  TelegramInlineKeyboardMarkup,
  TelegramReplyKeyboardMarkup,
} from './bot-types';

export type RenderContext = {
  appOrigin: string;
  botUsername: string;
  isPrivate: boolean;
};

export type RenderedBotView = {
  text: string;
  inlineKeyboard: TelegramInlineKeyboardMarkup;
};

export const REPLY_BUTTONS = {
  library: {en: '📚 Library', km: '📚 បណ្ណាល័យ'},
  profile: {en: '👤 My Profile', km: '👤 ប្រវត្តិរូប'},
  courses: {en: '🎓 My Courses', km: '🎓 វគ្គសិក្សា'},
  support: {en: '💬 Support', km: '💬 ជំនួយ'},
  language: {en: '🌐 ភាសា / ENG', km: '🌐 ភាសា / ENG'},
  menu: {en: '🏠 Main Menu', km: '🏠 ម៉ឺនុយដើម'},
} as const;

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function truncateText(raw: string, maxLen: number): string {
  const clean = raw.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function pickText(en: string, km: string, locale: BotLocale): string {
  if (locale === 'km') return km || en;
  return en || km;
}

export function miniAppButton(
  text: string,
  path: string,
  ctx: RenderContext,
  style: TelegramButtonStyle = 'success',
): TelegramInlineKeyboardButton {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = `${ctx.appOrigin}${safePath}`;
  if (ctx.isPrivate) {
    return {text, web_app: {url: fullUrl}, style};
  }
  return {text, url: fullUrl, style};
}

export function buildPersistentReplyKeyboard(locale: BotLocale): TelegramReplyKeyboardMarkup {
  const l = locale;
  return {
    keyboard: [
      [
        {text: REPLY_BUTTONS.library[l], style: 'primary'},
        {text: REPLY_BUTTONS.profile[l], style: 'primary'},
      ],
      [
        {text: REPLY_BUTTONS.courses[l], style: 'primary'},
        {text: REPLY_BUTTONS.support[l], style: 'primary'},
      ],
      [
        {text: REPLY_BUTTONS.language[l], style: 'primary'},
        {text: REPLY_BUTTONS.menu[l], style: 'primary'},
      ],
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder:
      locale === 'km'
        ? 'ជ្រើសរើសប៊ូតុង ឬវាយ /search <ពាក្យគន្លឹះ>...'
        : 'Select a button or type /search <keyword>...',
  };
}

export function buildMainMenuKeyboard(locale: BotLocale, ctx: RenderContext): TelegramInlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{text: '📚 Digital Library | បណ្ណាល័យ', callback_data: 'm:lib:0', style: 'primary'}],
      [{text: '📖 Online Bible | ព្រះគម្ពីរ', callback_data: 'm:bib:home', style: 'primary'}],
      [{text: '🎓 Bible Courses | វគ្គសិក្សា', callback_data: 'm:crs', style: 'primary'}],
      [{text: '📝 My Assignments | កិច្ចការសិក្សា', callback_data: 'm:asg', style: 'primary'}],
      [{text: '🔖 Bookmarks & Progress | ការអាន', callback_data: 'm:prg', style: 'primary'}],
      [{text: '📢 School Announcements | សេចក្តីជូនដំណឹង', callback_data: 'm:ann', style: 'primary'}],
      [
        {text: locale === 'km' ? '🔍 ស្វែងរក | Search' : '🔍 Search | ស្វែងរក', callback_data: 'm:src', style: 'success'},
        miniAppButton(locale === 'km' ? '🌐 បើកកម្មវិធី' : '🌐 Open Mini App', '/', ctx, 'success'),
      ],
    ],
  };
}

function navFooterRow(locale: BotLocale): TelegramInlineKeyboardButton[] {
  return [
    {text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home', style: 'primary'},
    {text: locale === 'km' ? '❓ ជំនួយ' : '❓ Help', callback_data: 'm:hlp'},
  ];
}

export function renderReplyKeyboardBarText(locale: BotLocale, switched = false): string {
  if (switched) {
    return locale === 'km'
      ? '🌐 បានប្តូរភាសាទៅជា <b>ភាសាខ្មែរ</b> រួចរាល់។'
      : '🌐 Language switched to <b>English</b>.';
  }
  return locale === 'km'
    ? '⌨️ <b>ម៉ឺនុយរហ័ស</b> — New Life Bible School (@NewLifeBibleSchoolBot)'
    : '⌨️ <b>Quick Menu</b> — New Life Bible School (@NewLifeBibleSchoolBot)';
}

export function renderWelcomeView(
  locale: BotLocale,
  profile: BotLinkedProfile | null,
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    '<b>Welcome to New Life Bible School!</b> 🎓',
    '<b>សូមស្វាគមន៍មកកាន់សាលាព្រះគម្ពីរជីវិតថ្មី!</b>',
    '',
    locale === 'km'
      ? 'សូមជ្រើសរើសសេវាកម្មខាងក្រោម៖'
      : 'Please select a service below.',
  ];

  if (profile) {
    lines.push(
      '',
      locale === 'km'
        ? `✅ ភ្ជាប់គណនី៖ <b>${escapeHtml(profile.display_name)}</b>`
        : `✅ Signed in as: <b>${escapeHtml(profile.display_name)}</b>`,
    );
  }

  return {
    text: lines.join('\n'),
    inlineKeyboard: buildMainMenuKeyboard(locale, ctx),
  };
}

export function renderHelpView(locale: BotLocale, ctx: RenderContext): RenderedBotView {
  const text =
    locale === 'km'
      ? [
          '📖 <b>ជំនួយ — បណ្ណាល័យឌីជីថល សាលាព្រះគម្ពីរជីវិតថ្មី</b>',
          '',
          '<b>ពាក្យបញ្ជាដែលអាចប្រើបាន៖</b>',
          '• /start — បើកម៉ឺនុយដើម និងប៊ូតុងរហ័ស',
          '• /library — រុករកសៀវភៅសិក្សាក្នុងបណ្ណាល័យ',
          '• /search &lt;ពាក្យគន្លឹះ&gt; — ស្វែងរកសៀវភៅតាមចំណងជើង ឬអ្នកនិពន្ធ',
          '• /bible [សៀវភៅ] [ជំពូក] — អានព្រះគម្ពីរអនឡាញ (ឧ. <code>/bible 1PE 2</code>)',
          '• /courses — មើលវគ្គសិក្សារបស់ខ្ញុំ',
          '• /assignments — មើលសៀវភៅកិច្ចការសិក្សា',
          '• /bookmarks — មើលកំណត់ចំណាំទំព័រ',
          '• /progress — មើលវឌ្ឍនភាពនៃការអាន',
          '• /profile — មើលព័ត៌មានគណនីសិស្ស',
          '• /announcements — មើលសេចក្តីជូនដំណឹង',
          '• /support — ទំនាក់ទំនងជំនួយបច្ចេកទេស',
          '• /language — ប្តូរភាសា (ខ្មែរ / English)',
          '',
          '🔐 <i>សៀវភៅ PDF ត្រូវបានការពារសុវត្ថិភាព — ចុច "Read in Mini App" ដើម្បីអានដោយផ្ទាល់។</i>',
        ].join('\n')
      : [
          '📖 <b>Help — New Life Bible School Digital Library</b>',
          '',
          '<b>Available Commands:</b>',
          '• /start — Open main menu &amp; quick keyboard',
          '• /library — Browse published books in the catalog',
          '• /search &lt;keyword&gt; — Search books by title or author',
          '• /bible [book] [chapter] — Read Online Bible (e.g. <code>/bible 1PE 2</code>)',
          '• /courses — View your enrolled Bible courses',
          '• /assignments — View required &amp; recommended course books',
          '• /bookmarks — View your saved page bookmarks',
          '• /progress — View your reading progress',
          '• /profile — View your linked student profile',
          '• /announcements — Read school announcements',
          '• /support — Contact school library support',
          '• /language — Toggle Khmer / English',
          '',
          '🔐 <i>PDF textbooks are protected — tap "Read in Mini App" to open the secure reader.</i>',
        ].join('\n');

  return {
    text,
    inlineKeyboard: {
      inline_keyboard: [
        [miniAppButton(locale === 'km' ? '🌐 បើកកម្មវិធី Mini App' : '🌐 Open Mini App', '/', ctx, 'success')],
        [{text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home', style: 'primary'}],
      ],
    },
  };
}

export function renderLibraryView(
  locale: BotLocale,
  data: {
    books: BotBookSummary[];
    total: number;
    page: number;
    pageSize: number;
    category?: BotCategoryItem | null;
    query?: string;
  },
  ctx: RenderContext,
): RenderedBotView {
  const {books, total, page, pageSize, category, query} = data;
  const lines: string[] = [];

  if (query) {
    lines.push(
      locale === 'km'
        ? `🔍 <b>លទ្ធផលស្វែងរក៖</b> "${escapeHtml(query)}" (${total})`
        : `🔍 <b>Search Results:</b> "${escapeHtml(query)}" (${total})`,
    );
  } else if (category) {
    const label = locale === 'km' ? category.name_km : category.name_en;
    lines.push(
      locale === 'km'
        ? `🗂 <b>ប្រភេទ៖</b> ${escapeHtml(label)} (${total})`
        : `🗂 <b>Category:</b> ${escapeHtml(label)} (${total})`,
    );
  } else {
    lines.push(
      locale === 'km'
        ? `📚 <b>បណ្ណាល័យឌីជីថល</b> (${total} សៀវភៅ)`
        : `📚 <b>Digital Library Catalog</b> (${total} books)`,
    );
  }

  lines.push('');

  const keyboardRows: TelegramInlineKeyboardButton[][] = [];

  if (books.length === 0) {
    lines.push(
      locale === 'km'
        ? 'មិនមានសៀវភៅដែលត្រូវនឹងការស្វែងរកនេះទេ។'
        : 'No published books matched this filter.',
    );
  } else {
    books.forEach((book, idx) => {
      const num = page * pageSize + idx + 1;
      const primaryTitle = pickText(book.title_en, book.title_km, locale);
      const secondaryTitle = locale === 'km' ? book.title_en : book.title_km;
      const accessBadge = book.canRead ? '✅' : book.access_type === 'school' ? '🎓' : '🔒';
      lines.push(
        `<b>${num}. ${escapeHtml(truncateText(primaryTitle, 70))}</b> ${accessBadge}`,
        secondaryTitle && secondaryTitle !== primaryTitle ? `   <i>${escapeHtml(truncateText(secondaryTitle, 70))}</i>` : '',
        `   ✍️ ${escapeHtml(truncateText(book.author, 50))} • ${book.total_pages} ${locale === 'km' ? 'ទំព័រ' : 'pages'}`,
      );
      keyboardRows.push([
        {
          text: `📖 ${num}. ${truncateText(primaryTitle, 38)}`,
          callback_data: `m:bk:${book.id}`,
          style: 'primary',
        },
      ]);
    });
  }

  const navRow: TelegramInlineKeyboardButton[] = [];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (!query) {
    const prefix = category ? `m:c:${category.id}` : 'm:lib';
    if (page > 0) {
      navRow.push({text: locale === 'km' ? '⬅️ មុន' : '⬅️ Prev', callback_data: `${prefix}:${page - 1}`});
    }
    if ((page + 1) * pageSize < total) {
      navRow.push({text: locale === 'km' ? 'បន្ទាប់ ➡️' : 'Next ➡️', callback_data: `${prefix}:${page + 1}`});
    }
  }
  if (navRow.length > 0) keyboardRows.push(navRow);

  keyboardRows.push([
    {text: locale === 'km' ? '🗂 ប្រភេទសៀវភៅ' : '🗂 Categories', callback_data: 'm:cats'},
    {text: locale === 'km' ? '🔍 ស្វែងរក' : '🔍 Search', callback_data: 'm:src', style: 'success'},
  ]);

  const miniAppPath = query
    ? `/library?q=${encodeURIComponent(query)}`
    : category
      ? `/library?category=${encodeURIComponent(category.slug)}`
      : '/library';
  keyboardRows.push([
    miniAppButton(
      locale === 'km' ? '🌐 បើកបណ្ណាល័យក្នុង Mini App' : '🌐 Open Full Library',
      miniAppPath,
      ctx,
      'success',
    ),
  ]);
  keyboardRows.push(navFooterRow(locale));

  if (!query && total > 0) {
    lines.push('', locale === 'km' ? `ទំព័រ ${page + 1} / ${totalPages}` : `Page ${page + 1} of ${totalPages}`);
  }

  return {
    text: lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n'),
    inlineKeyboard: {inline_keyboard: keyboardRows},
  };
}

export function renderCategoriesView(
  locale: BotLocale,
  categories: BotCategoryItem[],
  ctx: RenderContext,
): RenderedBotView {
  const text =
    locale === 'km'
      ? `🗂 <b>ប្រភេទសៀវភៅទាំងអស់ (${categories.length})</b>\nសូមជ្រើសរើសប្រភេទខាងក្រោម៖`
      : `🗂 <b>Book Categories (${categories.length})</b>\nSelect a category below:`;

  const rows: TelegramInlineKeyboardButton[][] = [];
  for (let i = 0; i < categories.length; i += 2) {
    const pair = categories.slice(i, i + 2).map(cat => ({
      text: truncateText(locale === 'km' ? cat.name_km : cat.name_en, 28),
      callback_data: `m:c:${cat.id}:0`,
      style: 'primary' as const,
    }));
    rows.push(pair);
  }
  rows.push([miniAppButton(locale === 'km' ? '🌐 បើកក្នុង Mini App' : '🌐 Open in Mini App', '/library', ctx, 'success')]);
  rows.push([
    {text: locale === 'km' ? '📚 សៀវភៅទាំងអស់' : '📚 All Books', callback_data: 'm:lib:0'},
    {text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home'},
  ]);

  return {text, inlineKeyboard: {inline_keyboard: rows}};
}

export function renderBookDetailView(
  locale: BotLocale,
  book: BotBookDetail,
  ctx: RenderContext,
): RenderedBotView {
  const titlePrimary = pickText(book.title_en, book.title_km, locale);
  const titleSecondary = locale === 'km' ? book.title_en : book.title_km;
  const desc = truncateText(pickText(book.description_en, book.description_km, locale), 450);

  const lines = [
    `📖 <b>${escapeHtml(titlePrimary)}</b>`,
    titleSecondary && titleSecondary !== titlePrimary ? `<i>${escapeHtml(titleSecondary)}</i>` : '',
    '',
    `${locale === 'km' ? '✍️ អ្នកនិពន្ធ៖' : '✍️ Author:'} ${escapeHtml(book.author)}`,
    `${locale === 'km' ? '📄 ទំព័រ៖' : '📄 Pages:'} ${book.total_pages}`,
    `${locale === 'km' ? '🌐 ភាសា៖' : '🌐 Language:'} ${book.language.toUpperCase()}`,
    `${locale === 'km' ? '🔐 សិទ្ធិអាន៖' : '🔐 Access:'} ${
      book.canRead
        ? locale === 'km'
          ? '✅ អាចអានបាន'
          : '✅ Ready to read'
        : book.access_type === 'school'
          ? locale === 'km'
            ? '🎓 សម្រាប់សិស្សសាលា (ចូលគណនីក្នុង Mini App)'
            : '🎓 School access (sign in via Mini App)'
          : locale === 'km'
            ? '🔒 សៀវភៅកំណត់សិទ្ធិវគ្គសិក្សា'
            : '🔒 Course / Permission required'
    }`,
  ];

  if (book.progress) {
    const pct = Math.min(100, Math.round((book.progress.page / Math.max(1, book.total_pages)) * 100));
    lines.push(
      locale === 'km'
        ? `📊 ការអានរបស់អ្នក៖ ទំព័រ ${book.progress.page}/${book.total_pages} (${pct}%)`
        : `📊 Your progress: Page ${book.progress.page}/${book.total_pages} (${pct}%)`,
    );
  }

  if (desc) {
    lines.push('', escapeHtml(desc));
  }

  const readPath = book.canRead ? `/read/${book.slug}` : `/books/${book.slug}`;
  const readLabel = book.canRead
    ? locale === 'km'
      ? '📖 អានសៀវភៅក្នុង Mini App'
      : '📖 Read Book in Mini App'
    : locale === 'km'
      ? '📖 មើលលម្អិតក្នុង Mini App'
      : '📖 Open Details in Mini App';

  return {
    text: lines.filter(Boolean).join('\n'),
    inlineKeyboard: {
      inline_keyboard: [
        [miniAppButton(readLabel, readPath, ctx, 'success')],
        [
          {text: locale === 'km' ? '📚 ត្រឡប់ទៅបណ្ណាល័យ' : '📚 Back to Library', callback_data: 'm:lib:0', style: 'primary'},
          {text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home'},
        ],
      ],
    },
  };
}

export function renderSearchPromptView(locale: BotLocale): RenderedBotView {
  const text =
    locale === 'km'
      ? '🔍 <b>ស្វែងរកសៀវភៅ</b>\n\nសូមវាយបញ្ចូលចំណងជើងសៀវភៅ ឬឈ្មោះអ្នកនិពន្ធ (ជាភាសាខ្មែរ ឬអង់គ្លេស)។'
      : '🔍 <b>Search Digital Library</b>\n\nPlease type a book title or author name (in English or Khmer).';

  return {
    text,
    inlineKeyboard: {
      inline_keyboard: [
        [{text: locale === 'km' ? '❌ បោះបង់ | Cancel' : '❌ Cancel | បោះបង់', callback_data: 'm:cancel', style: 'danger'}],
      ],
    },
  };
}

export function renderBibleHomeView(locale: BotLocale, ctx: RenderContext): RenderedBotView {
  const text =
    locale === 'km'
      ? [
          '📖 <b>ព្រះគម្ពីរបរិសុទ្ធ — អានអនឡាញ</b>',
          'រួមមានព្រះគម្ពីរសញ្ញាចាស់ (39) និងសញ្ញាថ្មី (27) ជាភាសាខ្មែរ (គខប) និងអង់គ្លេស។',
          '',
          'សូមជ្រើសរើសផ្នែក ឬវាយឧ. <code>/bible 1PE 2</code>៖',
        ].join('\n')
      : [
          '📖 <b>Holy Bible — Online Reader</b>',
          'Includes Old Testament (39 books) &amp; New Testament (27 books) in Khmer (គខប) and English.',
          '',
          'Choose a testament below or type e.g. <code>/bible 1PE 2</code>:',
        ].join('\n');

  return {
    text,
    inlineKeyboard: {
      inline_keyboard: [
        [
          {text: '📜 Old Testament (39) | សញ្ញាចាស់', callback_data: 'm:bib:old:0', style: 'primary'},
        ],
        [
          {text: '✝️ New Testament (27) | សញ្ញាថ្មី', callback_data: 'm:bib:new:0', style: 'primary'},
        ],
        [
          {text: locale === 'km' ? '📖 ១ ពេត្រុស ២' : '📖 1 Peter 2', callback_data: 'm:bbk:1PE:2'},
          {text: locale === 'km' ? '📖 ទំនុកតម្កើង ២៣' : '📖 Psalms 23', callback_data: 'm:bbk:PSA:23'},
          {text: locale === 'km' ? '📖 យ៉ូហាន ៣' : '📖 John 3', callback_data: 'm:bbk:JHN:3'},
        ],
        [miniAppButton(locale === 'km' ? '🌐 បើកកម្មវិធីអានព្រះគម្ពីរ' : '🌐 Open Bible Reader', '/bible', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderBibleTestamentView(
  locale: BotLocale,
  testament: Testament,
  page: number,
  ctx: RenderContext,
): RenderedBotView {
  const pageSize = 10;
  const books = BIBLE_BOOKS.filter(b => b.testament === testament);
  const maxPage = Math.max(0, Math.ceil(books.length / pageSize) - 1);
  const safePage = Math.min(maxPage, Math.max(0, page));
  const slice = books.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const heading =
    testament === 'old'
      ? locale === 'km'
        ? '📜 <b>ព្រះគម្ពីរសញ្ញាចាស់ (39 សៀវភៅ)</b>'
        : '📜 <b>Old Testament (39 Books)</b>'
      : locale === 'km'
        ? '✝️ <b>ព្រះគម្ពីរសញ្ញាថ្មី (27 សៀវភៅ)</b>'
        : '✝️ <b>New Testament (27 Books)</b>';

  const rows: TelegramInlineKeyboardButton[][] = [];
  for (let i = 0; i < slice.length; i += 2) {
    rows.push(
      slice.slice(i, i + 2).map(book => ({
        text: locale === 'km' ? `${book.km}` : `${book.en}`,
        callback_data: `m:bbk:${book.id}:1`,
        style: 'primary' as const,
      })),
    );
  }

  const pager: TelegramInlineKeyboardButton[] = [];
  if (safePage > 0) pager.push({text: locale === 'km' ? '⬅️ មុន' : '⬅️ Prev', callback_data: `m:bib:${testament}:${safePage - 1}`});
  if (safePage < maxPage) pager.push({text: locale === 'km' ? 'បន្ទាប់ ➡️' : 'Next ➡️', callback_data: `m:bib:${testament}:${safePage + 1}`});
  if (pager.length > 0) rows.push(pager);

  rows.push([
    miniAppButton(
      locale === 'km' ? '🌐 បើកក្នុង Mini App' : '🌐 Open in Mini App',
      `/bible?testament=${testament}`,
      ctx,
      'success',
    ),
  ]);
  rows.push([
    {text: locale === 'km' ? '📖 ព្រះគម្ពីរ' : '📖 Bible Home', callback_data: 'm:bib:home'},
    {text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home'},
  ]);

  return {
    text: `${heading}\n${locale === 'km' ? `ទំព័រ ${safePage + 1} / ${maxPage + 1}` : `Page ${safePage + 1} of ${maxPage + 1}`}`,
    inlineKeyboard: {inline_keyboard: rows},
  };
}

export function renderBibleChapterView(
  locale: BotLocale,
  view: BotBibleChapterView,
  ctx: RenderContext,
): RenderedBotView {
  const title = locale === 'km' ? `${view.bookKm} (${view.bookEn})` : `${view.bookEn} (${view.bookKm})`;
  const lines = [
    `📖 <b>${escapeHtml(title)} — ${locale === 'km' ? 'ជំពូក' : 'Chapter'} ${view.chapter}/${view.totalChapters}</b>`,
  ];

  if (view.versionAbbr) {
    lines.push(`<i>${escapeHtml(view.versionAbbr)}</i>`);
  }
  lines.push('');

  if (view.excerpt) {
    lines.push(escapeHtml(view.excerpt));
  } else {
    lines.push(
      locale === 'km'
        ? 'ចុចប៊ូតុងខាងក្រោមដើម្បីអានជំពូកពេញលេញជាភាសាខ្មែរ (គខប) ឬក្នុងកម្មវិធីអានព្រះគម្ពីរ។'
        : 'Tap below to read the complete chapter in the Mini App Bible reader or on Bible.com (Khmer គខប).',
    );
  }

  if (view.copyright) {
    lines.push('', `<i>${escapeHtml(truncateText(view.copyright, 160))}</i>`);
  }

  const chapterButtons: TelegramInlineKeyboardButton[] = [];
  if (view.chapter > 1) {
    chapterButtons.push({
      text: locale === 'km' ? `⬅️ ជំពូក ${view.chapter - 1}` : `⬅️ Ch. ${view.chapter - 1}`,
      callback_data: `m:bbk:${view.bookId}:${view.chapter - 1}`,
    });
  }
  if (view.chapter < view.totalChapters) {
    chapterButtons.push({
      text: locale === 'km' ? `ជំពូក ${view.chapter + 1} ➡️` : `Ch. ${view.chapter + 1} ➡️`,
      callback_data: `m:bbk:${view.bookId}:${view.chapter + 1}`,
    });
  }

  const rows: TelegramInlineKeyboardButton[][] = [];
  if (chapterButtons.length > 0) rows.push(chapterButtons);
  rows.push([
    miniAppButton(
      locale === 'km' ? '📖 អានក្នុង Mini App' : '📖 Read in Mini App',
      `/bible?book=${view.bookId}&chapter=${view.chapter}`,
      ctx,
      'success',
    ),
    {text: '🌐 Bible.com (គខប)', url: view.bibleComUrl, style: 'primary'},
  ]);
  rows.push([
    {text: locale === 'km' ? '📖 សៀវភៅព្រះគម្ពីរ' : '📖 Bible Books', callback_data: `m:bib:${view.testament}:0`},
    {text: locale === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', callback_data: 'm:home'},
  ]);

  return {
    text: lines.join('\n'),
    inlineKeyboard: {inline_keyboard: rows},
  };
}

export function renderUnlinkedView(
  locale: BotLocale,
  sectionLabel: {en: string; km: string},
  ctx: RenderContext,
): RenderedBotView {
  const title = locale === 'km' ? sectionLabel.km : sectionLabel.en;
  const text =
    locale === 'km'
      ? [
          `🔐 <b>${escapeHtml(title)}</b>`,
          '',
          'គណនី Telegram របស់អ្នកមិនទាន់ភ្ជាប់ជាមួយគណនីសិស្សនៅឡើយទេ។',
          'សូមបើក Mini App ខាងក្រោមដើម្បីចូលគណនី និងភ្ជាប់គណនីសិស្សរបស់អ្នកដោយស្វ័យប្រវត្តិ។',
        ].join('\n')
      : [
          `🔐 <b>${escapeHtml(title)}</b>`,
          '',
          'Your Telegram account is not linked to a student profile yet.',
          'Open the Mini App below to sign in and connect your student account automatically.',
        ].join('\n');

  return {
    text,
    inlineKeyboard: {
      inline_keyboard: [
        [miniAppButton(locale === 'km' ? '🔐 បើក Mini App ដើម្បីចូលគណនី' : '🔐 Open Mini App to Sign In', '/dashboard', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderSuspendedView(
  locale: BotLocale,
  contactEmail: string,
  ctx: RenderContext,
): RenderedBotView {
  const contactLine = contactEmail
    ? `${locale === 'km' ? 'អ៊ីមែលទំនាក់ទំនង៖' : 'Contact:'} <b>${escapeHtml(contactEmail)}</b>`
    : locale === 'km'
      ? 'សូមទាក់ទងអ្នកគ្រប់គ្រងសាលា។'
      : 'Please contact school administration.';

  const text =
    locale === 'km'
      ? `⛔ <b>គណនីរបស់អ្នកត្រូវបានផ្អាកបណ្តោះអាសន្ន</b>\n\n${contactLine}`
      : `⛔ <b>Your account is currently suspended</b>\n\n${contactLine}`;

  return {
    text,
    inlineKeyboard: {
      inline_keyboard: [
        [miniAppButton(locale === 'km' ? '📚 បើកបណ្ណាល័យសាធារណៈ' : '📚 Open Public Library', '/library', ctx, 'primary')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderCoursesView(
  locale: BotLocale,
  courses: BotCourseItem[],
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km'
      ? `🎓 <b>វគ្គសិក្សារបស់ខ្ញុំ (${courses.length})</b>`
      : `🎓 <b>My Bible Courses (${courses.length})</b>`,
    '',
  ];

  if (courses.length === 0) {
    lines.push(
      locale === 'km'
        ? 'អ្នកមិនទាន់មានការចុះឈ្មោះក្នុងវគ្គសិក្សាណាមួយនៅឡើយទេ។'
        : 'You are not enrolled in any active courses yet.',
    );
  } else {
    for (const c of courses.slice(0, 12)) {
      const title = pickText(c.title_en, c.title_km, locale);
      const classSuffix = c.class_name ? ` (${escapeHtml(c.class_name)})` : '';
      lines.push(`• <b>${escapeHtml(c.code)}</b> — ${escapeHtml(title)}${classSuffix}`);
    }
  }

  return {
    text: lines.join('\n'),
    inlineKeyboard: {
      inline_keyboard: [
        [{text: '📝 My Assignments | កិច្ចការសិក្សា', callback_data: 'm:asg', style: 'primary'}],
        [miniAppButton(locale === 'km' ? '🌐 បើកផ្ទាំងសិស្ស' : '🌐 Open Dashboard', '/dashboard', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderAssignmentsView(
  locale: BotLocale,
  assignments: BotAssignmentItem[],
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km'
      ? `📝 <b>កិច្ចការសិក្សា និងសៀវភៅតម្រូវ (${assignments.length})</b>`
      : `📝 <b>My Course Assignments (${assignments.length})</b>`,
    '',
  ];

  const rows: TelegramInlineKeyboardButton[][] = [];
  if (assignments.length === 0) {
    lines.push(
      locale === 'km'
        ? 'មិនទាន់មានសៀវភៅកិច្ចការសិក្សាដែលបានចាត់តាំងនៅឡើយទេ។'
        : 'No assigned course readings were found for your classes.',
    );
  } else {
    assignments.slice(0, 8).forEach((item, idx) => {
      const bookTitle = pickText(item.book_title_en, item.book_title_km, locale);
      const badge = item.required
        ? locale === 'km'
          ? 'ចាំបាច់'
          : 'Required'
        : locale === 'km'
          ? 'បន្ថែម'
          : 'Optional';
      lines.push(
        `<b>${idx + 1}. ${escapeHtml(truncateText(bookTitle, 70))}</b>`,
        `   🎓 ${escapeHtml(item.course_code)} • ${badge}`,
      );
      rows.push([
        {
          text: `📖 ${idx + 1}. ${truncateText(bookTitle, 38)}`,
          callback_data: `m:bk:${item.book_id}`,
          style: 'primary',
        },
      ]);
    });
  }

  rows.push([miniAppButton(locale === 'km' ? '🌐 បើកក្នុង Mini App' : '🌐 Open in Mini App', '/dashboard', ctx, 'success')]);
  rows.push(navFooterRow(locale));

  return {
    text: lines.join('\n'),
    inlineKeyboard: {inline_keyboard: rows},
  };
}

export function renderProfileView(
  locale: BotLocale,
  summary: BotStudentSummary,
  ctx: RenderContext,
): RenderedBotView {
  const p = summary.profile;
  const roleLabel =
    p.role === 'admin'
      ? locale === 'km'
        ? 'អ្នកគ្រប់គ្រង'
        : 'Administrator'
      : p.role === 'teacher'
        ? locale === 'km'
          ? 'គ្រូបង្រៀន'
          : 'Teacher'
        : locale === 'km'
          ? 'សិស្ស'
          : 'Student';

  const lines = [
    locale === 'km' ? '👤 <b>ប្រវត្តិរូបសិស្ស</b>' : '👤 <b>My Student Profile</b>',
    '',
    `${locale === 'km' ? 'ឈ្មោះ៖' : 'Name:'} <b>${escapeHtml(p.display_name)}</b>`,
    `${locale === 'km' ? 'តួនាទី៖' : 'Role:'} ${roleLabel}`,
    p.student_id ? `${locale === 'km' ? 'លេខសម្គាល់៖' : 'ID / Phone:'} <code>${escapeHtml(p.student_id)}</code>` : '',
    p.telegram_username ? `Telegram: @${escapeHtml(p.telegram_username)}` : '',
    `${locale === 'km' ? 'ភាសា៖' : 'Language:'} ${locale === 'km' ? 'ខ្មែរ (KM)' : 'English (EN)'}`,
    '',
    `🎓 ${locale === 'km' ? 'វគ្គសិក្សា៖' : 'Courses:'} <b>${summary.courseCount}</b>`,
    `📝 ${locale === 'km' ? 'កិច្ចការសិក្សា៖' : 'Assignments:'} <b>${summary.assignmentCount}</b>`,
    `📖 ${locale === 'km' ? 'កំពុងអាន៖' : 'In Progress:'} <b>${summary.inProgressCount}</b>`,
    `🔖 ${locale === 'km' ? 'ចំណាំទំព័រ៖' : 'Bookmarks:'} <b>${summary.bookmarkCount}</b>`,
    `⭐ ${locale === 'km' ? 'សៀវភៅចូលចិត្ត៖' : 'Favorites:'} <b>${summary.favoriteCount}</b>`,
  ];

  return {
    text: lines.filter(Boolean).join('\n'),
    inlineKeyboard: {
      inline_keyboard: [
        [
          {text: '📊 Reading Progress', callback_data: 'm:prg', style: 'primary'},
          {text: '🔖 Bookmarks', callback_data: 'm:bmk', style: 'primary'},
        ],
        [miniAppButton(locale === 'km' ? '👤 កែប្រែក្នុង Mini App' : '👤 Manage Profile in Mini App', '/dashboard/profile', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderBookmarksView(
  locale: BotLocale,
  bookmarks: BotBookmarkItem[],
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km' ? `🔖 <b>ចំណាំទំព័ររបស់ខ្ញុំ (${bookmarks.length})</b>` : `🔖 <b>My Bookmarks (${bookmarks.length})</b>`,
    '',
  ];
  const rows: TelegramInlineKeyboardButton[][] = [];

  if (bookmarks.length === 0) {
    lines.push(
      locale === 'km'
        ? 'មិនទាន់មានចំណាំទំព័រណាមួយនៅឡើយទេ។'
        : 'You have not saved any page bookmarks yet.',
    );
  } else {
    bookmarks.slice(0, 8).forEach((b, idx) => {
      const title = pickText(b.book_title_en, b.book_title_km, locale);
      lines.push(
        `<b>${idx + 1}. ${escapeHtml(truncateText(title, 68))}</b>`,
        `   🔖 ${locale === 'km' ? 'ទំព័រ' : 'Page'} ${b.page}/${b.total_pages}${b.note ? ` — ${escapeHtml(truncateText(b.note, 60))}` : ''}`,
      );
      rows.push([
        {
          text: `📖 ${truncateText(title, 30)} (${b.page})`,
          callback_data: `m:bk:${b.book_id}`,
          style: 'primary',
        },
      ]);
    });
  }

  rows.push([{text: locale === 'km' ? '📊 មើលវឌ្ឍនភាពអាន' : '📊 Reading Progress', callback_data: 'm:prg', style: 'primary'}]);
  rows.push([miniAppButton(locale === 'km' ? '🌐 បើកបណ្ណាល័យផ្ទាល់ខ្លួន' : '🌐 Open My Library', '/dashboard/library', ctx, 'success')]);
  rows.push(navFooterRow(locale));

  return {text: lines.join('\n'), inlineKeyboard: {inline_keyboard: rows}};
}

export function renderProgressView(
  locale: BotLocale,
  items: BotProgressItem[],
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km' ? `📊 <b>វឌ្ឍនភាពនៃការអាន (${items.length})</b>` : `📊 <b>Reading Progress (${items.length})</b>`,
    '',
  ];
  const rows: TelegramInlineKeyboardButton[][] = [];

  if (items.length === 0) {
    lines.push(
      locale === 'km'
        ? 'មិនទាន់មានកំណត់ត្រាការអាននៅឡើយទេ។'
        : 'You do not have any reading progress recorded yet.',
    );
  } else {
    items.slice(0, 8).forEach((item, idx) => {
      const title = pickText(item.book_title_en, item.book_title_km, locale);
      const pct = Math.min(100, Math.round((item.furthest_page / Math.max(1, item.total_pages)) * 100));
      lines.push(
        `<b>${idx + 1}. ${escapeHtml(truncateText(title, 68))}</b>`,
        `   📖 ${locale === 'km' ? 'ទំព័រ' : 'Page'} ${item.page}/${item.total_pages} (${pct}%)`,
      );
      rows.push([
        {
          text: `📖 ${truncateText(title, 30)} (${pct}%)`,
          callback_data: `m:bk:${item.book_id}`,
          style: 'primary',
        },
      ]);
    });
  }

  rows.push([{text: locale === 'km' ? '🔖 មើលចំណាំទំព័រ' : '🔖 My Bookmarks', callback_data: 'm:bmk', style: 'primary'}]);
  rows.push([miniAppButton(locale === 'km' ? '🌐 បើកបណ្ណាល័យផ្ទាល់ខ្លួន' : '🌐 Open My Library', '/dashboard/library', ctx, 'success')]);
  rows.push(navFooterRow(locale));

  return {text: lines.join('\n'), inlineKeyboard: {inline_keyboard: rows}};
}

export function renderAnnouncementsView(
  locale: BotLocale,
  announcements: BotAnnouncementItem[],
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km' ? '📢 <b>សេចក្តីជូនដំណឹងរបស់សាលា</b>' : '📢 <b>School Announcements</b>',
    '',
  ];

  if (announcements.length === 0) {
    lines.push(
      locale === 'km'
        ? 'បច្ចុប្បន្នមិនទាន់មានសេចក្តីជូនដំណឹងថ្មីទេ។'
        : 'There are no published announcements right now.',
    );
  } else {
    for (const a of announcements.slice(0, 5)) {
      const title = pickText(a.title_en, a.title_km, locale);
      const body = truncateText(pickText(a.body_en, a.body_km, locale), 220);
      lines.push(`• <b>${escapeHtml(title)}</b>`, `  ${escapeHtml(body)}`, '');
    }
  }

  return {
    text: lines.join('\n').trim(),
    inlineKeyboard: {
      inline_keyboard: [
        [miniAppButton(locale === 'km' ? '🌐 បើកផ្ទាំងសិស្ស' : '🌐 Open Student Dashboard', '/dashboard', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}

export function renderSupportView(
  locale: BotLocale,
  contactEmail: string,
  ctx: RenderContext,
): RenderedBotView {
  const lines = [
    locale === 'km' ? '💬 <b>ជំនួយ និងទំនាក់ទំនង</b>' : '💬 <b>Library Support &amp; Contact</b>',
    '',
    locale === 'km'
      ? 'ប្រសិនបើអ្នកត្រូវការជំនួយអំពីការចូលគណនី សៀវភៅវគ្គសិក្សា ឬបញ្ហាបច្ចេកទេស៖'
      : 'If you need help signing in, accessing course books, or using the digital library:',
    '',
  ];

  if (contactEmail) {
    lines.push(`📧 ${locale === 'km' ? 'អ៊ីមែល៖' : 'Email:'} <code>${escapeHtml(contactEmail)}</code>`);
  } else {
    lines.push(
      locale === 'km'
        ? '🏫 សូមទាក់ទងការិយាល័យសាលាព្រះគម្ពីរជីវិតថ្មី ឬគ្រូបង្រៀនរបស់អ្នក។'
        : '🏫 Please reach out to the New Life Bible School office or your course instructor.',
    );
  }

  lines.push(
    '',
    locale === 'km'
      ? '💡 ចុច /help ដើម្បីមើលពាក្យបញ្ជាទាំងអស់។'
      : '💡 Use /help at any time to see all available commands.',
  );

  return {
    text: lines.join('\n'),
    inlineKeyboard: {
      inline_keyboard: [
        [{text: locale === 'km' ? '❓ មើលពាក្យបញ្ជាទាំងអស់' : '❓ View All Commands', callback_data: 'm:hlp', style: 'primary'}],
        [miniAppButton(locale === 'km' ? '🌐 បើកកម្មវិធី Mini App' : '🌐 Open Mini App', '/', ctx, 'success')],
        navFooterRow(locale),
      ],
    },
  };
}
