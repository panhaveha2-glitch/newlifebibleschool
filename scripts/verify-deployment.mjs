import {createClient} from '@supabase/supabase-js';

function parseArgs(argv) {
  const options = {url: null, envCheck: false, supabase: false};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) options.url = argv[++i].replace(/\/$/, '');
    else if (arg === '--env-check') options.envCheck = true;
    else if (arg === '--supabase') options.supabase = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node [--env-file=.env.production.local] scripts/verify-deployment.mjs [options]

Options:
  --env-check        Validate required production environment variables
  --supabase         Verify Supabase tables, categories, private Storage buckets, and admin counts
  --url <origin>     Run live HTTP security and bilingual smoke checks against a deployed URL
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!options.url && !options.envCheck && !options.supabase) {
    options.envCheck = true;
  }
  return options;
}

const failures = [];
function pass(label, detail = '') {
  console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
}
function fail(label, detail = '') {
  console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  failures.push(`${label}: ${detail}`);
}

function checkEnv() {
  console.log('\n1. Environment Configuration Checks');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const srv = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim();
  const origin = process.env.APP_ORIGIN?.trim();
  const demo = process.env.NLBS_DEMO?.trim();

  if (!url) fail('NEXT_PUBLIC_SUPABASE_URL', 'Missing');
  else {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
        fail('NEXT_PUBLIC_SUPABASE_URL', 'Production URL must use https://');
      } else {
        pass('NEXT_PUBLIC_SUPABASE_URL', parsed.origin);
      }
    } catch {
      fail('NEXT_PUBLIC_SUPABASE_URL', 'Invalid URL');
    }
  }

  if (!pub) fail('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'Missing');
  else if (pub.startsWith('sb_secret_')) fail('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'Contains a secret key! Never expose secret keys in NEXT_PUBLIC_*');
  else pass('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'Present');

  if (!srv) fail('SUPABASE_SERVICE_ROLE_KEY', 'Missing');
  else if (srv === pub) fail('SUPABASE_SERVICE_ROLE_KEY', 'Must not equal the publishable key');
  else pass('SUPABASE_SERVICE_ROLE_KEY', srv.startsWith('sb_secret_') ? 'Present (sb_secret_* format)' : 'Present (JWT format)');

  if (!origin) fail('APP_ORIGIN', 'Missing (required for strict production origin validation and invite links)');
  else {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
        fail('APP_ORIGIN', 'Must use https:// in production');
      } else {
        pass('APP_ORIGIN', parsed.origin);
      }
    } catch {
      fail('APP_ORIGIN', 'Invalid URL');
    }
  }

  if (demo === '1') fail('NLBS_DEMO', 'Must NOT be enabled in production');
  else pass('NLBS_DEMO', 'Disabled');
}

async function checkSupabase() {
  console.log('\n2. Supabase Database & Storage Security Checks');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const srv = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !srv) {
    fail('Supabase credentials', 'Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
    return;
  }
  const db = createClient(url, srv, {auth: {persistSession: false, autoRefreshToken: false}});

  const {data: buckets, error: bucketError} = await db.storage.listBuckets();
  if (bucketError) {
    fail('Storage buckets', bucketError.message);
  } else {
    for (const id of ['book-documents', 'book-covers']) {
      const bucket = buckets.find(b => b.id === id);
      if (!bucket) fail(`Bucket ${id}`, 'Not found (run migrations)');
      else if (bucket.public) fail(`Bucket ${id}`, 'Bucket is PUBLIC! Must be private.');
      else pass(`Bucket ${id}`, `Private (limit ${bucket.file_size_limit ?? 'default'} bytes)`);
    }
  }

  const [cats, books, published, profiles, admins, settings] = await Promise.all([
    db.from('categories').select('*', {count: 'exact', head: true}),
    db.from('books').select('*', {count: 'exact', head: true}),
    db.from('books').select('*', {count: 'exact', head: true}).eq('status', 'published'),
    db.from('profiles').select('*', {count: 'exact', head: true}),
    db.from('profiles').select('*', {count: 'exact', head: true}).eq('role', 'admin').eq('suspended', false),
    db.from('platform_settings').select('key'),
  ]);

  if (cats.error) fail('Table public.categories', cats.error.message);
  else if ((cats.count ?? 0) < 1) fail('Seeded categories', 'No categories found (run migration 20261204000001_categories.sql)');
  else pass('Seeded categories', `${cats.count} categories`);

  if (books.error || published.error) fail('Table public.books', (books.error || published.error).message);
  else pass('Catalog books', `${books.count} total, ${published.count} published`);

  if (profiles.error || admins.error) fail('Table public.profiles', (profiles.error || admins.error).message);
  else if ((admins.count ?? 0) < 1) fail('Administrator account', 'No active admin profile found — promote the first admin before launch');
  else pass('Profiles & admins', `${profiles.count} total profiles, ${admins.count} active admin(s)`);

  if (settings.error) fail('Table public.platform_settings', settings.error.message);
  else pass('Platform settings', `${(settings.data ?? []).map(r => r.key).join(', ')}`);
}

async function checkLiveUrl(baseUrl) {
  console.log(`\n3. Live Deployment Security & Bilingual Checks (${baseUrl})`);

  // Health endpoint
  const health = await fetch(`${baseUrl}/api/health`, {cache: 'no-store'});
  if (health.status !== 200) {
    fail('GET /api/health', `Expected 200, got ${health.status}`);
  } else {
    const body = await health.json().catch(() => null);
    if (!body?.ok) fail('GET /api/health', 'Unexpected body');
    else pass('GET /api/health', `mode=${body.mode}`);
  }

  // Homepage + Security headers + English/Khmer rendering
  const homeEn = await fetch(`${baseUrl}/`, {cache: 'no-store'});
  if (homeEn.status !== 200) fail('GET / (English)', `Expected 200, got ${homeEn.status}`);
  else {
    const html = await homeEn.text();
    if (!html.includes('<html lang="en"')) fail('English locale HTML', 'Missing lang="en"');
    else pass('GET / (English)', '200 OK, lang="en"');

    for (const header of ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'permissions-policy']) {
      if (homeEn.headers.get(header)) pass(`Header ${header}`, 'Present');
      else fail(`Header ${header}`, 'Missing');
    }
    const csp = homeEn.headers.get('content-security-policy') || '';
    if (csp.includes("frame-ancestors 'self' https://web.telegram.org https://*.telegram.org")) {
      pass('Telegram Mini App CSP framing', 'frame-ancestors restricted to self + Telegram');
    } else {
      fail('Telegram Mini App CSP framing', 'Unexpected frame-ancestors policy');
    }
    if (baseUrl.startsWith('https://')) {
      if (homeEn.headers.get('strict-transport-security')) pass('Header strict-transport-security', 'Present');
      else fail('Header strict-transport-security', 'Missing on HTTPS deployment');
    }
  }

  const homeKm = await fetch(`${baseUrl}/`, {headers: {Cookie: 'nlbs_locale=km'}, cache: 'no-store'});
  if (homeKm.status !== 200) fail('GET / (Khmer)', `Expected 200, got ${homeKm.status}`);
  else {
    const html = await homeKm.text();
    if (html.includes('<html lang="km"') && /[\u1780-\u17ff]/u.test(html)) pass('GET / (Khmer)', '200 OK, lang="km" with Khmer Unicode');
    else fail('Khmer locale HTML', 'Missing lang="km" or Khmer script');
  }

  // Library catalog
  const library = await fetch(`${baseUrl}/library`, {cache: 'no-store'});
  if (library.status === 200) pass('GET /library', '200 OK');
  else fail('GET /library', `Expected 200, got ${library.status}`);

  // Protected routes redirect anonymous callers to /login
  for (const route of ['/admin', '/dashboard', '/teacher']) {
    const res = await fetch(`${baseUrl}${route}`, {redirect: 'manual', cache: 'no-store'});
    const loc = res.headers.get('location') || '';
    if ([302, 303, 307, 308].includes(res.status) && loc.includes('/login')) {
      pass(`Anonymous GET ${route}`, `Redirects (${res.status}) -> ${loc}`);
    } else {
      fail(`Anonymous GET ${route}`, `Expected redirect to /login, got ${res.status} (${loc})`);
    }
  }

  // Protected document API blocks anonymous callers with 401 and no-store
  const doc = await fetch(`${baseUrl}/api/documents/servant-of-god`, {cache: 'no-store'});
  if (doc.status === 401 && (doc.headers.get('cache-control') || '').includes('no-store')) {
    pass('Anonymous GET /api/documents/*', '401 Unauthorized, no-store');
  } else {
    fail('Anonymous GET /api/documents/*', `Expected 401 no-store, got ${doc.status}`);
  }

  // Cross-origin CSRF protection
  const csrf = await fetch(`${baseUrl}/api/auth`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: 'https://untrusted.example'},
    body: JSON.stringify({mode: 'logout'}),
  });
  if (csrf.status === 403) pass('CSRF Origin check on /api/auth', '403 Forbidden for untrusted origin');
  else fail('CSRF Origin check on /api/auth', `Expected 403, got ${csrf.status}`);

  // Telegram webhook rejects anonymous/unauthenticated requests
  const tgWebhook = await fetch(`${baseUrl}/api/telegram/webhook`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({update_id: 1}),
    cache: 'no-store',
  });
  if (tgWebhook.status === 401 || tgWebhook.status === 503) {
    pass('POST /api/telegram/webhook without secret', `Rejected (${tgWebhook.status})`);
  } else {
    fail('POST /api/telegram/webhook without secret', `Expected 401 or 503, got ${tgWebhook.status}`);
  }

  // Demo login disabled check (only enforced on non-loopback production URLs)
  const parsedBase = new URL(baseUrl);
  if (!['localhost', '127.0.0.1'].includes(parsedBase.hostname)) {
    const demo = await fetch(`${baseUrl}/api/auth`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Origin: parsedBase.origin},
      body: JSON.stringify({mode: 'demo', role: 'admin'}),
    });
    if (demo.status === 403) pass('Demo mode disabled in production', '403 Forbidden');
    else fail('Demo mode disabled in production', `Expected 403, got ${demo.status}`);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.envCheck) checkEnv();
  if (options.supabase) await checkSupabase();
  if (options.url) await checkLiveUrl(options.url);

  if (failures.length > 0) {
    console.error(`\nVerification finished with ${failures.length} failure(s).`);
    process.exit(1);
  }
  console.log('\nAll verification checks passed.');
}

main().catch(error => {
  console.error('\nVerification error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
