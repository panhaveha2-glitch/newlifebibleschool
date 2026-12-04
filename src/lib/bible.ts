import 'server-only';
import {parseYouVersionHtml, type PassageBlock} from './bible-books';

const API_BASE = 'https://api.youversion.com/v1';

export type BibleVersion = {
  id: number;
  abbreviation: string;
  title: string;
  language: string;
  copyright: string | null;
  publisher: string | null;
};

export type BiblePassage = {
  id: string;
  reference: string;
  blocks: PassageBlock[];
  version: BibleVersion;
};

const PREFERRED_ENGLISH_IDS = [111, 3034, 110, 206, 12];

function appKey(): string | undefined {
  return process.env.YOUVERSION_APP_KEY?.trim() || undefined;
}

export function bibleApiConfigured(): boolean {
  return Boolean(appKey());
}

type RawBible = {
  id: number;
  abbreviation?: string;
  localized_abbreviation?: string;
  title?: string;
  localized_title?: string;
  language_tag?: string;
  copyright?: string | null;
  publisher_name?: string | null;
};

function mapVersion(row: RawBible): BibleVersion {
  return {
    id: row.id,
    abbreviation: row.localized_abbreviation || row.abbreviation || String(row.id),
    title: row.localized_title || row.title || String(row.id),
    language: row.language_tag || 'en',
    copyright: row.copyright ?? null,
    publisher: row.publisher_name ?? null,
  };
}

async function fetchBiblesForLang(lang: string, key: string): Promise<BibleVersion[]> {
  try {
    const res = await fetch(`${API_BASE}/bibles?language_ranges[]=${encodeURIComponent(lang)}&page_size=50`, {
      headers: {'X-YVP-App-Key': key, Accept: 'application/json'},
      next: {revalidate: 86400},
    });
    if (res.status === 204 || !res.ok) return [];
    const json = (await res.json()) as {data?: RawBible[]};
    return (json.data ?? []).map(mapVersion);
  } catch {
    return [];
  }
}

export async function listBibleVersions(): Promise<{khmer: BibleVersion[]; english: BibleVersion[]}> {
  const key = appKey();
  if (!key) return {khmer: [], english: []};
  const [khmer, englishRaw] = await Promise.all([
    fetchBiblesForLang('km', key),
    fetchBiblesForLang('en', key),
  ]);
  const preferred = PREFERRED_ENGLISH_IDS
    .map(id => englishRaw.find(v => v.id === id))
    .filter((v): v is BibleVersion => Boolean(v));
  const english = preferred.length ? preferred : englishRaw.slice(0, 8);
  return {khmer, english};
}

export async function fetchBibleChapter(version: BibleVersion, bookId: string, chapter: number): Promise<BiblePassage | null> {
  const key = appKey();
  if (!key) return null;
  const reference = `${bookId.toUpperCase()}.${Math.max(1, Math.floor(chapter))}`;
  try {
    const [passageRes, metaRes] = await Promise.all([
      fetch(`${API_BASE}/bibles/${version.id}/passages/${encodeURIComponent(reference)}?format=html`, {
        headers: {'X-YVP-App-Key': key, Accept: 'application/json'},
        next: {revalidate: 3600},
      }),
      version.copyright
        ? Promise.resolve(null)
        : fetch(`${API_BASE}/bibles/${version.id}`, {
            headers: {'X-YVP-App-Key': key, Accept: 'application/json'},
            next: {revalidate: 86400},
          }),
    ]);
    if (!passageRes.ok) return null;
    const data = (await passageRes.json()) as {id?: string; content?: string; reference?: string};
    let enrichedVersion = version;
    if (metaRes?.ok) {
      const meta = (await metaRes.json()) as RawBible;
      enrichedVersion = {
        ...version,
        copyright: meta.copyright ?? version.copyright,
        publisher: meta.publisher_name ?? version.publisher,
      };
    }
    return {
      id: data.id || reference,
      reference: data.reference || reference,
      blocks: parseYouVersionHtml(data.content || ''),
      version: enrichedVersion,
    };
  } catch {
    return null;
  }
}
