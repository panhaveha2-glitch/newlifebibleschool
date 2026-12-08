import {randomBytes} from 'node:crypto';

const DEFAULT_ORIGIN = 'https://newlifebibleschool.vercel.app';
const SECRET_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;

function parseArgs(argv) {
  const opts = {apply: false, status: false, dryRun: true, generateSecret: false};
  for (const arg of argv) {
    if (arg === '--apply') {
      opts.apply = true;
      opts.dryRun = false;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
      opts.apply = false;
    } else if (arg === '--status') {
      opts.status = true;
    } else if (arg === '--generate-secret') {
      opts.generateSecret = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node [--env-file=...] scripts/setup-telegram-bot.mjs [options]

Options:
  --dry-run          Preview planned commands, menu button, and webhook URL (default; no network calls)
  --status           Check live @bot profile and getWebhookInfo (read-only)
  --generate-secret  Print a cryptographically random 64-character secret for TELEGRAM_WEBHOOK_SECRET
  --apply            Configure bot commands, Mini App menu button, and live Telegram webhook`);
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function buildPlan(origin) {
  const cleanOrigin = origin.replace(/\/$/, '');
  const webhookUrl = `${cleanOrigin}/api/telegram/webhook`;

  const commandsEn = [
    {command: 'start', description: 'Open main menu & quick keyboard'},
    {command: 'library', description: 'Browse digital library books'},
    {command: 'search', description: 'Search books by title or author'},
    {command: 'bible', description: 'Read Online Bible (Old & New Testament)'},
    {command: 'courses', description: 'View my enrolled Bible courses'},
    {command: 'assignments', description: 'View assigned course books'},
    {command: 'bookmarks', description: 'View saved reading bookmarks'},
    {command: 'progress', description: 'View my reading progress'},
    {command: 'profile', description: 'View my student profile'},
    {command: 'announcements', description: 'Read school announcements'},
    {command: 'support', description: 'Contact school support'},
    {command: 'language', description: 'Switch language (Khmer / English)'},
    {command: 'help', description: 'Show all commands & help'},
  ];

  const commandsKm = [
    {command: 'start', description: 'បើកម៉ឺនុយដើម និងប៊ូតុងរហ័ស'},
    {command: 'library', description: 'រុករកសៀវភៅក្នុងបណ្ណាល័យ'},
    {command: 'search', description: 'ស្វែងរកសៀវភៅតាមចំណងជើង ឬអ្នកនិពន្ធ'},
    {command: 'bible', description: 'អានព្រះគម្ពីរអនឡាញ (សញ្ញាចាស់ និងថ្មី)'},
    {command: 'courses', description: 'មើលវគ្គសិក្សារបស់ខ្ញុំ'},
    {command: 'assignments', description: 'មើលសៀវភៅកិច្ចការសិក្សា'},
    {command: 'bookmarks', description: 'មើលចំណាំទំព័រ'},
    {command: 'progress', description: 'មើលវឌ្ឍនភាពនៃការអាន'},
    {command: 'profile', description: 'មើលប្រវត្តិរូបសិស្ស'},
    {command: 'announcements', description: 'មើលសេចក្តីជូនដំណឹងរបស់សាលា'},
    {command: 'support', description: 'ទំនាក់ទំនងជំនួយបច្ចេកទេស'},
    {command: 'language', description: 'ប្តូរភាសា (ខ្មែរ / English)'},
    {command: 'help', description: 'មើលពាក្យបញ្ជា និងជំនួយ'},
  ];

  const menuButton = {
    type: 'web_app',
    text: 'Library | បណ្ណាល័យ',
    web_app: {url: cleanOrigin},
  };

  return {
    origin: cleanOrigin,
    webhookUrl,
    commandsEn,
    commandsKm,
    menuButton,
    allowedUpdates: ['message', 'callback_query'],
  };
}

async function telegramCall(token, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(`Telegram ${method} failed (${json.error_code ?? res.status}): ${json.description ?? 'Unknown error'}`);
  }
  return json.result;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.generateSecret) {
    console.log(randomBytes(32).toString('hex'));
    return;
  }

  const origin = (process.env.APP_ORIGIN?.trim() || DEFAULT_ORIGIN).replace(/\/$/, '');
  const plan = buildPlan(origin);
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || '';

  if (opts.status) {
    if (!botToken) throw new Error('TELEGRAM_BOT_TOKEN is required for --status');
    const [me, info] = await Promise.all([
      telegramCall(botToken, 'getMe'),
      telegramCall(botToken, 'getWebhookInfo'),
    ]);
    console.log('Bot:', `@${me.username} (${me.first_name}, id=${me.id})`);
    console.log('Webhook URL:', info.url || '(none)');
    console.log('Pending updates:', info.pending_update_count ?? 0);
    if (info.last_error_message) {
      console.log('Last webhook error:', info.last_error_message);
    }
    return;
  }

  if (opts.dryRun) {
    console.log('Telegram Bot Setup — DRY RUN (no live changes applied)');
    console.log(`  App Origin:        ${plan.origin}`);
    console.log(`  Webhook URL:       ${plan.webhookUrl}`);
    console.log(`  Mini App Button:   ${plan.menuButton.text} -> ${plan.menuButton.web_app.url}`);
    console.log(`  Commands (default): ${plan.commandsEn.length} commands`);
    console.log(`  Commands (km):      ${plan.commandsKm.length} commands`);
    console.log(`  Allowed Updates:   ${plan.allowedUpdates.join(', ')}`);
    console.log(`  Bot Token Set:     ${botToken ? 'Yes (hidden)' : 'No'}`);
    console.log(
      `  Webhook Secret:    ${webhookSecret ? (SECRET_PATTERN.test(webhookSecret) ? 'Valid format (hidden)' : 'Invalid format (must be 16-256 chars of A-Za-z0-9_-)') : 'Not set'}`,
    );
    console.log('\nRe-run with --apply once environment variables and Vercel production deployment are ready.');
    return;
  }

  if (!botToken) throw new Error('TELEGRAM_BOT_TOKEN must be set before --apply');
  if (!SECRET_PATTERN.test(webhookSecret)) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET must be 16-256 characters matching ^[A-Za-z0-9_-]+$');
  }
  if (!plan.origin.startsWith('https://')) {
    throw new Error(`APP_ORIGIN must start with https:// when registering a live webhook (got ${plan.origin})`);
  }

  const me = await telegramCall(botToken, 'getMe');
  await telegramCall(botToken, 'setMyCommands', {commands: plan.commandsEn});
  await telegramCall(botToken, 'setMyCommands', {commands: plan.commandsKm, language_code: 'km'});
  await telegramCall(botToken, 'setChatMenuButton', {menu_button: plan.menuButton});
  await telegramCall(botToken, 'setWebhook', {
    url: plan.webhookUrl,
    secret_token: webhookSecret,
    allowed_updates: plan.allowedUpdates,
    drop_pending_updates: false,
  });

  const info = await telegramCall(botToken, 'getWebhookInfo');
  console.log(`Configured @${me.username} webhook -> ${info.url}`);
  console.log(`Registered ${plan.commandsEn.length} EN + ${plan.commandsKm.length} KM commands and Mini App menu button.`);
}

main().catch(err => {
  console.error('Telegram setup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
