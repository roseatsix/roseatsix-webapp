import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVault } from '../app/session';
import { Card, Centered, Field, Pill, ScreenHeader } from '../components/ui';
import { rewrapPassphrase, unlockWithPassphrase, unlockWithRecovery, WrongSecretError, type KeyringDoc } from '../crypto/keyring';
import { normalizeWords } from '../crypto/recovery';
import { MIN_PASSPHRASE } from './Setup';

export function Unlock({ keyring }: { keyring: KeyringDoc }) {
  const { t } = useTranslation();
  const vault = useVault();
  const [mode, setMode] = useState<'pass' | 'recovery'>('pass');
  const [pass, setPass] = useState('');
  const [words, setWords] = useState('');
  const [newPass, setNewPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const wordCount = normalizeWords(words).split(' ').filter(Boolean).length;

  const run = async (fn: () => Promise<void>, wrongMsg: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof WrongSecretError ? wrongMsg : t('unlock.failed', { msg: e instanceof Error ? e.message : String(e) }));
      setBusy(false);
    }
  };

  const unlock = () => run(async () => vault.unlocked(await unlockWithPassphrase(keyring, pass)), t('unlock.wrong'));

  const recover = () =>
    run(async () => {
      const key = await unlockWithRecovery(keyring, words);
      const next = await rewrapPassphrase(keyring, { recoveryWords: words }, newPass);
      await vault.remote.putKeyring(next, true);
      await vault.unlocked(key);
    }, t('unlock.wrongRecovery'));

  return (
    <Centered>
      <ScreenHeader title={t('unlock.title')} kicker={t('unlock.subtitle')} />
      <Card large className="flex flex-col gap-4 p-4">
        {mode === 'pass' ? (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void unlock(); }}>
            <Field label={t('unlock.passphrase')} type="password" autoComplete="current-password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} />
            <Pill type="submit" disabled={!pass || busy}>{busy ? t('unlock.unlocking') : t('unlock.unlock')}</Pill>
          </form>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void recover(); }}>
            <label className="flex flex-col gap-1.5">
              <span className="px-1 text-[13px] font-bold text-muted">{t('unlock.recoveryWords')}</span>
              <textarea value={words} onChange={(e) => setWords(e.target.value)} rows={5} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                className="rounded-[18px] border border-border bg-fill p-4 text-[16px] outline-none focus:border-accent" />
              <span className="tabular px-1 text-[13px] text-muted">{t('unlock.invalidWords', { n: wordCount })}</span>
            </label>
            <Field label={t('unlock.newPassphrase')} type="password" autoComplete="new-password" value={newPass} onChange={(e) => setNewPass(e.target.value)}
              hint={t('setup.minLength', { n: MIN_PASSPHRASE })} />
            <Pill type="submit" disabled={wordCount !== 24 || newPass.length < MIN_PASSPHRASE || busy}>
              {busy ? t('unlock.unlocking') : t('unlock.recover')}
            </Pill>
          </form>
        )}
        {err && <p className="m-0 px-1 text-[14px] font-bold text-hol">{err}</p>}
        <Pill variant="ghost" onClick={() => { setMode(mode === 'pass' ? 'recovery' : 'pass'); setErr(null); }}>
          {mode === 'pass' ? t('unlock.useRecovery') : t('unlock.usePassphrase')}
        </Pill>
      </Card>
    </Centered>
  );
}
