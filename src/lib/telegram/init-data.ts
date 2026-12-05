import {createHmac, timingSafeEqual} from 'node:crypto';
import {z} from 'zod';

const telegramUserSchema = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  is_bot: z.literal(false).optional(),
  first_name: z.string().trim().min(1).max(120),
  last_name: z.string().trim().max(120).optional(),
  username: z.string().trim().max(64).optional(),
  language_code: z.string().trim().max(16).optional(),
  is_premium: z.boolean().optional(),
  allows_write_to_pm: z.boolean().optional(),
});

export type VerifiedTelegramUser = z.infer<typeof telegramUserSchema>;

export type VerifiedTelegramInitData = {
  user: VerifiedTelegramUser;
  authDate: number;
  startParam: string | null;
  queryId: string | null;
};

const HEX_SHA256 = /^[0-9a-f]{64}$/i;
const DEFAULT_MAX_AGE_SECONDS = 86400; // 24 hours
const MAX_FUTURE_SKEW_SECONDS = 60;

/**
 * Validates Telegram Mini App `initData` according to Telegram's official WebApp spec:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  options?: {maxAgeSeconds?: number; nowSeconds?: number},
): VerifiedTelegramInitData | null {
  if (!initData || !botToken || initData.length > 8192) return null;
  const trimmedToken = botToken.trim();
  if (!trimmedToken) return null;

  const params = new URLSearchParams(initData);
  const seen = new Set<string>();
  const pairs: [string, string][] = [];
  let hash = '';

  for (const [key, value] of params.entries()) {
    if (seen.has(key)) return null; // Reject duplicate parameter smuggling.
    seen.add(key);
    if (key === 'hash') {
      hash = value;
    } else {
      pairs.push([key, value]);
    }
  }

  if (!HEX_SHA256.test(hash) || pairs.length === 0) return null;

  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(trimmedToken).digest();
  const computedHash = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const providedHash = Buffer.from(hash, 'hex');

  if (computedHash.length !== providedHash.length || !timingSafeEqual(computedHash, providedHash)) {
    return null;
  }

  const rawAuthDate = params.get('auth_date');
  if (!rawAuthDate || !/^\d{1,12}$/.test(rawAuthDate)) return null;
  const authDate = Number.parseInt(rawAuthDate, 10);
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAge = options?.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;

  if (!Number.isSafeInteger(authDate) || authDate > nowSeconds + MAX_FUTURE_SKEW_SECONDS || nowSeconds - authDate > maxAge) {
    return null;
  }

  const rawUser = params.get('user');
  if (!rawUser) return null;
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawUser);
  } catch {
    return null;
  }

  const parsedUser = telegramUserSchema.safeParse(parsedJson);
  if (!parsedUser.success) return null;

  const startParam = params.get('start_param')?.trim() || null;
  const queryId = params.get('query_id')?.trim() || null;

  return {
    user: parsedUser.data,
    authDate,
    startParam,
    queryId,
  };
}
