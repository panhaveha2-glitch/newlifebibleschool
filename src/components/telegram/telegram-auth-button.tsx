'use client';

import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {CheckCircle2, Send} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {TELEGRAM_SIGNED_OUT_KEY, useTelegram} from '@/components/telegram/telegram-provider';
import {formatTelegramDisplayName} from '@/lib/telegram/client';

function embeddedHeader(): Record<string, string> {
  try {
    return window.self !== window.top ? {'X-NLBS-Embedded': '1'} : {};
  } catch {
    return {'X-NLBS-Embedded': '1'};
  }
}

export function TelegramAuthButton({
  mode,
  next,
  linked = false,
  telegramUsername,
}: {
  mode: 'login' | 'link';
  next?: string;
  linked?: boolean;
  telegramUsername?: string | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const {isTelegram, initData, user, authStatus, authError, haptic} = useTelegram();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{code: string; ok: boolean} | null>(null);
  const [isLinked, setIsLinked] = useState(linked);
  const [linkedHandle, setLinkedHandle] = useState(telegramUsername ?? null);

  if (!isTelegram || !initData) return null;

  const displayName = user ? formatTelegramDisplayName(user) : '';
  const autoSigningIn = mode === 'login' && authStatus === 'authenticating';
  const displayedNotice =
    notice ?? (mode === 'login' && authStatus === 'error' && authError ? {code: authError, ok: false} : null);

  async function run() {
    setBusy(true);
    setNotice(null);
    haptic('light');
    try {
      if (mode === 'login') {
        try {
          window.sessionStorage.removeItem(TELEGRAM_SIGNED_OUT_KEY);
        } catch {
          // Ignore restricted storage.
        }
      }
      const response = await fetch('/api/auth/telegram', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...embeddedHeader()},
        body: JSON.stringify({mode, initData, ...(next ? {next} : {})}),
      });
      const result = (await response.json().catch(() => ({}))) as {
        path?: string;
        code?: string;
        telegramUsername?: string | null;
      };
      if (mode === 'login' && response.ok && result.path) {
        haptic('success');
        window.location.assign(new URL(result.path, window.location.origin).href);
        return;
      }
      if (mode === 'link' && response.ok) {
        haptic('success');
        setIsLinked(true);
        setLinkedHandle(result.telegramUsername ?? user?.username ?? null);
        setNotice({code: result.code || 'telegramLinked', ok: true});
        router.refresh();
        return;
      }
      haptic('error');
      setNotice({code: result.code || 'failed', ok: false});
    } catch {
      haptic('error');
      setNotice({code: 'failed', ok: false});
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'link') {
    return (
      <section className="telegram-connect-box">
        <h3>
          <Send size={17} />
          {t('telegramConnectTitle')}
        </h3>
        {isLinked ? (
          <p className="form-success telegram-linked-badge">
            <CheckCircle2 size={16} />
            <span>
              {t('telegramLinked')}
              {linkedHandle ? ` (@${linkedHandle})` : ''}
            </span>
          </p>
        ) : (
          <>
            <p className="muted">{t('telegramConnectCopy')}</p>
            <Button type="button" variant="outline" size="small" disabled={busy} onClick={() => void run()}>
              <Send size={15} />
              {busy ? t('loading') : t('linkTelegram')}
            </Button>
          </>
        )}
        {notice && !notice.ok && (
          <p role="alert" className="form-error">
            {t(notice.code)}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="telegram-auth-box" aria-label={t('telegramMiniApp')}>
      <p className="eyeline">
        <Send size={14} />
        {t('telegramMiniApp')}
      </p>
      <p className="muted">{autoSigningIn ? t('signingInTelegram') : t('telegramQuickCopy')}</p>
      <Button
        type="button"
        variant="gold"
        className="telegram-auth-cta"
        disabled={busy || autoSigningIn}
        onClick={() => void run()}
      >
        <Send size={16} />
        {busy || autoSigningIn
          ? t('signingInTelegram')
          : displayName
            ? t('continueTelegramAs', {name: displayName})
            : t('continueTelegram')}
      </Button>
      {displayedNotice && (
        <p role="alert" className={displayedNotice.ok ? 'form-success' : 'form-error'}>
          {t(displayedNotice.code)}
        </p>
      )}
      <p className="telegram-auth-divider">
        <span>{t('telegramOrOther')}</span>
      </p>
    </section>
  );
}
