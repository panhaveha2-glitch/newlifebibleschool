'use client';

import {usePathname, useRouter} from 'next/navigation';
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  detectTelegramWebApp,
  readRememberedTelegramSession,
  rememberTelegramSession,
  resolveBackTarget,
  resolveStartParamPath,
  shouldLoadTelegramSdk,
} from '@/lib/telegram/client';
import type {TelegramUser, TelegramWebApp} from '@/lib/telegram/types';
import {safeNextPath} from '@/lib/validation/security';

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'error';
export type TelegramAuthStatus = 'idle' | 'authenticating' | 'authenticated' | 'error';

export type TelegramContextValue = {
  ready: boolean;
  isTelegram: boolean;
  platform: string;
  colorScheme: 'light' | 'dark' | null;
  initData: string;
  user: TelegramUser | null;
  authStatus: TelegramAuthStatus;
  authError: string | null;
  haptic: (style?: HapticStyle) => void;
  openExternal: (url: string) => void;
};

const defaultContext: TelegramContextValue = {
  ready: true,
  isTelegram: false,
  platform: 'web-browser',
  colorScheme: null,
  initData: '',
  user: null,
  authStatus: 'idle',
  authError: null,
  haptic: () => {},
  openExternal: url => {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
  },
};

const TelegramContext = createContext<TelegramContextValue>(defaultContext);
const TELEGRAM_SDK_SRC = 'https://telegram.org/js/telegram-web-app.js';
export const TELEGRAM_SIGNED_OUT_KEY = 'nlbs_tg_signed_out';

export function useTelegram(): TelegramContextValue {
  return useContext(TelegramContext);
}

function hasCookie(name: string): boolean {
  return typeof document !== 'undefined' && document.cookie.split(';').some(part => part.trim().startsWith(name + '='));
}

function isFramedWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function clientCookieSuffix(): string {
  if (typeof location === 'undefined' || location.protocol !== 'https:') {
    return '; Path=/; Max-Age=31536000; SameSite=Lax';
  }
  return isFramedWindow()
    ? '; Path=/; Max-Age=31536000; SameSite=None; Secure; Partitioned'
    : '; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
}

function isSafeHexColor(value?: string): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

function applyTelegramChrome(tg: TelegramWebApp): void {
  const root = document.documentElement;
  const dark =
    root.dataset.theme === 'dark' ||
    (!root.dataset.theme && tg.colorScheme === 'dark');

  try {
    tg.setHeaderColor?.(dark ? '#0a1430' : '#010f36');
    tg.setBackgroundColor?.(dark ? '#050b1d' : '#f8f9fc');
    tg.setBottomBarColor?.(dark ? '#0a1430' : '#ffffff');
  } catch {
    // Older Telegram clients ignore unsupported color setters.
  }
}

function applyTelegramThemeVars(tg: TelegramWebApp): void {
  const root = document.documentElement;
  const params = tg.themeParams ?? {};
  const mapping: Record<string, string | undefined> = {
    '--tg-bg-color': params.bg_color,
    '--tg-secondary-bg-color': params.secondary_bg_color,
    '--tg-section-bg-color': params.section_bg_color,
    '--tg-text-color': params.text_color,
    '--tg-hint-color': params.hint_color,
    '--tg-link-color': params.link_color,
    '--tg-button-color': params.button_color,
    '--tg-button-text-color': params.button_text_color,
    '--tg-header-bg-color': params.header_bg_color,
    '--tg-accent-text-color': params.accent_text_color,
    '--tg-destructive-text-color': params.destructive_text_color,
    '--tg-section-separator-color': params.section_separator_color,
  };
  for (const [cssVar, value] of Object.entries(mapping)) {
    if (isSafeHexColor(value)) root.style.setProperty(cssVar, value);
    else root.style.removeProperty(cssVar);
  }
  if (!hasCookie('nlbs_theme') && (tg.colorScheme === 'dark' || tg.colorScheme === 'light')) {
    root.dataset.theme = tg.colorScheme;
  }
  applyTelegramChrome(tg);
}

function applyTelegramViewport(tg: TelegramWebApp): void {
  const root = document.documentElement;
  // Never write a collapsed 0px height; only apply valid expanded viewport heights.
  if (typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight >= 320) {
    root.style.setProperty('--tg-viewport-stable-height', `${Math.round(tg.viewportStableHeight)}px`);
  }
  const safe = tg.safeAreaInset;
  if (safe) {
    root.style.setProperty('--tg-safe-top', `${Math.max(0, Math.round(safe.top || 0))}px`);
    root.style.setProperty('--tg-safe-bottom', `${Math.max(0, Math.round(safe.bottom || 0))}px`);
    root.style.setProperty('--tg-safe-left', `${Math.max(0, Math.round(safe.left || 0))}px`);
    root.style.setProperty('--tg-safe-right', `${Math.max(0, Math.round(safe.right || 0))}px`);
  }
  const contentSafe = tg.contentSafeAreaInset;
  if (contentSafe) {
    root.style.setProperty('--tg-content-safe-top', `${Math.max(0, Math.round(contentSafe.top || 0))}px`);
    root.style.setProperty('--tg-content-safe-bottom', `${Math.max(0, Math.round(contentSafe.bottom || 0))}px`);
  }
}

export function TelegramProvider({
  initialAuthenticated = false,
  children,
}: {
  initialAuthenticated?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<{
    ready: boolean;
    isTelegram: boolean;
    platform: string;
    colorScheme: 'light' | 'dark' | null;
    initData: string;
    user: TelegramUser | null;
    authStatus: TelegramAuthStatus;
    authError: string | null;
  }>({
    ready: true,
    isTelegram: false,
    platform: 'web-browser',
    colorScheme: null,
    initData: '',
    user: null,
    authStatus: initialAuthenticated ? 'authenticated' : 'idle',
    authError: null,
  });

  const initializedRef = useRef(false);
  const startHandledRef = useRef(false);
  const localeSyncedRef = useRef(false);
  const autoAuthAttemptedRef = useRef(false);
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const syncTelegram = useCallback(() => {
    if (typeof window === 'undefined') return;
    const tg = window.Telegram?.WebApp;
    const active = detectTelegramWebApp(tg, window.location.hash, readRememberedTelegramSession());

    // Never trigger state updates in normal browsers so hydration stays zero-overhead.
    if (!active || !tg) return;

    rememberTelegramSession(true);
    const root = document.documentElement;
    root.dataset.telegram = 'true';
    root.dataset.tgPlatform = tg.platform || 'telegram';

    if (!initializedRef.current) {
      initializedRef.current = true;
      try {
        tg.ready();
        tg.expand();
      } catch {
        // Ignore if client shim omits ready/expand.
      }
    }

    applyTelegramThemeVars(tg);
    applyTelegramViewport(tg);

    if (!localeSyncedRef.current) {
      localeSyncedRef.current = true;
      const lang = tg.initDataUnsafe?.user?.language_code?.toLowerCase() ?? '';
      if (!hasCookie('nlbs_locale') && lang.startsWith('km') && root.lang !== 'km') {
        document.cookie = 'nlbs_locale=km' + clientCookieSuffix();
        router.refresh();
      }
    }

    if (!startHandledRef.current) {
      startHandledRef.current = true;
      const target = resolveStartParamPath(tg.initDataUnsafe?.start_param);
      if (target && pathnameRef.current === '/') {
        router.replace(target);
      }
    }

    setState(prev => ({
      ...prev,
      ready: true,
      isTelegram: true,
      platform: tg.platform || 'telegram',
      colorScheme: tg.colorScheme === 'dark' ? 'dark' : 'light',
      initData: tg.initData || '',
      user: tg.initDataUnsafe?.user ?? null,
    }));
  }, [router]);

  useEffect(() => {
    if (!shouldLoadTelegramSdk()) return;

    if (window.Telegram?.WebApp) {
      const frame = window.requestAnimationFrame(syncTelegram);
      return () => window.cancelAnimationFrame(frame);
    }

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TELEGRAM_SDK_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', syncTelegram);
      return () => existing.removeEventListener('load', syncTelegram);
    }

    const script = document.createElement('script');
    script.src = TELEGRAM_SDK_SRC;
    script.async = true;
    script.addEventListener('load', syncTelegram);
    document.head.appendChild(script);
    return () => script.removeEventListener('load', syncTelegram);
  }, [syncTelegram]);

  // Secure automatic Telegram authentication on Mini App launch when unauthenticated.
  useEffect(() => {
    if (!state.isTelegram || !state.initData || initialAuthenticated || autoAuthAttemptedRef.current) {
      return;
    }
    try {
      if (window.sessionStorage.getItem(TELEGRAM_SIGNED_OUT_KEY) === '1') return;
    } catch {
      // Ignore storage access restrictions.
    }

    let cancelled = false;

    const runAutoAuth = async () => {
      if (cancelled || autoAuthAttemptedRef.current) return;
      autoAuthAttemptedRef.current = true;
      setState(prev => ({...prev, authStatus: 'authenticating', authError: null}));
      try {
        const params = new URLSearchParams(window.location.search);
        const requestedNext = safeNextPath(params.get('next')) ?? undefined;
        const headers: Record<string, string> = {'Content-Type': 'application/json'};
        if (isFramedWindow()) headers['X-NLBS-Embedded'] = '1';

        const response = await fetch('/api/auth/telegram', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            mode: 'login',
            initData: state.initData,
            ...(requestedNext ? {next: requestedNext} : {}),
          }),
        });
        const result = (await response.json().catch(() => ({}))) as {path?: string; code?: string};
        if (cancelled) return;

        if (response.ok && result.path) {
          setState(prev => ({...prev, authStatus: 'authenticated', authError: null}));
          if (pathnameRef.current === '/login') {
            window.location.assign(new URL(requestedNext ?? result.path, window.location.origin).href);
          } else {
            router.refresh();
          }
          return;
        }
        setState(prev => ({...prev, authStatus: 'error', authError: result.code || 'failed'}));
      } catch {
        if (!cancelled) {
          setState(prev => ({...prev, authStatus: 'error', authError: 'failed'}));
        }
      }
    };

    const timer = window.setTimeout(() => {
      void runAutoAuth();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [initialAuthenticated, router, state.initData, state.isTelegram]);

  useEffect(() => {
    if (!state.isTelegram) return;
    const tg = window.Telegram?.WebApp;
    if (!tg) return;

    const onTheme = () => {
      applyTelegramThemeVars(tg);
      setState(prev =>
        prev.isTelegram ? {...prev, colorScheme: tg.colorScheme === 'dark' ? 'dark' : 'light'} : prev,
      );
    };
    const onViewport = () => applyTelegramViewport(tg);

    tg.onEvent?.('themeChanged', onTheme);
    tg.onEvent?.('viewportChanged', onViewport);
    tg.onEvent?.('safeAreaChanged', onViewport);
    tg.onEvent?.('contentSafeAreaChanged', onViewport);

    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.telegram === 'true') applyTelegramChrome(tg);
    });
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});

    return () => {
      tg.offEvent?.('themeChanged', onTheme);
      tg.offEvent?.('viewportChanged', onViewport);
      tg.offEvent?.('safeAreaChanged', onViewport);
      tg.offEvent?.('contentSafeAreaChanged', onViewport);
      observer.disconnect();
    };
  }, [state.isTelegram]);

  useEffect(() => {
    if (!state.isTelegram) return;
    const tg = window.Telegram?.WebApp;
    const back = tg?.BackButton;
    if (!back) return;

    const fallback = resolveBackTarget(pathname);
    if (!fallback) {
      back.hide();
      return;
    }

    const handleBack = () => {
      try {
        tg.HapticFeedback?.impactOccurred('light');
      } catch {
        // Haptics are optional on desktop/web clients.
      }
      if (pathname.startsWith('/read/') || window.history.length <= 1) {
        router.push(fallback);
      } else {
        router.back();
      }
    };

    back.onClick(handleBack);
    back.show();

    return () => {
      back.offClick(handleBack);
    };
  }, [pathname, router, state.isTelegram]);

  const haptic = useCallback((style: HapticStyle = 'light') => {
    const hf = typeof window !== 'undefined' ? window.Telegram?.WebApp?.HapticFeedback : undefined;
    if (!hf) return;
    try {
      if (style === 'selection') hf.selectionChanged();
      else if (style === 'success' || style === 'error') hf.notificationOccurred(style);
      else hf.impactOccurred(style);
    } catch {
      // Optional native haptics.
    }
  }, []);

  const openExternal = useCallback(
    (url: string) => {
      const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
      if (state.isTelegram && tg?.openLink) {
        try {
          tg.openLink(url);
          return;
        } catch {
          // Fall back to standard browser open.
        }
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    [state.isTelegram],
  );

  const value = useMemo<TelegramContextValue>(
    () => ({
      ...state,
      haptic,
      openExternal,
    }),
    [state, haptic, openExternal],
  );

  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>;
}
