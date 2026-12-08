import {configuredOrigin, privateHeaders, rate, trusted} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {connected} from '@/lib/supabase/server';
import {configureTelegramBot} from '@/lib/telegram/bot-setup';
import {TELEGRAM_SECRET_HEADER, verifyTelegramWebhookSecret} from '@/lib/telegram/webhook-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET() {
  return Response.json({error: 'Method not allowed'}, {status: 405, headers: privateHeaders});
}

export async function POST(request: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!botToken || !webhookSecret) {
    return Response.json(
      {ok: false, error: 'Telegram bot credentials are not configured on the server'},
      {status: 503, headers: privateHeaders},
    );
  }

  const secretValid = verifyTelegramWebhookSecret(request.headers.get(TELEGRAM_SECRET_HEADER), webhookSecret);
  let authorized = secretValid;
  if (!authorized && trusted(request)) {
    const profile = await currentProfile().catch(() => null);
    authorized = profile?.role === 'admin' && !profile.suspended;
  }

  if (!authorized) {
    return Response.json({ok: false, error: 'Unauthorized'}, {status: 401, headers: privateHeaders});
  }

  if (connected && !(await rate('tg-setup', 'global', 10))) {
    return Response.json({ok: false, error: 'Too many requests'}, {status: 429, headers: privateHeaders});
  }

  const appOrigin = configuredOrigin();
  if (!appOrigin || !appOrigin.startsWith('https://')) {
    return Response.json(
      {ok: false, error: 'APP_ORIGIN must be configured with an https:// URL'},
      {status: 503, headers: privateHeaders},
    );
  }

  try {
    const result = await configureTelegramBot({botToken, webhookSecret, appOrigin});
    return Response.json(result, {status: 200, headers: privateHeaders});
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Telegram setup failed';
    return Response.json({ok: false, error: message}, {status: 502, headers: privateHeaders});
  }
}
