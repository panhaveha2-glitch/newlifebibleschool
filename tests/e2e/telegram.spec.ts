import {createHmac} from 'node:crypto';
import {expect,test} from '@playwright/test';

const TEST_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '000000:TEST_LOCAL_PLAYWRIGHT_TOKEN_DO_NOT_USE';

function buildSignedInitData(
  user: {id: number; first_name: string; last_name?: string; username?: string; language_code?: string},
  extra: Record<string, string> = {},
  botToken = TEST_BOT_TOKEN,
): string {
  const entries: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    user: JSON.stringify(user),
    ...extra,
  };
  const dataCheck = Object.entries(entries)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secret).update(dataCheck).digest('hex');
  return new URLSearchParams({...entries, hash}).toString();
}

test('serves Telegram-compatible CSP headers and keeps normal browser UX clean', async ({page, request}) => {
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const csp = res.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("frame-ancestors 'self' https://web.telegram.org https://*.telegram.org");
  expect(csp).toContain('https://telegram.org');
  expect(res.headers()['x-frame-options']).toBeUndefined();

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-telegram', 'true');
  const bottomNav = page.locator('.site-bottom-nav');
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole('link')).toHaveCount(4);

  // Navigate to Online Bible via mobile bottom nav and check both English and Khmer layouts
  await bottomNav.getByRole('link', {name: 'Bible'}).click();
  await expect(page).toHaveURL(/\/bible/);
  await expect(page.getByRole('heading', {name: 'Holy Bible'})).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('link', {name: /New Testament/}).click();
  await expect(page).toHaveURL(/testament=new/);
  await expect(page.getByRole('heading', {name: /Matthew 1/})).toBeVisible();

  // Switch to Khmer on mobile Bible page and verify zero horizontal overflow
  await page.getByRole('button', {name: /Language/}).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  await expect(page.getByRole('heading', {name: /ព្រះគម្ពីរបរិសុទ្ធ/})).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Login page in normal browser must NOT show the Telegram Mini App button
  await page.goto('/login');
  await expect(page.locator('.telegram-auth-box')).toHaveCount(0);
});

test('integrates Telegram Mini App SDK, theme, safe areas, native BackButton, auth, and PDF reading', async ({
  page,
  baseURL,
}) => {
  test.skip(!!process.env.NLBS_BASE_URL, 'Uses local test TELEGRAM_BOT_TOKEN configured in Playwright webServer.');

  const tgUser = {
    id: 777123456,
    first_name: 'Vanna',
    last_name: 'Keo',
    username: 'vanna_student',
    language_code: 'en',
  };
  const signedInitData = buildSignedInitData(tgUser);

  // Reject forged initData and cross-origin requests server-side
  const forged = await page.request.post('/api/auth/telegram', {
    headers: {Origin: baseURL!},
    data: {initData: signedInitData.replace('Vanna', 'Hacker'), mode: 'login'},
  });
  expect(forged.status()).toBe(401);

  const crossOrigin = await page.request.post('/api/auth/telegram', {
    headers: {Origin: 'https://evil.example'},
    data: {initData: signedInitData, mode: 'login'},
  });
  expect(crossOrigin.status()).toBe(403);

  // Stub official Telegram SDK script and inject realistic Telegram WebApp runtime
  await page.route('https://telegram.org/js/telegram-web-app.js', route =>
    route.fulfill({status: 200, contentType: 'application/javascript', body: ''}),
  );

  await page.addInitScript(
    ({initData, user}) => {
      const state = {
        readyCalled: false,
        expandCalled: false,
        backVisible: false,
        headerColor: '',
        bgColor: '',
        backHandlers: [] as Array<() => void>,
        haptics: [] as string[],
      };
      (window as unknown as Record<string, unknown>).__tgState = state;
      window.Telegram = {
        WebApp: {
          initData,
          initDataUnsafe: {user},
          version: '9.6',
          platform: 'ios',
          colorScheme: 'dark',
          themeParams: {
            bg_color: '#17212b',
            secondary_bg_color: '#0e1621',
            header_bg_color: '#17212b',
            text_color: '#f5f5f5',
          },
          isExpanded: false,
          viewportHeight: 812,
          viewportStableHeight: 812,
          safeAreaInset: {top: 24, bottom: 20, left: 0, right: 0},
          contentSafeAreaInset: {top: 12, bottom: 0, left: 0, right: 0},
          BackButton: {
            get isVisible() {
              return state.backVisible;
            },
            show() {
              state.backVisible = true;
            },
            hide() {
              state.backVisible = false;
            },
            onClick(cb: () => void) {
              state.backHandlers.push(cb);
            },
            offClick(cb: () => void) {
              state.backHandlers = state.backHandlers.filter(fn => fn !== cb);
            },
          },
          HapticFeedback: {
            impactOccurred(style: string) {
              state.haptics.push(style);
            },
            notificationOccurred(type: string) {
              state.haptics.push(type);
            },
            selectionChanged() {
              state.haptics.push('selection');
            },
          },
          setHeaderColor(color: string) {
            state.headerColor = color;
          },
          setBackgroundColor(color: string) {
            state.bgColor = color;
          },
          setBottomBarColor() {},
          onEvent() {},
          offEvent() {},
          openLink() {},
          ready() {
            state.readyCalled = true;
          },
          expand() {
            state.expandCalled = true;
          },
          close() {},
        },
      };
    },
    {initData: signedInitData, user: tgUser},
  );

  await page.setViewportSize({width: 390, height: 812});
  await page.goto('/');

  // Verify Telegram environment detection, ready(), expand(), dark theme sync, safe area CSS vars, and BackButton hidden on root
  await expect(page.locator('html')).toHaveAttribute('data-telegram', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const homeTg = await page.evaluate(() => {
    const s = (window as unknown as {__tgState: {readyCalled: boolean; expandCalled: boolean; backVisible: boolean; headerColor: string}}).__tgState;
    return {
      ...s,
      safeTop: document.documentElement.style.getPropertyValue('--tg-safe-top'),
      safeBottom: document.documentElement.style.getPropertyValue('--tg-safe-bottom'),
    };
  });
  expect(homeTg.readyCalled).toBe(true);
  expect(homeTg.expandCalled).toBe(true);
  expect(homeTg.backVisible).toBe(false);
  expect(homeTg.safeTop).toBe('24px');
  expect(homeTg.safeBottom).toBe('20px');
  expect(homeTg.headerColor).toBe('#0a1430');

  // Navigate to login and verify BackButton is shown + one-tap Telegram auth button works
  await page.goto('/login?next=%2Fread%2Ffoundations-of-faith');
  await expect.poll(() =>
    page.evaluate(() => (window as unknown as {__tgState: {backVisible: boolean}}).__tgState.backVisible),
  ).toBe(true);

  const tgBtn = page.getByRole('button', {name: /Continue as Vanna Keo/});
  await expect(tgBtn).toBeVisible();
  await tgBtn.click();

  // Verified server-side initData signs the student in and opens the PDF reader directly
  await expect(page).toHaveURL(/\/read\/foundations-of-faith$/);
  await expect(page.getByRole('img', {name: 'Page 1 of 4'})).toBeVisible();
  await expect.poll(() =>
    page.locator('.pdf-paper canvas').evaluate((node: HTMLCanvasElement) => node.getContext('2d')?.getImageData(5, 5, 1, 1).data[3]),
  ).toBe(255);

  // Trigger native Telegram BackButton from PDF reader -> returns cleanly to book detail page
  await page.evaluate(() => {
    const handlers = (window as unknown as {__tgState: {backHandlers: Array<() => void>}}).__tgState.backHandlers;
    handlers[handlers.length - 1]?.();
  });
  await expect(page).toHaveURL(/\/books\/foundations-of-faith$/);

  // Verify Telegram connected badge in student profile
  await page.goto('/dashboard/profile');
  await expect(page.getByText(/Telegram account connected/)).toBeVisible();
  await expect(page.getByText(/@vanna_student/)).toBeVisible();
});
