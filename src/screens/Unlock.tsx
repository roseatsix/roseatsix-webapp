import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Currency, LockOpen } from 'lucide-react';
import { useVault } from '../app/session';
import { rewrapPassphrase, unlockWithPassphrase, unlockWithRecovery, WrongSecretError, type KeyringDoc } from '../crypto/keyring';
import { normalizeWords } from '../crypto/recovery';
import { cacheKeyring, touchActive } from '../features/security/lock';
import { GardenSheet } from '../features/security/LockScreen';
import { PassField } from '../features/security/parts';
import { MIN_PASSPHRASE } from './Setup';

const big = 'flex h-16 w-full items-center justify-center gap-2.5 rounded-full border-0 bg-acc text-[18px] font-extrabold text-onacc disabled:opacity-40';
const soft = 'flex h-14 w-full items-center justify-center gap-2.5 rounded-full border-0 bg-bg text-[16px] font-bold text-ink';

/** A new device: unlock with the passphrase, or the recovery key plus a new passphrase. */
export function Unlock({ keyring }: { keyring: KeyringDoc }) {
  const { t } = useTranslation();
  const vault = useVault();
  const [mode, setMode] = useState<'pass' | 'rec'>('pass');
  const [pass, setPass] = useState('');
  const [words, setWords] = useState('');
  const [newPass, setNewPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const wordCount = normalizeWords(words).split(' ').filter(Boolean).length;

  const run = async (fn: () => Promise<void>, wrong: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof WrongSecretError ? wrong : t('unlock.failed', { msg: e instanceof Error ? e.message : String(e) }));
      setBusy(false);
    }
  };
  const done = async (doc: KeyringDoc, key: CryptoKey) => {
    await cacheKeyring(vault.db, doc);
    touchActive();
    await vault.unlocked(key);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'pass') void run(async () => done(keyring, await unlockWithPassphrase(keyring, pass)), t('unlock.wrong'));
    else
      void run(async () => {
        const key = await unlockWithRecovery(keyring, words);
        const next = await rewrapPassphrase(keyring, { recoveryWords: words }, newPass);
        await vault.remote.putKeyring(next, true);
        await done(next, key);
      }, t('unlock.wrongRecovery'));
  };

  return (
    <GardenSheet top={360} icon={112}>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-3 overflow-y-auto px-[22px] pt-[34px] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="mb-3 text-center text-[30px] font-extrabold tracking-[-.03em]">{t('app.name')}</div>
        {mode === 'pass' ? (
          <div className="[--in:var(--bg)]"><PassField value={pass} onChange={setPass} label={t('lock.passphrase')} autoFocus autoComplete="current-password" /></div>
        ) : (
          <>
            <label className="flex gap-3 rounded-[20px] bg-bg p-4 text-mut">
              <Currency size={22} />
              <textarea rows={4} autoFocus value={words} onChange={(e) => setWords(e.target.value)} aria-label={t('lock.recovery')} placeholder={t('lock.words24')}
                autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 resize-none border-0 bg-transparent text-[17px] text-ink outline-none" />
            </label>
            <span className="tnum px-1 text-[13px] font-bold text-mut">{t('unlock.invalidWords', { n: wordCount })}</span>
            <div className="[--in:var(--bg)]"><PassField value={newPass} onChange={setNewPass} label={t('unlock.newPassphrase')} /></div>
            {newPass.length > 0 && newPass.length < MIN_PASSPHRASE && <span className="px-1 text-[13px] font-bold text-mut">{t('setup.minLength', { n: MIN_PASSPHRASE })}</span>}
          </>
        )}
        {err && <p role="alert" className="m-0 px-1 text-[14px] font-bold text-bad">{err}</p>}
        <button type="submit" className={big} disabled={busy || (mode === 'pass' ? !pass : wordCount !== 24 || newPass.length < MIN_PASSPHRASE)}>
          <LockOpen size={24} />{busy ? t('unlock.unlocking') : t('lock.unlock')}
        </button>
        <button type="button" className={soft} onClick={() => { setMode(mode === 'pass' ? 'rec' : 'pass'); setErr(null); }}>
          {mode === 'pass' ? <><Currency size={22} />{t('lock.recovery')}</> : <><ArrowLeft size={22} />{t('common.back')}</>}
        </button>
      </form>
    </GardenSheet>
  );
}
