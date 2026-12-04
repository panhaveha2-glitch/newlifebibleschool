export type Testament = 'old' | 'new';

export type BibleBook = {
  id: string;
  testament: Testament;
  chapters: number;
  en: string;
  km: string;
};

export const BIBLE_BOOKS: BibleBook[] = [
  // Old Testament (39 books)
  {id: 'GEN', testament: 'old', chapters: 50, en: 'Genesis', km: 'លោកុប្បត្តិ'},
  {id: 'EXO', testament: 'old', chapters: 40, en: 'Exodus', km: 'និក្ខមនំ'},
  {id: 'LEV', testament: 'old', chapters: 27, en: 'Leviticus', km: 'លេវីវិន័យ'},
  {id: 'NUM', testament: 'old', chapters: 36, en: 'Numbers', km: 'ជនគណនា'},
  {id: 'DEU', testament: 'old', chapters: 34, en: 'Deuteronomy', km: 'ចោទិយកថា'},
  {id: 'JOS', testament: 'old', chapters: 24, en: 'Joshua', km: 'យ៉ូស្វេ'},
  {id: 'JDG', testament: 'old', chapters: 21, en: 'Judges', km: 'ពួកចៅហ្វាយ'},
  {id: 'RUT', testament: 'old', chapters: 4, en: 'Ruth', km: 'នាងរស់'},
  {id: '1SA', testament: 'old', chapters: 31, en: '1 Samuel', km: '១ សាំយូអែល'},
  {id: '2SA', testament: 'old', chapters: 24, en: '2 Samuel', km: '២ សាំយូអែល'},
  {id: '1KI', testament: 'old', chapters: 22, en: '1 Kings', km: '១ ពង្សាវតារក្សត្រ'},
  {id: '2KI', testament: 'old', chapters: 25, en: '2 Kings', km: '២ ពង្សាវតារក្សត្រ'},
  {id: '1CH', testament: 'old', chapters: 29, en: '1 Chronicles', km: '១ របាក្សត្រ'},
  {id: '2CH', testament: 'old', chapters: 36, en: '2 Chronicles', km: '២ របាក្សត្រ'},
  {id: 'EZR', testament: 'old', chapters: 10, en: 'Ezra', km: 'អែសរ៉ា'},
  {id: 'NEH', testament: 'old', chapters: 13, en: 'Nehemiah', km: 'នេហេមា'},
  {id: 'EST', testament: 'old', chapters: 10, en: 'Esther', km: 'នាងអេសធើរ'},
  {id: 'JOB', testament: 'old', chapters: 42, en: 'Job', km: 'យ៉ូប'},
  {id: 'PSA', testament: 'old', chapters: 150, en: 'Psalms', km: 'ទំនុកតម្កើង'},
  {id: 'PRO', testament: 'old', chapters: 31, en: 'Proverbs', km: 'សុភាសិត'},
  {id: 'ECC', testament: 'old', chapters: 12, en: 'Ecclesiastes', km: 'សាស្ដា'},
  {id: 'SNG', testament: 'old', chapters: 8, en: 'Song of Songs', km: 'បទចម្រៀងសាឡូម៉ូន'},
  {id: 'ISA', testament: 'old', chapters: 66, en: 'Isaiah', km: 'អេសាយ'},
  {id: 'JER', testament: 'old', chapters: 52, en: 'Jeremiah', km: 'យេរេមា'},
  {id: 'LAM', testament: 'old', chapters: 5, en: 'Lamentations', km: 'បរិទេវ'},
  {id: 'EZK', testament: 'old', chapters: 48, en: 'Ezekiel', km: 'អេសេគាល'},
  {id: 'DAN', testament: 'old', chapters: 12, en: 'Daniel', km: 'ដានីយ៉ែល'},
  {id: 'HOS', testament: 'old', chapters: 14, en: 'Hosea', km: 'ហូសេ'},
  {id: 'JOL', testament: 'old', chapters: 3, en: 'Joel', km: 'យ៉ូអែល'},
  {id: 'AMO', testament: 'old', chapters: 9, en: 'Amos', km: 'អេម៉ុស'},
  {id: 'OBA', testament: 'old', chapters: 1, en: 'Obadiah', km: 'អូបាឌា'},
  {id: 'JON', testament: 'old', chapters: 4, en: 'Jonah', km: 'យ៉ូណាស'},
  {id: 'MIC', testament: 'old', chapters: 7, en: 'Micah', km: 'មីកា'},
  {id: 'NAM', testament: 'old', chapters: 3, en: 'Nahum', km: 'ណាហ៊ូម'},
  {id: 'HAB', testament: 'old', chapters: 3, en: 'Habakkuk', km: 'ហាបាគុក'},
  {id: 'ZEP', testament: 'old', chapters: 3, en: 'Zephaniah', km: 'សេផានា'},
  {id: 'HAG', testament: 'old', chapters: 2, en: 'Haggai', km: 'ហាកាយ'},
  {id: 'ZEC', testament: 'old', chapters: 14, en: 'Zechariah', km: 'សាការី'},
  {id: 'MAL', testament: 'old', chapters: 4, en: 'Malachi', km: 'ម៉ាឡាគី'},
  // New Testament (27 books)
  {id: 'MAT', testament: 'new', chapters: 28, en: 'Matthew', km: 'ម៉ាថាយ'},
  {id: 'MRK', testament: 'new', chapters: 16, en: 'Mark', km: 'ម៉ាកុស'},
  {id: 'LUK', testament: 'new', chapters: 24, en: 'Luke', km: 'លូកា'},
  {id: 'JHN', testament: 'new', chapters: 21, en: 'John', km: 'យ៉ូហាន'},
  {id: 'ACT', testament: 'new', chapters: 28, en: 'Acts', km: 'កិច្ចការ'},
  {id: 'ROM', testament: 'new', chapters: 16, en: 'Romans', km: 'រ៉ូម'},
  {id: '1CO', testament: 'new', chapters: 16, en: '1 Corinthians', km: '១ កូរិនថូស'},
  {id: '2CO', testament: 'new', chapters: 13, en: '2 Corinthians', km: '២ កូរិនថូស'},
  {id: 'GAL', testament: 'new', chapters: 6, en: 'Galatians', km: 'កាឡាទី'},
  {id: 'EPH', testament: 'new', chapters: 6, en: 'Ephesians', km: 'អេភេសូរ'},
  {id: 'PHP', testament: 'new', chapters: 4, en: 'Philippians', km: 'ភីលីព'},
  {id: 'COL', testament: 'new', chapters: 4, en: 'Colossians', km: 'កូឡូស'},
  {id: '1TH', testament: 'new', chapters: 5, en: '1 Thessalonians', km: '១ ថែស្សាឡូនីច'},
  {id: '2TH', testament: 'new', chapters: 3, en: '2 Thessalonians', km: '២ ថែស្សាឡូនីច'},
  {id: '1TI', testament: 'new', chapters: 6, en: '1 Timothy', km: '១ ធីម៉ូថេ'},
  {id: '2TI', testament: 'new', chapters: 4, en: '2 Timothy', km: '២ ធីម៉ូថេ'},
  {id: 'TIT', testament: 'new', chapters: 3, en: 'Titus', km: 'ទីតុស'},
  {id: 'PHM', testament: 'new', chapters: 1, en: 'Philemon', km: 'ភីលេម៉ូន'},
  {id: 'HEB', testament: 'new', chapters: 13, en: 'Hebrews', km: 'ហេព្រើរ'},
  {id: 'JAS', testament: 'new', chapters: 5, en: 'James', km: 'យ៉ាកុប'},
  {id: '1PE', testament: 'new', chapters: 5, en: '1 Peter', km: '១ ពេត្រុស'},
  {id: '2PE', testament: 'new', chapters: 3, en: '2 Peter', km: '២ ពេត្រុស'},
  {id: '1JN', testament: 'new', chapters: 5, en: '1 John', km: '១ យ៉ូហាន'},
  {id: '2JN', testament: 'new', chapters: 1, en: '2 John', km: '២ យ៉ូហាន'},
  {id: '3JN', testament: 'new', chapters: 1, en: '3 John', km: '៣ យ៉ូហាន'},
  {id: 'JUD', testament: 'new', chapters: 1, en: 'Jude', km: 'យូដាស'},
  {id: 'REV', testament: 'new', chapters: 22, en: 'Revelation', km: 'វិវរណៈ'},
];

export function findBibleBook(id?: string): BibleBook | undefined {
  if (!id) return undefined;
  const upper = id.trim().toUpperCase();
  return BIBLE_BOOKS.find(book => book.id === upper);
}

export function khmerBibleComUrl(bookId: string, chapter: number): string {
  const safeChapter = Math.max(1, Math.floor(chapter));
  return `https://www.bible.com/bible/85/${encodeURIComponent(bookId.toUpperCase())}.${safeChapter}.%E1%9E%82%E1%9E%81%E1%9E%94`;
}

export type PassagePart = {type: 'verse' | 'text' | 'lord'; value: string};
export type PassageBlock = {kind: 'heading' | 'poetry' | 'poetry-indent' | 'paragraph'; parts: PassagePart[]};

function decodeEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function parseInlineParts(inner: string): PassagePart[] {
  const parts: PassagePart[] = [];
  // Strip any script/style blocks completely before tokenizing.
  const cleaned = inner.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');
  const tokenPattern = /<span[^>]*class=["'][^"']*(yv-vlbl|nd)[^"']*["'][^>]*>([\s\S]*?)<\/span>|([^<]+)|<[^>]+>/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(cleaned)) !== null) {
    if (match[1] === 'yv-vlbl') {
      const label = decodeEntities(match[2].replace(/<[^>]+>/g, '')).trim();
      if (label) parts.push({type: 'verse', value: label});
    } else if (match[1] === 'nd') {
      const word = decodeEntities(match[2].replace(/<[^>]+>/g, ''));
      if (word) parts.push({type: 'lord', value: word});
    } else if (match[3]) {
      const text = decodeEntities(match[3]);
      if (text) parts.push({type: 'text', value: text});
    }
  }
  return parts;
}

export function parseYouVersionHtml(html: string): PassageBlock[] {
  const blocks: PassageBlock[] = [];
  const stripped = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');
  const divPattern = /<div[^>]*class=["']([^"']+)["'][^>]*>([\s\S]*?)<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = divPattern.exec(stripped)) !== null) {
    const cls = match[1].trim().toLowerCase();
    const parts = parseInlineParts(match[2]);
    if (!parts.some(part => part.value.trim().length > 0)) continue;
    let kind: PassageBlock['kind'] = 'paragraph';
    if (/^(s|s\d|ms|mr|d|r|yv-h)$/.test(cls)) kind = 'heading';
    else if (/^q[23]$/.test(cls)) kind = 'poetry-indent';
    else if (/^q1?$|^qr$|^qm/.test(cls)) kind = 'poetry';
    blocks.push({kind, parts});
  }
  if (!blocks.length) {
    const fallback = parseInlineParts(stripped);
    if (fallback.some(part => part.value.trim().length > 0)) {
      blocks.push({kind: 'paragraph', parts: fallback});
    }
  }
  return blocks;
}
