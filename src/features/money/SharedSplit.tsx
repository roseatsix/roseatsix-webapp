import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { Check, Link2Off } from 'lucide-react';
import type { ShareSnapshot } from '../../domain/share';
import { firestore } from '../../firebase/init';
import { fmtDate, fmtMoney, fmtNumber } from '../../i18n/format';
import { readShare } from '../../sync/shares';

/** Public read-only page for a shared split: /s/:id#key. No sign-in. */
export function SharedSplit() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [state, setState] = useState<{ snap: ShareSnapshot; expiresAt: number } | null | undefined>(undefined);
  useEffect(() => {
    const key = location.hash.slice(1);
    if (!key) return setState(null);
    void readShare(firestore, id, key).then(setState);
  }, [id]);

  if (state === undefined) return null;
  if (state === null)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg p-8 text-center text-ink">
        <Link2Off size={40} className="text-mut" />
        <p className="m-0 text-[17px] font-bold">{t('splits.linkGone')}</p>
      </main>
    );
  const s = state.snap;
  const money = (n: number) => fmtMoney(n, s.currency);
  return (
    <main className="min-h-dvh bg-bg text-ink">
      <div className="mx-auto max-w-[560px] px-[22px] pt-10 pb-16">
        <div className="text-[15px] font-bold text-mut">{fmtDate(s.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <h1 className="m-0 mt-1 text-[30px] font-extrabold tracking-[-0.03em]">{s.title}</h1>
        <div className="tnum mt-2 text-[40px] font-extrabold tracking-[-0.04em]">{money(s.total)}</div>

        <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('splits.people')}</h2>
        <section className="rounded-[26px] bg-card px-[18px] py-1.5">
          {s.people.map((p, i) => (
            <div key={i} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{p.me ? t('splits.organiser') : p.name}</span>
                {!p.me && <span className={`mt-px inline-flex items-center gap-1 text-[13px] ${p.paid ? 'text-ok' : 'text-mut'}`}>{p.paid && <Check size={14} />}{t(p.paid ? 'splits.paid' : 'splits.notPaid')}</span>}
              </span>
              <span className="tnum text-[16px] font-bold">{money(p.amount)}</span>
            </div>
          ))}
        </section>

        {s.shops.map((shop, i) => (
          <div key={i}>
            <h2 className="mt-7 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{shop.name || t('splits.items')}</h2>
            <section className="rounded-[26px] bg-card px-[18px] py-1.5">
              {shop.items.map((it, j) => (
                <div key={j} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{it.qty > 1 ? `${it.name} × ${it.qty}` : it.name}</span>
                    <span className="mt-px block truncate text-[13px] text-mut">{it.people.join(', ')}</span>
                  </span>
                  <span className="tnum text-[15px] font-bold">{fmtNumber(it.price)}</span>
                </div>
              ))}
              {[['splits.tax', shop.tax], ['splits.service', shop.service], ['splits.discount', -shop.discount]].filter(([, v]) => v).map(([k, v]) => (
                <div key={k as string} className="flex min-h-12 items-center border-0 border-b border-solid border-ln text-[15px] font-bold text-mut last:border-b-0">
                  <span className="flex-1">{t(k as string)}</span>
                  <span className="tnum">{fmtNumber(Math.round(v as number))}</span>
                </div>
              ))}
            </section>
          </div>
        ))}
        <p className="mt-8 text-[13px] text-mut">{t('splits.expires', { date: fmtDate(state.expiresAt, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
      </div>
    </main>
  );
}
