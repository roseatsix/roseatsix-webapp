import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Fullscreen, KeyRound, LockOpen, Currency } from 'lucide-react';
import { useVault } from '../../app/session';
import { AppIcon, SmallGarden } from '../../components/Garden';
import { unlockWithRecovery, verifyPassphrase, WrongSecretError } from '../../crypto/keyring';
import { checkPasskey } from '../../crypto/passkey';
import { cacheKeyring, cachedKeyring, type LockPrefs } from './lock';

const big = 'flex h-16 w-full items-center justify-center gap-2.5 rounded-full border-0 bg-acc text-[18px] font-extrabold text-onacc disabled:opacity-40';
const soft = 'flex h-14 w-full items-center justify-center gap-2.5 rounded-full border-0 bg-bg text-[16px] font-bold text-ink';

/** Garden on top, app icon, a card sheet below: the lock screen and the first-run setup. */
export function GardenSheet({ top, icon, children }: { top: number; icon: number; children: ReactNode }) {
  return (
    <div className="fixed inset-0 overflow-hidden bg-card">
      <SmallGarden height={top + 70} className="absolute inset-x-0 top-0 w-full" />
      <div className="absolute left-1/2 -translate-x-1/2 drop-shadow-[0_12px_18px_color-mix(in_srgb,var(--acc)_30%,transparent)]" style={{ top: top > 300 ? 70 : 28 }}>
        <AppIcon size={icon} />
      </div>
      <div className="absolute inset-x-0 bottom-0 z-[2] mx-auto flex max-w-[560px] flex-col rounded-t-[40px] bg-card" style={{ top }}>
        {children}
      </div>
    </div>
  );
}

/** The keyring for checking the passphrase: the device copy, else fetched once (needs the network). */
export async function loadKeyring(db: ReturnType<typeof useVault>['db'], remote: ReturnType<typeof useVault>['remote'], offline: string) {
  const k = await cachedKeyring(db);
  if (k) return k;
  if (!navigator.onLine) throw new Error(offline);
  const r = await remote.getKeyring();
  if (!r) throw new Error('keyring-missing');
  await cacheKeyring(db, r);
  return r;
}

/** Lock: Face ID / fingerprint, passphrase, or recovery key. */
export function LockScreen({ prefs, onUnlock }: { prefs: LockPrefs; onUnlock: () => void }) {
  const { t } = useTranslation();
  const { db, remote } = useVault();
  const bio = prefs.mode === 'bio' && !!prefs.credId;
  const [m, setM] = useState<'bio' | 'pass' | 'rec'>(bio ? 'bio' : 'pass');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const keyring = () => loadKeyring(db, remote, t('lock.needsNetwork'));
  const run = async (fn: () => Promise<boolean>, wrong: string) => {
    setBusy(true);
    setErr(null);
    try {
      if (await fn()) return onUnlock();
      setErr(wrong);
    } catch (e) {
      setErr(e instanceof WrongSecretError ? wrong : e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const go = (to: typeof m) => { setM(to); setText(''); setErr(null); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (m === 'pass') void run(async () => verifyPassphrase(await keyring(), text), t('unlock.wrong'));
    else void run(async () => !!(await unlockWithRecovery(await keyring(), text)), t('unlock.wrongRecovery'));
  };
  const back = bio
    ? <button type="button" className={soft} onClick={() => go('bio')}><ArrowLeft size={22} />{t('common.back')}</button>
    : m === 'rec'
      ? <button type="button" className={soft} onClick={() => go('pass')}><ArrowLeft size={22} />{t('common.back')}</button>
      : <button type="button" className={soft} onClick={() => go('rec')}><Currency size={22} />{t('lock.recovery')}</button>;

  return (
    <GardenSheet top={360} icon={112}>
      <div className="flex flex-1 flex-col overflow-y-auto px-[22px] pt-[34px] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="mb-6 text-center text-[30px] font-extrabold tracking-[-.03em]">{t('app.name')}</div>
        {m === 'bio' ? (
          <div className="flex flex-col gap-3">
            <button type="button" className={big} disabled={busy} onClick={() => void run(() => checkPasskey(prefs.credId!), t('lock.bioFailed'))}><Fullscreen size={24} />{t('lock.unlock')}</button>
            <button type="button" className={soft} onClick={() => go('pass')}><KeyRound size={22} />{t('lock.passphrase')}</button>
            <button type="button" className={soft} onClick={() => go('rec')}><Currency size={22} />{t('lock.recovery')}</button>
          </div>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={submit}>
            {m === 'pass' ? (
              <label className="flex h-[58px] items-center gap-3 rounded-[20px] bg-bg px-4 text-mut">
                <KeyRound size={22} />
                <input type="password" autoComplete="current-password" autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={t('lock.passphrase')} placeholder={t('lock.passphrase')}
                  className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-ink outline-none" />
              </label>
            ) : (
              <label className="flex gap-3 rounded-[20px] bg-bg p-4 text-mut">
                <Currency size={22} />
                <textarea rows={4} autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={t('lock.recovery')} placeholder={t('lock.words24')}
                  autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 resize-none border-0 bg-transparent text-[17px] text-ink outline-none" />
              </label>
            )}
            {err && <p role="alert" className="m-0 px-1 text-[14px] font-bold text-bad">{err}</p>}
            <button type="submit" className={big} disabled={busy || !text.trim()}><LockOpen size={24} />{t('lock.unlock')}</button>
            {back}
          </form>
        )}
        {m === 'bio' && err && <p role="alert" className="m-0 mt-3 px-1 text-center text-[14px] font-bold text-bad">{err}</p>}
      </div>
    </GardenSheet>
  );
}
