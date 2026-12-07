import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bloom } from '../components/Garden';
import { Card, Centered, Pill } from '../components/ui';
import { signInWithGoogle } from '../firebase/init';
import type { ThemeInfo } from '../theme/themes';

export function SignIn({ theme }: { theme: ThemeInfo }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const online = navigator.onLine;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setErr((e as { code?: string }).code ?? String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Centered>
      <div className="flex flex-1 flex-col justify-center gap-6">
        <div className="flex items-center gap-3 px-1">
          <Bloom theme={theme} size={44} />
          <h1 className="m-0 text-[34px] font-extrabold tracking-[-0.3px]">{t('app.name')}</h1>
        </div>
        <Card large className="flex flex-col gap-3 p-4">
          <Pill onClick={go} disabled={busy || !online} className="w-full">
            {busy ? t('auth.signingIn') : t('auth.signIn')}
          </Pill>
          {!online && <p className="m-0 px-1 text-[14px] text-muted">{t('auth.needsNetwork')}</p>}
          {err && <p className="m-0 px-1 text-[14px] font-bold text-hol">{t('auth.failed', { code: err })}</p>}
        </Card>
      </div>
    </Centered>
  );
}
