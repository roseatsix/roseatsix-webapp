import { useTranslation } from 'react-i18next';
import { Copy, Download, KeyRound, Printer } from 'lucide-react';
import { useToast } from '../../app/toast';
import { strength } from './strength';

/** 24 numbered words in three columns (Setup step 3, ST06). */
export function RecoveryGrid({ words }: { words: string[] }) {
  return (
    <ol className="m-0 grid list-none grid-cols-3 gap-1.5 p-0">
      {words.map((w, i) => (
        <li key={i} className="flex h-9 items-baseline gap-1.5 overflow-hidden rounded-xl bg-(--in) px-2.5 pt-[9px] text-[14px] font-bold whitespace-nowrap">
          <span className="tnum w-[18px] shrink-0 text-[11px] text-mut">{i + 1}</span>
          {w}
        </li>
      ))}
    </ol>
  );
}

const numbered = (words: string[]) => words.map((w, i) => `${i + 1}. ${w}`).join('\n');

/** Copy, Print, Save for the recovery words. */
export function RecoveryActions({ words }: { words: string[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const copy = async () => {
    await navigator.clipboard.writeText(words.join(' '));
    toast({ text: t('recovery.copied') });
  };
  const print = () => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0';
    document.body.appendChild(f);
    const d = f.contentDocument!;
    d.title = t('recovery.title');
    const h = d.createElement('h1');
    h.textContent = `${t('app.name')} · ${t('recovery.title')}`;
    const pre = d.createElement('pre');
    pre.style.cssText = 'font:16px/1.8 monospace;columns:3';
    pre.textContent = numbered(words);
    d.body.append(h, pre);
    f.contentWindow!.print();
    setTimeout(() => f.remove(), 1000);
  };
  const save = () => {
    const url = URL.createObjectURL(new Blob([`${t('app.name')} · ${t('recovery.title')}\n\n${numbered(words)}\n`], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'roseatsix-recovery-key.txt' });
    a.click();
    URL.revokeObjectURL(url);
  };
  const b = 'flex h-12 flex-1 items-center justify-center gap-2 rounded-full border-0 bg-(--in) text-[15px] font-bold text-ink';
  return (
    <div className="mt-3.5 flex gap-2">
      <button type="button" className={b} onClick={() => void copy()}><Copy size={20} />{t('recovery.copy')}</button>
      <button type="button" className={b} onClick={print}><Printer size={20} />{t('recovery.print')}</button>
      <button type="button" className={b} onClick={save}><Download size={20} />{t('recovery.save')}</button>
    </div>
  );
}

/** Password field in the inner-card style with a key icon. */
export function PassField({ value, onChange, label, autoFocus, autoComplete = 'new-password' }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean; autoComplete?: string }) {
  return (
    <label className="flex h-[58px] items-center gap-3 rounded-[20px] bg-(--in) px-4 text-mut">
      <KeyRound size={22} />
      <input type="password" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={label} autoFocus={autoFocus} autoComplete={autoComplete}
        className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-ink outline-none" />
    </label>
  );
}

const TONE = ['var(--ln)', 'var(--bad)', 'var(--warn)', 'var(--ok)', 'var(--ok)'];
/** Four bars and a label (Setup step 2, ST05). */
export function StrengthMeter({ pass }: { pass: string }) {
  const { t } = useTranslation();
  const s = strength(pass);
  if (!s) return null;
  return (
    <div className="mt-[18px]">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i <= s ? TONE[s] : 'var(--ln)' }} />)}
      </div>
      <div className="mt-2 text-[14px] font-bold" style={{ color: TONE[s] }}>{t(`strength.${s}`)}</div>
    </div>
  );
}
