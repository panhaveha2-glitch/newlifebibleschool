import {configuredOrigin, privateHeaders, rate} from '@/lib/auth/request';
import {connected} from '@/lib/supabase/server';
import {createTelegramBotClient} from '@/lib/telegram/bot-api';
import {createLiveBotDataStore} from '@/lib/telegram/bot-data';
import {handleTelegramUpdate} from '@/lib/telegram/bot-handler';
import {telegramUpdateSchema} from '@/lib/telegram/bot-types';
import {TELEGRAM_SECRET_HEADER, verifyTelegramWebhookSecret} from '@/lib/telegram/webhook-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_WEBHOOK_BYTES = 262_144; // 256 KiB

export async function GET() {
  return Response.json({error: 'Method not allowed'}, {status: 405, headers: privateHeaders});
}

export async function POST(request: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!botToken || !webhookSecret) {
    return Response.json({ok: false, error: 'Telegram bot webhook is not configured'}, {status: 503, headers: privateHeaders});
  }

  const providedSecret = request.headers.get(TELEGRAM_SECRET_HEADER);
  if (!verifyTelegramWebhookSecret(providedSecret, webhookSecret)) {
    return Response.json({ok: false, error: 'Unauthorized'}, {status: 401, headers: privateHeaders});
  }

  const contentLength = Number.parseInt(request.headers.get('content-length') ?? '0', 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return Response.json({ok: false, error: 'Payload too large'}, {status: 413, headers: privateHeaders});
  }

  const rawBody = await request.text().catch(() => '');
  if (!rawBody || rawBody.length > MAX_WEBHOOK_BYTES) {
    return Response.json({ok: false, error: 'Invalid payload'}, {status: 400, headers: privateHeaders});
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return Response.json({ok: false, error: 'Malformed JSON'}, {status: 400, headers: privateHeaders});
  }

  const parsed = telegramUpdateSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return Response.json({ok: false, error: 'Invalid Telegram update'}, {status: 400, headers: privateHeaders});
  }

  const update = parsed.data;
  const actorId = update.callback_query?.from.id ?? update.message?.from?.id ?? update.edited_message?.from?.id;

  if (connected && actorId) {
    const allowed = await rate('tg-webhook-user', String(actorId), 40).catch(() => true);
    if (!allowed) {
      return Response.json({ok: true, rateLimited: true}, {status: 200, headers: privateHeaders});
    }
  }

  const appOrigin = configuredOrigin() || new URL(request.url).origin;
  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim() || 'NewLifeBibleSchoolBot';

  try {
    const result = await handleTelegramUpdate(update, {
      api: createTelegramBotClient(botToken),
      store: createLiveBotDataStore(),
      config: {appOrigin, botUsername},
    });
    return Response.json({ok: true, action: result.action}, {status: 200, headers: privateHeaders});
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown handler error';
    console.error('[telegram-webhook] update processing error:', message);
    return Response.json({ok: true, handled: false}, {status: 200, headers: privateHeaders});
  }
}
