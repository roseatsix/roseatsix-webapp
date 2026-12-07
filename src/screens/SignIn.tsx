import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LogIn } from 'lucide-react';
import { signInWithGoogle } from '../firebase/init';
import { GardenSheet } from '../features/security/LockScreen';

export function SignIn() {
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
    <GardenSheet top={360} icon={112}>
      <div className="flex flex-1 flex-col gap-3 px-[22px] pt-[34px] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="mb-3 text-center text-[30px] font-extrabold tracking-[-.03em]">{t('app.name')}</div>
        <button type="button" onClick={() => void go()} disabled={busy || !online}
          className="flex h-16 w-full items-center justify-center gap-2.5 rounded-full border-0 bg-acc text-[18px] font-extrabold text-onacc disabled:opacity-40">
          <LogIn size={24} />{busy ? t('auth.signingIn') : t('auth.signIn')}
        </button>
        {!online && <p className="m-0 px-1 text-center text-[14px] font-bold text-mut">{t('auth.needsNetwork')}</p>}
        {err && <p role="alert" className="m-0 px-1 text-[14px] font-bold text-bad">{t('auth.failed', { code: err })}</p>}
      </div>
    </GardenSheet>
  );
}
