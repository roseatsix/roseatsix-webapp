import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Fingerprint, KeyRound, LockOpen } from 'lucide-react';
import { useVault } from '../../app/session';
import { Button, fieldInput } from '../../components/ui';
import { verifyPassphrase, WrongSecretError } from '../../crypto/keyring';
import { checkPasskey } from '../../crypto/passkey';
import { useLock } from '../security/lock';
import { loadKeyring } from '../security/LockScreen';
import { openVault, useVaultOpen } from './data';

/** V03: the content shows only after Face ID / fingerprint (when set up) or the passphrase. */
export function VaultGate({ title, children }: { title: string; children: ReactNode }) {
  const open = useVaultOpen();
  return open ? <>{children}</> : <Unlock title={title} />;
}

function Unlock({ title }: { title: string }) {
  const { t } = useTranslation();
  const { db, remote } = useVault();
  const { prefs } = useLock();
  const bio = prefs.mode === 'bio' && !!prefs.credId;
  const [pass, setPass] = useState(!bio);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<boolean>, wrong: string) => {
    setBusy(true);
    setErr(null);
    try {
      if (await fn()) return openVault();
      setErr(wrong);
    } catch (e) {
      setErr(e instanceof WrongSecretError ? wrong : e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => verifyPassphrase(await loadKeyring(db, remote, t('lock.needsNetwork')), text), t('unlock.wrong'));
  };
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center px-2 text-center">
      {bio && !pass ? (
        <button type="button" disabled={busy} aria-label={t('lock.unlock')} onClick={() => void run(() => checkPasskey(prefs.credId!), t('lock.bioFailed'))}
          className="flex size-[88px] items-center justify-center rounded-full border-0 bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] p-0 text-acc disabled:opacity-50">
          <Fingerprint size={48} />
        </button>
      ) : (
        <span className="flex size-[88px] items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--acc)_14%,var(--card))] text-acc"><KeyRound size={44} /></span>
      )}
      <div className="mt-5 text-[22px] font-extrabold tracking-[-0.02em]">{t('vault.unlockX', { title })}</div>
      {pass ? (
        <form className="mt-5 flex w-full max-w-[380px] flex-col gap-3" onSubmit={submit}>
          <label className="flex h-[58px] items-center gap-3 rounded-[20px] bg-(--in) px-4 text-mut">
            <KeyRound size={22} />
            <input type="password" autoComplete="current-password" autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={t('lock.passphrase')} placeholder={t('lock.passphrase')} className={fieldInput} />
          </label>
          <Button size="lg" full icon={LockOpen} type="submit" disabled={busy || !text.trim()}>{t('lock.unlock')}</Button>
          {bio && <Button variant="soft" full icon={Fingerprint} type="button" onClick={() => { setPass(false); setErr(null); }}>{t('vault.useBio')}</Button>}
        </form>
      ) : (
        <button type="button" onClick={() => { setPass(true); setErr(null); }} className="mt-4 flex min-h-11 items-center gap-2 border-0 bg-transparent px-3 text-[16px] font-bold text-ink">
          <KeyRound size={20} />{t('vault.usePassphrase')}
        </button>
      )}
      {err && <p role="alert" className="m-0 mt-3 text-[14px] font-bold text-bad">{err}</p>}
    </div>
  );
}
