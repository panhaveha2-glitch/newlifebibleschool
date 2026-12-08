import 'server-only';
import {isValidWebhookSecretFormat} from './webhook-auth';

export const TELEGRAM_COMMANDS_EN = [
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
] as const;

export const TELEGRAM_COMMANDS_KM = [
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
] as const;

type TelegramApiEnvelope<T> = {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
};

export type ConfigureTelegramBotResult = {
  ok: true;
  botUsername: string;
  webhookUrl: string;
  pendingUpdateCount: number;
  lastErrorMessage: string | null;
  commandsCount: {en: number; km: number};
};

async function telegramSetupCall<T>(
  botToken: string,
  method: string,
  payload: unknown,
  fetchImpl: typeof fetch,
): Promise<T> {
  const res = await fetchImpl(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => null)) as TelegramApiEnvelope<T> | null;
  if (!json || !json.ok) {
    const code = json?.error_code ?? res.status;
    const desc = json?.description ?? 'Unknown Telegram API error';
    throw new Error(`Telegram ${method} failed (${code}): ${desc}`);
  }
  return json.result as T;
}

/**
 * Configures the Telegram bot's bilingual command lists, Mini App chat menu button,
 * and HTTPS webhook with secret token verification using server-side credentials.
 */
export async function configureTelegramBot({
  botToken,
  webhookSecret,
  appOrigin,
  fetchImpl = fetch,
}: {
  botToken: string;
  webhookSecret: string;
  appOrigin: string;
  fetchImpl?: typeof fetch;
}): Promise<ConfigureTelegramBotResult> {
  const token = botToken.trim();
  const secret = webhookSecret.trim();
  const cleanOrigin = appOrigin.trim().replace(/\/$/, '');

  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not configured');
  if (!isValidWebhookSecretFormat(secret)) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET must be 16-256 characters matching ^[A-Za-z0-9_-]+$');
  }
  if (!cleanOrigin.startsWith('https://')) {
    throw new Error('APP_ORIGIN must use https:// when registering a live Telegram webhook');
  }

  const webhookUrl = `${cleanOrigin}/api/telegram/webhook`;

  const me = await telegramSetupCall<{username?: string}>(token, 'getMe', undefined, fetchImpl);
  await telegramSetupCall<boolean>(token, 'setMyCommands', {commands: TELEGRAM_COMMANDS_EN}, fetchImpl);
  await telegramSetupCall<boolean>(
    token,
    'setMyCommands',
    {commands: TELEGRAM_COMMANDS_KM, language_code: 'km'},
    fetchImpl,
  );
  await telegramSetupCall<boolean>(
    token,
    'setChatMenuButton',
    {
      menu_button: {
        type: 'web_app',
        text: 'Library | បណ្ណាល័យ',
        web_app: {url: cleanOrigin},
      },
    },
    fetchImpl,
  );
  await telegramSetupCall<boolean>(
    token,
    'setWebhook',
    {
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    },
    fetchImpl,
  );

  const info = await telegramSetupCall<{
    url?: string;
    pending_update_count?: number;
    last_error_message?: string;
  }>(token, 'getWebhookInfo', undefined, fetchImpl);

  return {
    ok: true,
    botUsername: me.username ?? '',
    webhookUrl: info.url ?? webhookUrl,
    pendingUpdateCount: info.pending_update_count ?? 0,
    lastErrorMessage: info.last_error_message ?? null,
    commandsCount: {
      en: TELEGRAM_COMMANDS_EN.length,
      km: TELEGRAM_COMMANDS_KM.length,
    },
  };
}
