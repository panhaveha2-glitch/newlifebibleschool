import {timingSafeEqual} from 'node:crypto';

export const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';

const WEBHOOK_SECRET_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;

/**
 * Validates that a configured webhook secret conforms to Telegram Bot API
 * `secret_token` rules (1-256 chars of A-Za-z0-9_-; we require >= 16 for entropy).
 */
export function isValidWebhookSecretFormat(secret: string): boolean {
  return WEBHOOK_SECRET_PATTERN.test(secret.trim());
}

/**
 * Performs constant-time verification of the `X-Telegram-Bot-Api-Secret-Token` header.
 */
export function verifyTelegramWebhookSecret(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  const cleanExpected = expected?.trim() ?? '';
  const cleanProvided = provided?.trim() ?? '';
  if (!cleanExpected || !cleanProvided) return false;

  const expectedBuf = Buffer.from(cleanExpected, 'utf8');
  const providedBuf = Buffer.from(cleanProvided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}
