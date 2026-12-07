import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Fullscreen, KeyRound, Languages, Palette, Square, SquareCheck } from 'lucide-react';
import { useVault } from '../app/session';
import { readUiCache, writeUiCache } from '../app/settings';
import { ToastProvider } from '../app/toast';
import { LangSwitch, ThemeGrid } from '../components/ThemePicker';
import { createKeyring, type NewKeyring } from '../crypto/keyring';
import { createPasskey, passkeySupported } from '../crypto/passkey';
import { resolveLang } from '../i18n';
import { cacheKeyring, DEFAULT_LOCK, touchActive, writeLockPrefs } from '../features/security/lock';
import { GardenSheet } from '../features/security/LockScreen';
import { PassField, RecoveryActions, RecoveryGrid, StrengthMeter } from '../features/security/parts';

export const MIN_PASSPHRASE = 10;
const h2 = 'm-0 mb-[18px] text-[28px] font-extrabold tracking-[-.03em]';
const label = 'mb-2.5 flex items-center gap-2 text-[16px] font-extrabold';

/** First run in 4 steps: appearance, passphrase, recovery key, unlock method. */
export function Setup() {
  const { t } = useTranslation();
  const vault = useVault();
  const [step, setStep] = useState(0);
  const [ui, setUi] = useState(readUiCache);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [pending, setPending] = useState<NewKeyring | null>(null);
  const [saved, setSaved] = useState(false);
  const [un, setUn] = useState<'bio' | 'pass'>('pass');
  const [bioOk, setBioOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void passkeySupported().then((ok) => {
      setBioOk(ok);
      if (ok) setUn('bio');
    });
  }, []);
  const appearance = (patch: Partial<typeof ui>) => {
    writeUiCache(patch);
    setUi(readUiCache());
  };
  const passOk = pass.length >= MIN_PASSPHRASE && pass === pass2;

  const next = async () => {
    setErr(null);
    if (step === 1) {
      if (!passOk) return;
      if (!pending) {
        setBusy(true);
        try {
          setPending(await createKeyring(pass));
        } catch (e) {
          setErr(t('setup.failed', { msg: String(e) }));
          return;
        } finally {
          setBusy(false);
        }
      }
    }
    if (step === 2 && !saved) return;
    if (step < 3) return setStep(step + 1);
    // Done: the keyring is uploaded only after the recovery words were shown and saved.
    if (!pending) return;
    if (!navigator.onLine) return setErr(t('setup.needsNetwork'));
    setBusy(true);
    try {
      const credId = un === 'bio' ? await createPasskey() : undefined;
      await vault.remote.putKeyring(pending.doc, false);
      await cacheKeyring(vault.db, pending.doc);
      await writeLockPrefs(vault.db, { ...DEFAULT_LOCK, mode: un, credId });
      touchActive();
      await vault.unlocked(pending.dataKey);
    } catch (e) {
      setErr(t('setup.failed', { msg: e instanceof Error ? e.message : String(e) }));
      setBusy(false);
    }
  };
  const blocked = busy || (step === 1 && !passOk) || (step === 2 && !saved);
  const opt = (on: boolean) =>
    `flex h-[76px] w-full items-center gap-4 rounded-3xl border-0 px-5 text-left text-[18px] font-bold text-ink disabled:opacity-40 ${on ? 'bg-[color-mix(in_srgb,var(--acc)_16%,var(--card))] shadow-[inset_0_0_0_2px_var(--acc)]' : 'bg-bg'}`;

  return (
    <ToastProvider>
      <GardenSheet top={176} icon={84}>
        <div className="mx-[26px] mt-6 flex gap-1.5" aria-label={t('setup.step', { n: step + 1, of: 4 })}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-acc' : 'bg-ln'}`} />)}
        </div>
        <div className="flex-1 overflow-y-auto px-[22px] pt-5 pb-4 [--in:var(--bg)]">
          {step === 0 && (
            <div>
              <h2 className={h2}>{t('setup.appearance')}</h2>
              <div className={label}><Languages size={20} />{t('settings.language')}</div>
              <LangSwitch value={resolveLang(ui.locale)} onChange={(l) => appearance({ locale: l })} />
              <div className={`${label} mt-[22px] mb-3`}><Palette size={20} />{t('settings.theme')}</div>
              <ThemeGrid value={ui.theme} onChange={(theme) => appearance({ theme })} />
            </div>
          )}
          {step === 1 && (
            <form onSubmit={(e) => { e.preventDefault(); void next(); }}>
              <h2 className={h2}>{t('lock.passphrase')}</h2>
              <div className="flex flex-col gap-3">
                <PassField value={pass} onChange={(v) => { setPass(v); setPending(null); }} label={t('lock.passphrase')} autoFocus />
                <PassField value={pass2} onChange={(v) => { setPass2(v); setPending(null); }} label={t('setup.confirm')} />
              </div>
              <StrengthMeter pass={pass} />
              {pass.length > 0 && pass.length < MIN_PASSPHRASE && <p className="m-0 mt-2 text-[14px] font-bold text-mut">{t('setup.minLength', { n: MIN_PASSPHRASE })}</p>}
              {pass2.length > 0 && pass !== pass2 && <p className="m-0 mt-2 text-[14px] font-bold text-bad">{t('setup.mismatch')}</p>}
              <button type="submit" hidden />
            </form>
          )}
          {step === 2 && pending && (
            <div>
              <h2 className={h2}>{t('recovery.title')}</h2>
              <RecoveryGrid words={pending.recoveryWords} />
              <RecoveryActions words={pending.recoveryWords} />
              <button type="button" onClick={() => setSaved(!saved)} aria-pressed={saved}
                className="mt-4 flex min-h-[52px] w-full items-center gap-3 border-0 bg-transparent p-0 text-left text-[16px] font-bold text-ink">
                <span className={saved ? 'text-acc' : 'text-mut'}>{saved ? <SquareCheck size={26} /> : <Square size={26} />}</span>
                {t('setup.savedKey')}
              </button>
            </div>
          )}
          {step === 3 && (
            <div>
              <h2 className={h2}>{t('lock.unlockTitle')}</h2>
              <div className="flex flex-col gap-3">
                <button type="button" className={opt(un === 'bio')} disabled={!bioOk} aria-pressed={un === 'bio'} onClick={() => setUn('bio')}>
                  <span className="flex text-acc"><Fullscreen size={28} /></span>{t('lock.bio')}
                </button>
                <button type="button" className={opt(un === 'pass')} aria-pressed={un === 'pass'} onClick={() => setUn('pass')}>
                  <span className="flex text-acc"><KeyRound size={28} /></span>{t('lock.passOnly')}
                </button>
              </div>
            </div>
          )}
          {err && <p role="alert" className="m-0 mt-3 text-[14px] font-bold text-bad">{err}</p>}
        </div>
        <div className="flex gap-2.5 px-[22px] pt-2 pb-[calc(26px+env(safe-area-inset-bottom))]">
          {step > 0 && (
            <button type="button" aria-label={t('common.back')} onClick={() => { setErr(null); setStep(step - 1); }}
              className="flex size-[60px] shrink-0 items-center justify-center rounded-full border-0 bg-bg p-0 text-ink"><ArrowLeft size={24} /></button>
          )}
          <button type="button" disabled={blocked} onClick={() => void next()}
            className="h-[60px] flex-1 rounded-full border-0 bg-acc text-[18px] font-extrabold text-onacc disabled:opacity-40">
            {busy ? t('setup.working') : step === 3 ? t('common.done') : t('setup.continue')}
          </button>
        </div>
      </GardenSheet>
    </ToastProvider>
  );
}
