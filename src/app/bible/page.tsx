import Link from 'next/link';
import {getLocale, getTranslations} from 'next-intl/server';
import {BookOpen, ChevronLeft, ChevronRight, ExternalLink, LibraryBig} from 'lucide-react';
import {SiteFooter, SiteHeader} from '@/components/layout/site';
import {ExternalLinkAnchor} from '@/components/telegram/external-link';
import {Button} from '@/components/ui/button';
import {BIBLE_BOOKS, findBibleBook, khmerBibleComUrl, type Testament} from '@/lib/bible-books';
import {bibleApiConfigured, fetchBibleChapter, listBibleVersions} from '@/lib/bible';

export const metadata = {title: 'Bible'};

export default async function BiblePage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const [t, locale, query] = await Promise.all([getTranslations(), getLocale(), searchParams]);
  const param = (key: string) => (typeof query[key] === 'string' ? query[key] : '');

  const requestedBook = findBibleBook(param('book'));
  const testament: Testament = requestedBook
    ? requestedBook.testament
    : param('testament') === 'new'
      ? 'new'
      : 'old';
  const testamentBooks = BIBLE_BOOKS.filter(b => b.testament === testament);
  const currentBook = requestedBook ?? testamentBooks[0];
  const parsedChapter = Number.parseInt(param('chapter') || '1', 10);
  const chapter = Number.isFinite(parsedChapter)
    ? Math.min(currentBook.chapters, Math.max(1, parsedChapter))
    : 1;

  const versions = await listBibleVersions();
  const allVersions = [...versions.khmer, ...versions.english];
  const requestedVersionId = Number.parseInt(param('version') || '', 10);
  const activeVersion =
    allVersions.find(v => v.id === requestedVersionId) ??
    (locale === 'km' && versions.khmer[0] ? versions.khmer[0] : undefined) ??
    allVersions[0];

  const passage = activeVersion ? await fetchBibleChapter(activeVersion, currentBook.id, chapter) : null;
  const khmerUrl = khmerBibleComUrl(currentBook.id, chapter);

  const bookIndex = BIBLE_BOOKS.findIndex(b => b.id === currentBook.id);
  const prevTarget =
    chapter > 1
      ? {book: currentBook, chapter: chapter - 1}
      : bookIndex > 0
        ? {book: BIBLE_BOOKS[bookIndex - 1], chapter: BIBLE_BOOKS[bookIndex - 1].chapters}
        : null;
  const nextTarget =
    chapter < currentBook.chapters
      ? {book: currentBook, chapter: chapter + 1}
      : bookIndex < BIBLE_BOOKS.length - 1
        ? {book: BIBLE_BOOKS[bookIndex + 1], chapter: 1}
        : null;

  const bibleHref = (opts: {testament?: Testament; book?: string; chapter?: number; version?: number}) => {
    const p = new URLSearchParams();
    p.set('testament', opts.testament ?? testament);
    if (opts.book) p.set('book', opts.book);
    if (opts.chapter) p.set('chapter', String(opts.chapter));
    const ver = opts.version ?? activeVersion?.id;
    if (ver) p.set('version', String(ver));
    return '/bible?' + p.toString();
  };

  const bookTitle = (b: typeof currentBook) => (locale === 'km' ? b.km : b.en);
  const altTitle = (b: typeof currentBook) => (locale === 'km' ? b.en : b.km);

  return (
    <>
      <SiteHeader section="bible" />
      <main id="main">
        <div className="page-banner">
          <div className="container">
            <h1>{t('bibleTitle')}</h1>
            <p>{t('bibleCopy')}</p>
            <div className="bible-testament-tabs" role="tablist" aria-label={t('bibleTitle')}>
              <Button asChild variant={testament === 'old' ? 'primary' : 'outline'}>
                <Link href={bibleHref({testament: 'old', book: 'GEN', chapter: 1})}>
                  {t('oldTestament')} (39)
                </Link>
              </Button>
              <Button asChild variant={testament === 'new' ? 'primary' : 'outline'}>
                <Link href={bibleHref({testament: 'new', book: 'MAT', chapter: 1})}>
                  {t('newTestament')} (27)
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href={`/library?category=${testament === 'old' ? 'old-testament' : 'new-testament'}`}>
                  <LibraryBig size={16} />
                  {t('studyBooks')}
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <div className="container content-section bible-layout">
          <aside className="panel bible-sidebar" aria-label={t('bibleBooks')}>
            <h2>{testament === 'old' ? t('oldTestament') : t('newTestament')}</h2>
            <div className="bible-book-list">
              {testamentBooks.map(book => (
                <Link
                  key={book.id}
                  href={bibleHref({testament: book.testament, book: book.id, chapter: 1})}
                  className={book.id === currentBook.id ? 'bible-book-link is-active' : 'bible-book-link'}
                  aria-current={book.id === currentBook.id ? 'page' : undefined}
                >
                  <span>{bookTitle(book)}</span>
                  <small lang={locale === 'km' ? 'en' : 'km'}>{altTitle(book)}</small>
                </Link>
              ))}
            </div>
          </aside>

          <section className="bible-reader-column">
            <div className="panel bible-header-panel">
              <div className="split-heading bible-title-row">
                <div>
                  <h2>
                    {bookTitle(currentBook)} {chapter}
                  </h2>
                  <p className="muted" lang={locale === 'km' ? 'en' : 'km'}>
                    {altTitle(currentBook)} {chapter}
                  </p>
                </div>
                <div className="button-row">
                  <Button asChild variant="gold" size="small">
                    <ExternalLinkAnchor href={khmerUrl}>
                      <BookOpen size={16} />
                      {t('readKhmerBibleCom')}
                      <ExternalLink size={14} />
                    </ExternalLinkAnchor>
                  </Button>
                </div>
              </div>

              {!versions.khmer.length && (
                <p className="muted bible-khmer-note">{t('khmerApiNote')}</p>
              )}

              {allVersions.length > 1 && (
                <div className="bible-versions" aria-label={t('bibleVersion')}>
                  <span className="muted">{t('bibleVersion')}:</span>
                  {allVersions.map(v => (
                    <Button
                      key={v.id}
                      asChild
                      size="small"
                      variant={activeVersion?.id === v.id ? 'primary' : 'outline'}
                    >
                      <Link href={bibleHref({book: currentBook.id, chapter, version: v.id})}>
                        {v.abbreviation}
                      </Link>
                    </Button>
                  ))}
                </div>
              )}

              <details className="bible-chapters-box" open={currentBook.chapters <= 30}>
                <summary>
                  {t('chapters')} ({chapter} / {currentBook.chapters})
                </summary>
                <div className="bible-chapter-grid">
                  {Array.from({length: currentBook.chapters}, (_, i) => i + 1).map(num => (
                    <Link
                      key={num}
                      href={bibleHref({book: currentBook.id, chapter: num})}
                      className={num === chapter ? 'bible-chapter-pill is-active' : 'bible-chapter-pill'}
                      aria-current={num === chapter ? 'page' : undefined}
                    >
                      {num}
                    </Link>
                  ))}
                </div>
              </details>
            </div>

            <article className="panel bible-passage-panel">
              {passage && passage.blocks.length > 0 ? (
                <>
                  <header className="bible-passage-meta">
                    <strong>{passage.reference}</strong>
                    <span className="status-chip">{passage.version.abbreviation}</span>
                  </header>
                  <div className="bible-passage-body" lang={passage.version.language}>
                    {passage.blocks.map((block, bi) => {
                      const content = block.parts.map((part, pi) => {
                        if (part.type === 'verse') {
                          return (
                            <sup key={pi} className="bible-verse-num">
                              {part.value}
                            </sup>
                          );
                        }
                        if (part.type === 'lord') {
                          return (
                            <span key={pi} className="bible-lord">
                              {part.value}
                            </span>
                          );
                        }
                        return <span key={pi}>{part.value}</span>;
                      });
                      if (block.kind === 'heading') {
                        return (
                          <h3 key={bi} className="bible-subheading">
                            {content}
                          </h3>
                        );
                      }
                      if (block.kind === 'poetry' || block.kind === 'poetry-indent') {
                        return (
                          <p key={bi} className={block.kind === 'poetry-indent' ? 'bible-poetry bible-poetry-indent' : 'bible-poetry'}>
                            {content}
                          </p>
                        );
                      }
                      return <p key={bi}>{content}</p>;
                    })}
                  </div>
                  <footer className="bible-attribution">
                    <p>
                      <strong>{passage.version.title}</strong>
                      {passage.version.publisher ? ` · ${passage.version.publisher}` : ''}
                    </p>
                    {passage.version.copyright && <p className="preserve-lines">{passage.version.copyright}</p>}
                    <p>
                      <ExternalLinkAnchor href={khmerUrl}>
                        {t('poweredByYouVersion')} · Bible.com (គខប) ↗
                      </ExternalLinkAnchor>
                    </p>
                  </footer>
                </>
              ) : (
                <div className="empty">
                  <BookOpen size={32} />
                  <p>{t(bibleApiConfigured() ? 'bibleLoadError' : 'bibleKeyMissing')}</p>
                  <Button asChild variant="gold">
                    <ExternalLinkAnchor href={khmerUrl}>
                      {t('readKhmerBibleCom')}
                      <ExternalLink size={15} />
                    </ExternalLinkAnchor>
                  </Button>
                </div>
              )}

              <nav className="bible-chapter-nav" aria-label={t('chapters')}>
                {prevTarget ? (
                  <Button asChild variant="outline">
                    <Link href={bibleHref({testament: prevTarget.book.testament, book: prevTarget.book.id, chapter: prevTarget.chapter})}>
                      <ChevronLeft size={17} />
                      {bookTitle(prevTarget.book)} {prevTarget.chapter}
                    </Link>
                  </Button>
                ) : <span />}
                {nextTarget && (
                  <Button asChild variant="outline">
                    <Link href={bibleHref({testament: nextTarget.book.testament, book: nextTarget.book.id, chapter: nextTarget.chapter})}>
                      {bookTitle(nextTarget.book)} {nextTarget.chapter}
                      <ChevronRight size={17} />
                    </Link>
                  </Button>
                )}
              </nav>
            </article>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
