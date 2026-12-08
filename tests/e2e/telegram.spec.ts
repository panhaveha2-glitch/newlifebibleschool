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

test('serves Telegram-compatible CSP headers, favicon, and keeps normal browser UX clean', async ({page, request}) => {
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const csp = res.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("frame-ancestors 'self' https://web.telegram.org https://*.telegram.org");
  expect(csp).toContain('https://telegram.org');
  expect(res.headers()['x-frame-options']).toBeUndefined();

  const fav = await request.get('/favicon.ico');
  expect(fav.status()).toBe(200);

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

test('auto-authenticates Telegram Mini App, renders non-blank dashboard and PDF reader with persistence, and supports sign-out/re-login', async ({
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

  // Verify Telegram Bot webhook HTTP method and secret enforcement
  const webhookGet = await page.request.get('/api/telegram/webhook');
  expect(webhookGet.status()).toBe(405);

  const webhookNoSecret = await page.request.post('/api/telegram/webhook', {
    data: {update_id: 1001},
  });
  expect(webhookNoSecret.status()).toBe(401);

  const webhookWrongSecret = await page.request.post('/api/telegram/webhook', {
    headers: {'X-Telegram-Bot-Api-Secret-Token': 'wrong_secret_value'},
    data: {update_id: 1001},
  });
  expect(webhookWrongSecret.status()).toBe(401);

  const webhookBadPayload = await page.request.post('/api/telegram/webhook', {
    headers: {'X-Telegram-Bot-Api-Secret-Token': 'test_local_playwright_webhook_secret_123456'},
    data: {not_an_update: true},
  });
  expect(webhookBadPayload.status()).toBe(400);

  // Verify Telegram Bot setup endpoint HTTP method and authentication enforcement
  const setupGet = await page.request.get('/api/telegram/setup');
  expect(setupGet.status()).toBe(405);

  const setupNoAuth = await page.request.post('/api/telegram/setup');
  expect(setupNoAuth.status()).toBe(401);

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
      window.addEventListener('DOMContentLoaded', () => {
        document.documentElement?.style.setProperty('--tg-viewport-stable-height', '0px');
      });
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
  const autoAuthResponse = page.waitForResponse(
    r => r.url().includes('/api/auth/telegram') && r.request().method() === 'POST' && r.status() === 200,
  );
  await page.goto('/');
  await autoAuthResponse;

  // Verify Telegram SDK init, dark Royal Navy chrome, safe areas, and automatic login upgraded bottom nav to Dashboard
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
  await expect(page.locator('.site-bottom-nav').getByRole('link', {name: 'Dashboard'})).toBeVisible();

  // Open Dashboard via mobile bottom nav -> verify non-blank student dashboard and bottom nav
  await page.locator('.site-bottom-nav').getByRole('link', {name: 'Dashboard'}).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();
  await expect(page.getByRole('heading', {name: /Welcome, Vanna Keo/})).toBeVisible();
  await expect(page.locator('.bottom-navigation')).toBeVisible();

  // Open PDF reader directly on mobile, resize viewport mid-render (canvas race guard), verify non-blank canvas + progress + bookmark
  await page.goto('/read/foundations-of-faith');
  await expect(page.getByRole('img', {name: 'Page 1 of 4'})).toBeVisible();
  const readerHeight = await page.locator('.reader').evaluate(node => node.getBoundingClientRect().height);
  expect(readerHeight).toBeGreaterThanOrEqual(700);
  await page.setViewportSize({width: 360, height: 740});
  await expect.poll(() =>
    page.locator('.pdf-paper canvas').evaluate((node: HTMLCanvasElement) => node.getContext('2d')?.getImageData(5, 5, 1, 1).data[3]),
  ).toBe(255);
  await expect(page.getByText('The document could not be loaded.')).toHaveCount(0);

  const saveProgress = page.waitForResponse(
    r => r.url().includes('/api/reading') && r.request().postData()?.includes('"page":2') === true && r.ok(),
  );
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(page.getByRole('img', {name: 'Page 2 of 4'})).toBeVisible();
  await saveProgress;
  await page.getByRole('button', {name: 'Bookmark this page'}).click();
  await expect(page.getByRole('button', {name: 'Remove bookmark'})).toBeVisible();

  // Verify persistence in My Library & Telegram connected badge in Profile
  await page.goto('/dashboard/library');
  await expect(page.getByRole('heading', {name: 'Bookmarks'})).toBeVisible();
  await expect(page.getByText('Page 2 of 4').first()).toBeVisible();

  await page.goto('/dashboard/profile');
  await expect(page.getByText(/Telegram account connected/)).toBeVisible();
  await expect(page.getByText(/@vanna_student/)).toBeVisible();

  // Trigger native Telegram BackButton from sub-route
  await expect.poll(() =>
    page.evaluate(() => (window as unknown as {__tgState: {backVisible: boolean}}).__tgState.backVisible),
  ).toBe(true);

  // Sign out -> stays signed out (auto-auth respects manual sign-out) -> one-tap re-login works with ?next preservation
  await page.getByRole('button', {name: 'Sign out'}).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/read/foundations-of-faith');
  await expect(page).toHaveURL(/\/login\?next=%2Fread%2Ffoundations-of-faith/);
  const tgBtn = page.getByRole('button', {name: /Continue as Vanna Keo/});
  await expect(tgBtn).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await tgBtn.click();
  await expect(page).toHaveURL(/\/read\/foundations-of-faith$/);
  await expect(page.getByRole('img', {name: 'Page 2 of 4'})).toBeVisible();
});
