'use client';

import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {CheckCircle2, Send} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useTelegram} from '@/components/telegram/telegram-provider';
import {formatTelegramDisplayName} from '@/lib/telegram/client';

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
  const {isTelegram, initData, user, haptic} = useTelegram();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{code: string; ok: boolean} | null>(null);
  const [isLinked, setIsLinked] = useState(linked);
  const [linkedHandle, setLinkedHandle] = useState(telegramUsername ?? null);

  if (!isTelegram || !initData) return null;

  const displayName = user ? formatTelegramDisplayName(user) : '';

  async function run() {
    setBusy(true);
    setNotice(null);
    haptic('light');
    try {
      const response = await fetch('/api/auth/telegram', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({mode, initData, ...(next ? {next} : {})}),
      });
      const result = (await response.json().catch(() => ({}))) as {
        path?: string;
        code?: string;
        telegramUsername?: string | null;
      };
      if (mode === 'login' && response.ok && result.path) {
        haptic('success');
        router.replace(result.path);
        router.refresh();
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
      <p className="muted">{t('telegramQuickCopy')}</p>
      <Button type="button" variant="gold" className="telegram-auth-cta" disabled={busy} onClick={() => void run()}>
        <Send size={16} />
        {busy ? t('loading') : displayName ? t('continueTelegramAs', {name: displayName}) : t('continueTelegram')}
      </Button>
      {notice && (
        <p role="alert" className={notice.ok ? 'form-success' : 'form-error'}>
          {t(notice.code)}
        </p>
      )}
      <p className="telegram-auth-divider">
        <span>{t('telegramOrOther')}</span>
      </p>
    </section>
  );
}
