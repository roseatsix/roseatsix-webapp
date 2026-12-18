import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Check, Currency, Fullscreen, KeyRound, Lock, RefreshCw, Timer } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useToast } from '../../app/toast';
import { Button, FieldCard, fieldInput, Group, Row } from '../../components/ui';
import { renewRecovery, revealRecovery, rewrapPassphrase, verifyPassphrase, type KeyringDoc } from '../../crypto/keyring';
import { createPasskey, passkeySupported } from '../../crypto/passkey';
import { MIN_PASSPHRASE } from '../../screens/Setup';
import { cacheKeyring, cachedKeyring } from '../security/keyringCache';
import { AUTO_LOCK_OPTIONS, useLock } from '../security/lock';
import { RecoveryActions, RecoveryGrid } from '../security/parts';
import { strength } from '../security/strength';
import { autoLockLabel, bioName, ChoiceSheet } from './common';

/** The latest keyring: from the server when online (and cache it), else this device's copy. */
async function freshKeyring(vault: ReturnType<typeof useReady>): Promise<KeyringDoc | null> {
  if (navigator.onLine) {
    const k = await vault.remote.getKeyring().catch(() => null);
    if (k) {
      await cacheKeyring(vault.db, k);
      return k;
    }
  }
  return cachedKeyring(vault.db);
}

/** ST04: how to unlock, passphrase, recovery key, auto-lock, lock now. */
export function SecurityPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { prefs, setPrefs, lock } = useLock();
  const [sheet, setSheet] = useState<'unlock' | 'auto' | null>(null);
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => void passkeySupported().then(setBioOk), []);
  const bio = prefs.mode === 'bio' && !!prefs.credId;

  const pick = async (mode: 'bio' | 'pass') => {
    try {
      if (mode === 'bio') await setPrefs({ ...prefs, mode, credId: await createPasskey() });
      else await setPrefs({ ...prefs, mode, credId: undefined });
    } catch (e) {
      toast({ text: t('lock.bioFailed') + (e instanceof Error && e.message ? ` (${e.message})` : '') }, 5000);
    }
  };

  return (
    <SubPage narrow title={t('settings.security')} back="/settings">
      <Group>
        <Row icon={Fullscreen} title={t('lock.unlockTitle')} value={bio ? bioName(t) : t('lock.passphrase')} chevron onClick={() => setSheet('unlock')} />
        <Row icon={KeyRound} title={t('lock.passphrase')} value={t('security.change')} chevron to="/settings/security/passphrase" />
        <Row icon={Currency} title={t('recovery.title')} value={t('security.view')} chevron to="/settings/security/recovery" />
        <Row icon={Timer} title={t('lock.autoLock')} value={autoLockLabel(t, prefs.after)} chevron onClick={() => setSheet('auto')} />
      </Group>
      <Button full variant="soft" icon={Lock} className="mt-2.5" onClick={lock}>{t('lock.lockNow')}</Button>
      {sheet === 'unlock' && (
        <ChoiceSheet title={t('lock.unlockTitle')} value={(bio ? 'bio' : 'pass') as 'bio' | 'pass'} onClose={() => setSheet(null)} onPick={(m) => void pick(m)}
          options={[...(bioOk ? [{ value: 'bio' as const, label: t('lock.bio') }] : []), { value: 'pass' as const, label: t('lock.passOnly') }]} />
      )}
      {sheet === 'auto' && (
        <ChoiceSheet title={t('lock.autoLock')} value={prefs.after} onClose={() => setSheet(null)} onPick={(after) => void setPrefs({ ...prefs, after })}
          options={AUTO_LOCK_OPTIONS.map((a) => ({ value: a, label: autoLockLabel(t, a) }))} />
      )}
    </SubPage>
  );
}

function PassCard({ label, value, onChange, autoFocus, autoComplete = 'new-password' }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; autoComplete?: string }) {
  return (
    <FieldCard label={label}>
      <input type="password" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} autoFocus={autoFocus} autoComplete={autoComplete} className={fieldInput} />
    </FieldCard>
  );
}

const TONE = ['var(--ln)', 'var(--bad)', 'var(--warn)', 'var(--ok)', 'var(--ok)'];

/** ST05: change the passphrase (needs a connection: the keyring lives on the server). */
export function PassphrasePage() {
  const { t } = useTranslation();
  const vault = useReady();
  const toast = useToast();
  const navigate = useNavigate();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const s = strength(next);
  const ok = cur && next.length >= MIN_PASSPHRASE && next === again && !busy;

  const save = async () => {
    if (!navigator.onLine) return setErr(t('lock.needsNetwork'));
    setBusy(true);
    setErr(null);
    try {
      const doc = await freshKeyring(vault);
      if (!doc) throw new Error('keyring-missing');
      if (!(await verifyPassphrase(doc, cur))) {
        setErr(t('unlock.wrong'));
        return setBusy(false);
      }
      const updated = await rewrapPassphrase(doc, { passphrase: cur }, next);
      await vault.remote.putKeyring(updated, true);
      await cacheKeyring(vault.db, updated);
      toast({ text: t('capture.saved') });
      navigate('/settings/security', { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <SubPage narrow title={t('lock.passphrase')} back="/settings/security"
      footer={<Button size="lg" full icon={Check} disabled={!ok} onClick={() => void save()}>{busy ? t('setup.working') : t('common.save')}</Button>}>
      <PassCard label={t('security.current')} value={cur} onChange={setCur} autoFocus autoComplete="current-password" />
      <div className="h-2.5" />
      <PassCard label={t('security.new')} value={next} onChange={setNext} />
      {s > 0 && (
        <>
          <div className="mt-3 mb-1 h-2 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${TONE[s]} 16%, var(--sf))` }}>
            <div className="h-full rounded-full" style={{ width: `${[0, 25, 50, 80, 100][s]}%`, background: TONE[s] }} />
          </div>
          <div className="text-[13px] font-bold text-mut">{t(`strength.${s}`)}</div>
        </>
      )}
      {next.length > 0 && next.length < MIN_PASSPHRASE && <div className="mt-1 text-[13px] font-bold text-mut">{t('setup.minLength', { n: MIN_PASSPHRASE })}</div>}
      <div className="h-3.5" />
      <PassCard label={t('security.repeat')} value={again} onChange={setAgain} />
      {again.length > 0 && next !== again && <div className="mt-2 text-[13px] font-bold text-bad">{t('setup.mismatch')}</div>}
      {err && <p role="alert" className="m-0 mt-3 text-[14px] font-bold text-bad">{err}</p>}
    </SubPage>
  );
}

/** ST06: the recovery key words. Keyrings made before the words were kept get new words (needs the passphrase). */
export function RecoveryPage() {
  const { t } = useTranslation();
  const vault = useReady();
  const [words, setWords] = useState<string[] | null | undefined>(undefined);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const doc = await freshKeyring(vault);
      setWords(doc ? await revealRecovery(doc, vault.key).catch(() => null) : null);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renew = async () => {
    if (!navigator.onLine) return setErr(t('lock.needsNetwork'));
    setBusy(true);
    setErr(null);
    try {
      const doc = await freshKeyring(vault);
      if (!doc) throw new Error('keyring-missing');
      if (!(await verifyPassphrase(doc, pass))) {
        setErr(t('unlock.wrong'));
        return setBusy(false);
      }
      const r = await renewRecovery(doc, pass, vault.key);
      await vault.remote.putKeyring(r.doc, true);
      await cacheKeyring(vault.db, r.doc);
      setWords(r.recoveryWords);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return (
    <SubPage narrow title={t('recovery.title')} back="/settings/security">
      {words && (
        <>
          <RecoveryGrid words={words} />
          <RecoveryActions words={words} />
        </>
      )}
      {words === null && (
        <form onSubmit={(e) => { e.preventDefault(); void renew(); }}>
          <PassCard label={t('lock.passphrase')} value={pass} onChange={setPass} autoFocus autoComplete="current-password" />
          {err && <p role="alert" className="m-0 mt-3 text-[14px] font-bold text-bad">{err}</p>}
          <Button type="submit" full size="lg" icon={RefreshCw} className="mt-3" disabled={!pass || busy}>{busy ? t('setup.working') : t('recovery.renew')}</Button>
        </form>
      )}
    </SubPage>
  );
}
