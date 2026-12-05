import {randomUUID} from 'node:crypto';
import {cookies} from 'next/headers';
import {z} from 'zod';
import {api, cookieFlags, isHttpsOrigin, privateHeaders, rate, trusted} from '@/lib/auth/request';
import {currentProfile} from '@/lib/auth/session';
import {demo, demoEnabled, demoToken} from '@/lib/demo';
import {connected, service, supabase} from '@/lib/supabase/server';
import {formatTelegramDisplayName} from '@/lib/telegram/client';
import {verifyTelegramInitData} from '@/lib/telegram/init-data';
import {safeNextPath} from '@/lib/validation/security';

const schema = z.object({
  initData: z.string().min(16).max(8192),
  mode: z.enum(['login', 'link']).default('login'),
  next: z.string().max(200).optional(),
});

const destination = (role: string) => (role === 'admin' ? '/admin' : role === 'teacher' ? '/teacher' : '/dashboard');

type ProfileRow = {
  id: string;
  role: string;
  suspended: boolean;
  locale: string;
  theme: string;
  display_name: string;
  student_id: string | null;
  telegram_user_id?: number | null;
  telegram_username?: string | null;
};

function isMissingColumnError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204' || /telegram_user_id/i.test(error.message ?? '');
}

async function findTelegramProfile(
  dbAdmin: ReturnType<typeof service>,
  telegramUserId: number,
  fallbackStudentId: string,
): Promise<{row: ProfileRow | null; supportsTelegramColumns: boolean; failed: boolean}> {
  const byTelegram = await dbAdmin
    .from('profiles')
    .select('id,role,suspended,locale,theme,display_name,student_id,telegram_user_id,telegram_username')
    .eq('telegram_user_id', telegramUserId)
    .maybeSingle();

  if (!byTelegram.error) {
    if (byTelegram.data) {
      return {row: byTelegram.data as ProfileRow, supportsTelegramColumns: true, failed: false};
    }
    // Check if an earlier login used the student_id fallback before the migration ran.
    const byFallback = await dbAdmin
      .from('profiles')
      .select('id,role,suspended,locale,theme,display_name,student_id,telegram_user_id,telegram_username')
      .eq('student_id', fallbackStudentId)
      .maybeSingle();
    if (byFallback.error) return {row: null, supportsTelegramColumns: true, failed: true};
    return {row: (byFallback.data as ProfileRow | null) ?? null, supportsTelegramColumns: true, failed: false};
  }

  if (!isMissingColumnError(byTelegram.error)) {
    return {row: null, supportsTelegramColumns: true, failed: true};
  }

  const fallback = await dbAdmin
    .from('profiles')
    .select('id,role,suspended,locale,theme,display_name,student_id')
    .eq('student_id', fallbackStudentId)
    .maybeSingle();
  if (fallback.error) return {row: null, supportsTelegramColumns: false, failed: true};
  return {row: (fallback.data as ProfileRow | null) ?? null, supportsTelegramColumns: false, failed: false};
}

export async function POST(request: Request) {
  if (!trusted(request)) return api(403, 'error403');
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return api(400, 'invalid');

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return api(503, 'telegramAuthUnavailable');

  const verified = verifyTelegramInitData(parsed.data.initData, botToken);
  if (!verified) return api(401, 'telegramInvalid');

  const {user: tgUser} = verified;
  const fallbackStudentId = `tg:${tgUser.id}`;
  const displayName = formatTelegramDisplayName(tgUser);
  const preferredLocale = tgUser.language_code?.toLowerCase().startsWith('km') ? 'km' : 'en';
  const jar = await cookies();
  const flags = cookieFlags(isHttpsOrigin(request.url));

  try {
    if (!connected) {
      if (!(await demoEnabled())) return api(503, 'connectionRequired');
      const state = demo();
      if (parsed.data.mode === 'link') {
        const current = await currentProfile();
        if (!current) return api(401, 'error403');
        const conflict = state.profiles.find(
          p => p.id !== current.id && (p.telegram_user_id === tgUser.id || p.student_id === fallbackStudentId),
        );
        if (conflict) return api(409, 'telegramAlreadyLinked');
        const target = state.profiles.find(p => p.id === current.id);
        if (!target) return api(401, 'error403');
        target.telegram_user_id = tgUser.id;
        target.telegram_username = tgUser.username ?? null;
        return Response.json(
          {code: 'telegramLinked', telegramUsername: tgUser.username ?? null},
          {headers: privateHeaders},
        );
      }

      let profile = state.profiles.find(
        p => p.telegram_user_id === tgUser.id || p.student_id === fallbackStudentId,
      );
      if (profile?.suspended) return api(401, 'authError');
      if (!profile) {
        profile = {
          id: randomUUID(),
          role: 'student',
          display_name: displayName,
          student_id: fallbackStudentId,
          telegram_user_id: tgUser.id,
          telegram_username: tgUser.username ?? null,
          suspended: false,
          locale: preferredLocale,
          theme: 'system',
        };
        state.profiles.push(profile);
      } else {
        profile.telegram_user_id = tgUser.id;
        profile.telegram_username = tgUser.username ?? null;
      }

      jar.set('nlbs_demo', demoToken(profile.id), {path: '/', httpOnly: true, ...flags, maxAge: 28800});
      if (!jar.has('nlbs_locale')) jar.set('nlbs_locale', profile.locale, {path: '/', ...flags, maxAge: 31536000});
      const nextPath = safeNextPath(parsed.data.next);
      return Response.json(
        {path: nextPath ?? (profile.role === 'student' ? '/library' : destination(profile.role))},
        {headers: privateHeaders},
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';
    if (!(await rate('telegram-ip', ip, 20)) || !(await rate('telegram-user', String(tgUser.id), 10))) {
      return api(429, 'rate');
    }

    const dbAdmin = service();
    const lookup = await findTelegramProfile(dbAdmin, tgUser.id, fallbackStudentId);
    if (lookup.failed) return api(503, 'failed');

    if (parsed.data.mode === 'link') {
      const current = await currentProfile();
      if (!current) return api(401, 'error403');
      if (lookup.row && lookup.row.id !== current.id) {
        return api(409, 'telegramAlreadyLinked');
      }
      if (lookup.supportsTelegramColumns) {
        const update = await dbAdmin
          .from('profiles')
          .update({
            telegram_user_id: tgUser.id,
            telegram_username: tgUser.username ?? null,
          })
          .eq('id', current.id);
        if (update.error) return api(503, 'failed');
      } else if (!current.student_id) {
        const update = await dbAdmin
          .from('profiles')
          .update({student_id: fallbackStudentId})
          .eq('id', current.id);
        if (update.error) return api(503, 'failed');
      }
      return Response.json(
        {code: 'telegramLinked', telegramUsername: tgUser.username ?? null},
        {headers: privateHeaders},
      );
    }

    const internalEmail = `telegram.${tgUser.id}@telegram.newlifebibleschool.org`;
    let userEmail = internalEmail;
    let role = 'student';
    let locale = preferredLocale;
    let theme = 'system';

    if (lookup.row) {
      if (lookup.row.suspended) return api(401, 'authError');
      role = lookup.row.role;
      locale = lookup.row.locale;
      theme = lookup.row.theme;
      const found = await dbAdmin.auth.admin.getUserById(lookup.row.id);
      if (found.error || !found.data.user?.email) return api(503, 'failed');
      userEmail = found.data.user.email;

      const patch: Record<string, string | number | null> = {};
      if (!lookup.row.display_name && displayName) patch.display_name = displayName;
      if (lookup.supportsTelegramColumns) {
        if (lookup.row.telegram_user_id !== tgUser.id) patch.telegram_user_id = tgUser.id;
        if ((lookup.row.telegram_username ?? null) !== (tgUser.username ?? null)) {
          patch.telegram_username = tgUser.username ?? null;
        }
      }
      if (Object.keys(patch).length > 0) {
        await dbAdmin.from('profiles').update(patch).eq('id', lookup.row.id);
      }
    } else {
      const created = await dbAdmin.auth.admin.createUser({
        email: internalEmail,
        email_confirm: true,
        user_metadata: {
          display_name: displayName,
          telegram_user_id: tgUser.id,
          telegram_username: tgUser.username ?? null,
        },
      });
      if (!created.error && created.data.user) {
        const patch: Record<string, string | number | null> = {
          display_name: displayName,
          locale: preferredLocale,
        };
        if (lookup.supportsTelegramColumns) {
          patch.telegram_user_id = tgUser.id;
          patch.telegram_username = tgUser.username ?? null;
        } else {
          patch.student_id = fallbackStudentId;
        }
        await dbAdmin.from('profiles').update(patch).eq('id', created.data.user.id);
      } else {
        // Handle race condition if another tab created the exact same Telegram user simultaneously.
        const retry = await findTelegramProfile(dbAdmin, tgUser.id, fallbackStudentId);
        if (retry.failed || !retry.row || retry.row.suspended) return api(401, 'authError');
        role = retry.row.role;
        locale = retry.row.locale;
        theme = retry.row.theme;
        const found = await dbAdmin.auth.admin.getUserById(retry.row.id);
        if (found.error || !found.data.user?.email) return api(503, 'failed');
        userEmail = found.data.user.email;
      }
    }

    const db = await supabase();
    const link = await dbAdmin.auth.admin.generateLink({type: 'magiclink', email: userEmail});
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) return api(503, 'failed');

    const otp = await db.auth.verifyOtp({token_hash: tokenHash, type: 'magiclink'});
    if (otp.error || !otp.data.user) return api(401, 'authError');

    for (const [key, value] of [
      ['nlbs_locale', locale],
      ['nlbs_theme', theme],
    ]) {
      if (!jar.has(key)) jar.set(key, value, {path: '/', ...flags, maxAge: 31536000});
    }

    const nextPath = safeNextPath(parsed.data.next);
    return Response.json(
      {path: nextPath ?? (role === 'student' ? '/library' : destination(role))},
      {headers: privateHeaders},
    );
  } catch {
    return api(503, 'failed');
  }
}
