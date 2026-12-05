import type {TelegramWebApp} from './types';

const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SESSION_KEY = 'nlbs_tg_env';

export function hasTelegramHashParams(hash: string): boolean {
  if (!hash || hash.length < 2) return false;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  if (params.get('tgWebAppData')) return true;
  const platform = params.get('tgWebAppPlatform');
  return Boolean(platform && platform !== 'unknown');
}

export function shouldLoadTelegramSdk(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Telegram?.WebApp) return true;
  const w = window as unknown as Record<string, unknown>;
  if (w.TelegramWebviewProxy || w.TelegramWebview || w.TelegramGameProxy) return true;
  if (hasTelegramHashParams(window.location.hash)) return true;
  if (readRememberedTelegramSession()) return true;
  try {
    if (window.sessionStorage.getItem('__telegram__initParams')) return true;
  } catch {
    // Ignore restricted sessionStorage.
  }
  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }
  return false;
}

export function detectTelegramWebApp(
  tg?: TelegramWebApp | null,
  hash = '',
  remembered = false,
): boolean {
  if (tg) {
    if (typeof tg.initData === 'string' && tg.initData.trim().length > 0) return true;
    if (tg.initDataUnsafe?.user?.id) return true;
    if (typeof tg.platform === 'string' && tg.platform.length > 0 && tg.platform !== 'unknown') return true;
  }
  if (hasTelegramHashParams(hash)) return true;
  return remembered;
}

export function rememberTelegramSession(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Storage may be restricted in hardened browser contexts.
  }
}

export function readRememberedTelegramSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function resolveStartParamPath(startParam?: string | null): string | null {
  if (!startParam) return null;
  const value = startParam.trim();
  if (!value || value.length > 128) return null;
  if (value === 'library') return '/library';
  if (value === 'bible') return '/bible';
  if (value === 'bible_old') return '/bible?testament=old';
  if (value === 'bible_new') return '/bible?testament=new';
  if (value === 'dashboard') return '/dashboard';
  if (value === 'login') return '/login';
  if (value.startsWith('book_')) {
    const slug = value.slice(5);
    if (SAFE_SLUG.test(slug)) return '/books/' + slug;
  }
  if (value.startsWith('read_')) {
    const slug = value.slice(5);
    if (SAFE_SLUG.test(slug)) return '/read/' + slug;
  }
  return null;
}

export function resolveBackTarget(pathname: string): string | null {
  if (!pathname || pathname === '/' || pathname === '/dashboard' || pathname === '/admin' || pathname === '/teacher') {
    return null;
  }
  const readMatch = /^\/read\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(pathname);
  if (readMatch) return '/books/' + readMatch[1];
  if (pathname.startsWith('/books/')) return '/library';
  if (pathname.startsWith('/dashboard/')) return '/dashboard';
  if (pathname.startsWith('/admin/')) return '/admin';
  return '/';
}

export function formatTelegramDisplayName(user: {
  first_name: string;
  last_name?: string;
  username?: string;
}): string {
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  if (full) return full.slice(0, 120);
  if (user.username) return ('@' + user.username).slice(0, 120);
  return 'Telegram Student';
}
