import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVault } from '../app/session';
import { Card, Centered, Field, Pill, ScreenHeader } from '../components/ui';
import { createKeyring, type NewKeyring } from '../crypto/keyring';

export const MIN_PASSPHRASE = 10;

export function Setup() {
  const { t } = useTranslation();
  const vault = useVault();
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState<NewKeyring | null>(null);
  const [written, setWritten] = useState(false);

  const tooShort = pass.length > 0 && pass.length < MIN_PASSPHRASE;
  const mismatch = pass2.length > 0 && pass !== pass2;
  const canCreate = pass.length >= MIN_PASSPHRASE && pass === pass2 && !busy;

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      setPending(await createKeyring(pass));
    } catch (e) {
      setErr(t('setup.failed', { msg: String(e) }));
    } finally {
      setBusy(false);
    }
  };

  // The keyring is uploaded only after the recovery words were shown and confirmed.
  const finish = async () => {
    if (!pending) return;
    if (!navigator.onLine) return setErr(t('setup.needsNetwork'));
    setBusy(true);
    setErr(null);
    try {
      await vault.remote.putKeyring(pending.doc, false);
      await vault.unlocked(pending.dataKey);
    } catch (e) {
      setErr(t('setup.failed', { msg: e instanceof Error ? e.message : String(e) }));
      setBusy(false);
    }
  };

  if (pending)
    return (
      <Centered>
        <ScreenHeader title={t('setup.recoveryTitle')} />
        <p className="m-0 px-1 text-[15px] text-muted">{t('setup.recoveryNote')}</p>
        <Card large className="p-4">
          <ol className="m-0 grid list-none grid-cols-3 gap-x-3 gap-y-2 p-0">
            {pending.recoveryWords.map((w, i) => (
              <li key={i} className="flex items-baseline gap-1.5 text-[16px]">
                <span className="tabular w-5 text-right text-[12px] text-muted">{i + 1}</span>
                <span className="font-bold">{w}</span>
              </li>
            ))}
          </ol>
        </Card>
        <p className="m-0 px-1 text-[14px] font-bold text-hol">{t('setup.warning')}</p>
        <label className="flex min-h-11 items-center gap-3 px-1 text-[16px]">
          <input type="checkbox" className="size-6 accent-[var(--accent)]" checked={written} onChange={(e) => setWritten(e.target.checked)} />
          {t('setup.confirmWritten')}
        </label>
        <Pill onClick={finish} disabled={!written || busy}>
          {busy ? t('setup.saving') : t('setup.finish')}
        </Pill>
        {err && <p className="m-0 px-1 text-[14px] font-bold text-hol">{err}</p>}
      </Centered>
    );

  return (
    <Centered>
      <ScreenHeader title={t('setup.title')} />
      <Card large className="flex flex-col gap-4 p-4">
        <Field label={t('setup.passphrase')} type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)}
          hint={t('setup.minLength', { n: MIN_PASSPHRASE })} error={tooShort ? t('setup.minLength', { n: MIN_PASSPHRASE }) : undefined} />
        <Field label={t('setup.confirm')} type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)}
          error={mismatch ? t('setup.mismatch') : undefined} />
        <p className="m-0 px-1 text-[14px] text-muted">{t('setup.separate')}</p>
        <p className="m-0 px-1 text-[14px] font-bold text-hol">{t('setup.warning')}</p>
        <Pill onClick={create} disabled={!canCreate}>
          {busy ? t('setup.deriving') : t('setup.create')}
        </Pill>
        {err && <p className="m-0 px-1 text-[14px] font-bold text-hol">{err}</p>}
      </Card>
    </Centered>
  );
}
