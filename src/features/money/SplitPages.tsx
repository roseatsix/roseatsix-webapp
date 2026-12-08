import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowRight, Check, ChevronRight, Copy, ImageDown, Minus, PenLine, Plus, Share2, Store, Trash2, UserMinus, Users, X } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady, useUser } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, IconButton, MoreLink, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import { CATEGORY_PALETTE } from '../../domain/types';
import { computeSplit, currencyDigits, iOwe, isSettled, ME, owedToMe, parseAmount, payerOf, settle, type Person, type Split, type SplitItem, type SplitShop, type Transaction } from '../../domain/money';
import { shareText, snapshotOf } from '../../domain/share';
import { fmtDate, fmtDay, fmtMoney, fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { renderSplitImage } from './splitImage';
import { usePeople, useSplit, useSplits } from './data';
import { BigNumber, MoneyCard, shortDate } from './parts';

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const avatarColour = (id: string) => (id === ME ? '#E0527A' : CATEGORY_PALETTE[hash(id) % CATEGORY_PALETTE.length]);

export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white" style={{ width: size, height: size, background: avatarColour(id), fontSize: size * 0.4 }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** Contact names, with Me translated. */
function useNames() {
  const { t } = useTranslation();
  const people = usePeople();
  return (id: string) => (id === ME ? t('splits.me') : (people.byId.get(id)?.data.name ?? '?'));
}

/** For what others see (photo, text): your first name instead of "Me". */
function useOutsideNames() {
  const { t } = useTranslation();
  const names = useNames();
  const user = useUser() as { displayName?: string | null } | null | undefined;
  const mine = user?.displayName?.trim().split(/\s+/)[0] || t('splits.me');
  return (id: string) => (id === ME ? mine : names(id));
}

/** "You pay Budi", "Aisyah pays you", "Aisyah pays Budi". */
function usePaysLabel() {
  const { t } = useTranslation();
  const names = useNames();
  return (from: string, to: string) => (from === ME ? t('splits.youPay', { to: names(to) }) : to === ME ? t('splits.paysYou', { from: names(from) }) : t('splits.pays', { from: names(from), to: names(to) }));
}

/** Share photo and Copy text for a split (M08, Money tab). */
function useShareActions(rec: LocalRecord<Split>) {
  const { t } = useTranslation();
  const toast = useToast();
  const names = useOutsideNames();
  const [busy, setBusy] = useState(false);
  const s = rec.data;
  const digits = currencyDigits(s.currency);
  const money = (n: number) => fmtMoney(n, s.currency);
  const snap = () => snapshotOf(s, names, digits);
  const labels = { total: t('splits.total'), paid: t('splits.paid'), paidBy: (name: string) => t('splits.paidBy', { name }), pays: (from: string, to: string) => t('splits.pays', { from, to }) };
  return {
    busy,
    async photo() {
      if (busy) return;
      setBusy(true);
      try {
        const blob = await renderSplitImage(snap(), {
          ...labels, date: fmtDate(s.date, { day: 'numeric', month: 'long', year: 'numeric' }), settle: t('splits.settleUp'), shares: t('splits.shares'),
          tax: t('splits.tax'), service: t('splits.service'), discount: t('splits.discount'), nobody: t('splits.nobody')
        }, money, fmtNumber);
        const file = new File([blob], `${(s.title || 'split').replace(/[^\p{L}\p{N}]+/gu, '-')}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: s.title }).catch(() => undefined);
        } else {
          const url = URL.createObjectURL(file);
          const a = document.createElement('a');
          a.href = url;
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
          toast({ text: t('splits.photoSaved') });
        }
      } finally {
        setBusy(false);
      }
    },
    async text() {
      const txt = shareText(snap(), money, labels);
      try {
        await navigator.clipboard.writeText(txt);
        toast({ text: t('splits.textCopied') });
      } catch {
        toast({ text: txt.slice(0, 80) });
      }
    }
  };
}

function ShareButtons({ rec, compact }: { rec: LocalRecord<Split>; compact?: boolean }) {
  const { t } = useTranslation();
  const share = useShareActions(rec);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;
  return (
    <div className="flex flex-wrap gap-2.5">
      <Button icon={canShare ? Share2 : ImageDown} disabled={share.busy} className={compact ? 'h-12' : 'flex-1'} onClick={() => void share.photo()}>{t('splits.sharePhoto')}</Button>
      <Button variant="soft" icon={Copy} className={`${compact ? 'h-12 bg-bg' : 'flex-1'}`} onClick={() => void share.text()}>{t('splits.copyText')}</Button>
    </div>
  );
}

/** Each person's share of the bill. */
function SharesList({ rec }: { rec: LocalRecord<Split> }) {
  const { t } = useTranslation();
  const names = useNames();
  const s = rec.data;
  const r = computeSplit(s, currencyDigits(s.currency));
  return (
    <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
      {s.people.map((p) => {
        const paidShops = s.shops.filter((sh) => payerOf(sh) === p && sh.items.length > 0);
        return (
          <div key={p} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
            <Avatar id={p} name={names(p)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{names(p)}</span>
              {paidShops.length > 0 && <span className="mt-px block truncate text-[13px] text-mut">{t('splits.paidFor', { shops: paidShops.map((x) => x.name || t('splits.shop')).join(', ') })}</span>}
            </span>
            <span className="tnum text-[15px] font-bold whitespace-nowrap">{fmtMoney(r.byPerson.get(p) ?? 0, s.currency)}</span>
          </div>
        );
      })}
    </section>
  );
}

/** Who pays whom: tap a transfer to mark it paid / not paid. */
function SettleList({ rec }: { rec: LocalRecord<Split> }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const names = useNames();
  const pays = usePaysLabel();
  const s = rec.data;
  const transfers = settle(s, currencyDigits(s.currency));
  const toggle = (from: string, to: string, paid: boolean) => {
    const same = (x: Split['payments'][number]) => x.personId === from && (x.to ?? ME) === to;
    void repo.put<Split>('splits', rec.id, { ...s, payments: paid ? s.payments.filter((x) => !same(x)) : [...s.payments, { personId: from, to, paidAt: Date.now() }] });
  };
  if (transfers.length === 0) return <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('splits.nothingToSettle')}</p>;
  return (
    <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
      {transfers.map((x) => (
        <button key={`${x.from}>${x.to}`} type="button" aria-pressed={x.paid} onClick={() => toggle(x.from, x.to, x.paid)}
          className="flex min-h-16 w-full items-center gap-2.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0">
          <Avatar id={x.from} name={names(x.from)} size={34} />
          <ArrowRight size={18} className="shrink-0 text-mut" />
          <Avatar id={x.to} name={names(x.to)} size={34} />
          <span className="min-w-0 flex-1 pl-1">
            <span className="block truncate text-[16px] font-semibold">{pays(x.from, x.to)}</span>
            <span className={`tnum mt-px inline-flex items-center gap-1 text-[13px] ${x.paid ? 'text-ok' : 'text-mut'}`}>{x.paid && <Check size={14} />}{t(x.paid ? 'splits.paid' : 'splits.notPaid')}</span>
          </span>
          <span className={`tnum text-[15px] font-bold whitespace-nowrap ${x.paid ? 'text-ok' : ''}`}>{fmtMoney(x.amount, s.currency)}</span>
        </button>
      ))}
    </section>
  );
}

/** "owed to you" or "you owe" for the split. */
function Balance({ s }: { s: Split }) {
  const { t } = useTranslation();
  const digits = currencyDigits(s.currency);
  const owed = owedToMe(s, digits);
  const owe = iOwe(s, digits);
  return owe > 0 && owed === 0
    ? <BigNumber value={fmtMoney(owe, s.currency)} sub={t('splits.youOwe')} />
    : <BigNumber value={fmtMoney(owed, s.currency)} sub={t('splits.owedToYou')} />;
}

const shopSub = (t: TFunction, shop: SplitShop, names: (id: string) => string) =>
  [t('splits.paidBy', { name: names(payerOf(shop)) }), t('splits.itemsN', { count: shop.items.length }), shop.taxPct || shop.servicePct ? t('splits.taxService') : ''].filter(Boolean).join(' · ');

/** Money tab, Splits segment: the latest open split, its shops and people. */
export function SplitsPane() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const splits = useSplits();
  const names = useNames();
  const open = splits.filter((s) => !isSettled(s.data));
  const cur = open[0] ?? splits[0];
  const buttons = (
    <div className="mt-[18px] mb-1.5 flex flex-wrap gap-2.5">
      <Button variant="soft" icon={Users} to="/money/splits">{t('splits.all')}</Button>
      <Button variant="soft" icon={Plus} to="/money/splits/new">{t('splits.new')}</Button>
    </div>
  );
  if (!cur) return buttons;
  const s = cur.data;
  const digits = currencyDigits(s.currency);
  const r = computeSplit(s, digits);
  const transfers = settle(s, digits);
  const card = (
    <MoneyCard>
      <Link to={`/money/splits/${cur.id}`} className="text-ink no-underline">
        <div className="text-[17px] font-bold">{s.title}</div>
        <div className="mt-0.5 text-[14px] text-mut">{t('splits.meta', { date: shortDate(s.date), shops: t('splits.shopsN', { count: s.shops.length }), people: t('splits.peopleN', { count: s.people.length }) })}</div>
      </Link>
      <Balance s={s} />
      <ShareButtons rec={cur} compact />
    </MoneyCard>
  );
  const lists = (
    <>
      <SectionTitle first={wide} title={t('splits.shops')} />
      {s.shops.map((shop) => {
        const sub = shop.items.reduce((a, i) => a + i.price, 0);
        const total = sub * (1 + (shop.taxPct + shop.servicePct) / 100) - shop.discount;
        return (
          <Link key={shop.id} to={`/money/splits/${cur.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
            <span className="flex w-[26px] shrink-0 justify-center text-acc"><Store size={22} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{shop.name}</span>
              <span className="tnum mt-px block truncate text-[13px] text-mut">{shopSub(t, shop, names)}</span>
            </span>
            <span className="tnum text-[15px] font-bold whitespace-nowrap">{fmtMoney(Math.round(total * 10 ** digits) / 10 ** digits, s.currency)}</span>
          </Link>
        );
      })}
      <SectionTitle title={t('splits.people')} />
      {s.people.map((p) => {
        const owes = transfers.some((x) => x.from === p && !x.paid);
        const gets = transfers.some((x) => x.to === p && !x.paid);
        return (
          <div key={p} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--acc)_16%,var(--card))] text-[16px] font-extrabold text-acc">{names(p).charAt(0).toUpperCase()}</span>
            <span className="flex-1 truncate text-[16px] font-semibold">{names(p)}</span>
            <span className="tnum text-[15px] font-bold">{fmtMoney(r.byPerson.get(p) ?? 0, s.currency)}</span>
            <span className={`inline-flex w-[92px] items-center justify-end gap-[5px] text-[13.5px] font-bold ${owes ? 'text-warn' : gets ? 'text-acc' : 'text-ok'}`}>
              {!owes && !gets && <Check size={16} />}
              {t(owes ? 'splits.owes' : gets ? 'splits.getsBack' : 'splits.settledUp')}
            </span>
          </div>
        );
      })}
    </>
  );
  if (wide)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-12 px-3">
        <div>{card}{buttons}</div>
        <div>{lists}</div>
      </div>
    );
  return <div>{card}{buttons}{lists}</div>;
}

/** M07: all splits. */
export function SplitsList() {
  const { t } = useTranslation();
  const splits = useSplits();
  const { settings } = useSettings();
  const currency = settings.currency || 'IDR';
  const open = splits.filter((s) => !isSettled(s.data));
  const settled = splits.filter((s) => isSettled(s.data));
  const owed = open.filter((s) => s.data.currency === currency).reduce((a, s) => a + owedToMe(s.data, currencyDigits(currency)), 0);
  const row = (s: LocalRecord<Split>, done: boolean) => (
    <Link key={s.id} to={`/money/splits/${s.id}`} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln text-ink no-underline last:border-b-0">
      <span className="flex w-[26px] shrink-0 justify-center text-acc">{done ? <Check size={22} /> : <Users size={22} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{s.data.title}</span>
        <span className="tnum mt-px block truncate text-[13px] text-mut">{`${shortDate(s.data.date)} · ${t('splits.peopleN', { count: s.data.people.length })}`}</span>
      </span>
      {!done && (() => {
        const d = currencyDigits(s.data.currency);
        const owe = iOwe(s.data, d);
        return <span className={`tnum text-[15px] font-bold whitespace-nowrap ${owe > 0 ? 'text-warn' : ''}`}>{fmtMoney(owe > 0 ? -owe : owedToMe(s.data, d), s.data.currency)}</span>;
      })()}
      <ChevronRight size={20} className="shrink-0 text-mut" />
    </Link>
  );
  return (
    <SubPage title={t('money.splits')} back="/money?seg=split"
      footer={<Button size="lg" full icon={Plus} to="/money/splits/new">{t('splits.new')}</Button>}>
      <div className="max-w-[640px]">
        <BigNumber value={fmtMoney(owed, currency)} sub={t('splits.owedToYou')} />
        <SectionTitle title={t('splits.open')} />
        {open.length === 0 && <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('splits.noneOpen')}</p>}
        {open.map((s) => row(s, false))}
        {settled.length > 0 && <SectionTitle title={t('splits.settled')} />}
        {settled.map((s) => row(s, true))}
      </div>
    </SubPage>
  );
}

/** M08 / MD3: one split. */
export function SplitDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const now = useNow();
  const wide = useIsDesktop();
  const { repo } = useReady();
  const rec = useSplit(id);
  const names = useNames();
  const [sheet, setSheet] = useState<'title' | 'delete' | null>(null);
  if (rec === undefined) return null;
  if (rec === null) return <SubPage title={t('money.splits')} back="/money/splits"><p className="text-mut">{t('common.notFound')}</p></SubPage>;
  const s = rec.data;
  const digits = currencyDigits(s.currency);
  const r = computeSplit(s, digits);
  const head = (
    <div>
      <div className="text-[15px] font-bold text-mut">{[s.shops.map((x) => x.name).join(', '), fmtDay(t, s.date, now)].filter(Boolean).join(' · ')}</div>
      <div className="tnum mt-1 mb-0.5 text-[40px] font-extrabold tracking-[-0.04em]">{fmtMoney(r.total, s.currency)}</div>
      <div className="tnum text-[14px] text-mut">
        {[t('splits.itemsAmt', { amount: fmtNumber(r.items) }), r.tax ? t('splits.taxAmt', { amount: fmtNumber(r.tax) }) : '', r.service ? t('splits.serviceAmt', { amount: fmtNumber(r.service) }) : '', r.discount ? t('splits.discountAmt', { amount: fmtNumber(r.discount) }) : ''].filter(Boolean).join(' · ')}
      </div>
      {r.unassigned > 0 && <div className="tnum mt-1 text-[14px] font-bold text-warn">{t('splits.unassigned', { amount: fmtMoney(r.unassigned, s.currency) })}</div>}
    </div>
  );
  const actions = (
    <>
      <IconButton icon={PenLine} label={t('common.edit')} onClick={() => setSheet('title')} />
      <IconButton icon={Trash2} label={t('common.delete')} onClick={() => setSheet('delete')} />
    </>
  );
  const sheets = (
    <>
      {sheet === 'title' && <TitleSheet rec={rec} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <ConfirmDialog title={t('splits.deleteQ')} confirm={t('common.delete')} onClose={() => setSheet(null)}
        onConfirm={() => {
          setSheet(null);
          void (async () => {
            await repo.remove('splits', rec.id);
            navigate('/money/splits', { replace: true });
          })();
        }} />}
    </>
  );

  if (wide)
    return (
      <SubPage title={s.title} back="/money?seg=split" actions={actions}>
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-8">
          <AssignMatrix rec={rec} />
          <div className="rounded-[30px] bg-card p-[26px] [--in:var(--bg)]">
            {head}
            <SectionTitle title={t('splits.settleUp')} />
            <SettleList rec={rec} />
            <SectionTitle title={t('splits.shares')} />
            <SharesList rec={rec} />
            <div className="mt-5"><ShareButtons rec={rec} /></div>
          </div>
        </div>
        {sheets}
      </SubPage>
    );

  return (
    <SubPage title={s.title} back="/money?seg=split" actions={actions}>
      {head}
      <SectionTitle title={t('splits.settleUp')} />
      <SettleList rec={rec} />
      <SectionTitle title={t('splits.shares')} />
      <SharesList rec={rec} />
      <SectionTitle title={t('splits.items')} action={<MoreLink to={`/money/splits/${rec.id}/assign`}>{t('splits.assign')}</MoreLink>} />
      <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
        {s.shops.flatMap((shop) => shop.items).map((it) => (
          <div key={it.id} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{it.qty > 1 ? `${it.name} × ${it.qty}` : it.name}</span>
              <span className="mt-px block truncate text-[13px] text-mut">
                {it.people.length === 0 ? t('splits.nobody') : it.people.length === s.people.length && s.people.length > 2 ? t('splits.everyone') : it.people.map((p) => (p.share === 1 ? names(p.personId) : `${names(p.personId)} × ${fmtNumber(p.share)}`)).join(', ')}
              </span>
            </span>
            <span className="tnum text-[15px] font-bold">{fmtNumber(it.price)}</span>
          </div>
        ))}
      </section>
      <div className="mt-6"><ShareButtons rec={rec} /></div>
      {sheets}
    </SubPage>
  );
}

function TitleSheet({ rec, onClose }: { rec: LocalRecord<Split>; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const [title, setTitle] = useState(rec.data.title);
  const [date, setDate] = useState(new Date(rec.data.date).toISOString().slice(0, 10));
  return (
    <Sheet onClose={onClose} label={t('splits.title')}>
      <SheetHeader title={t('common.edit')} onClose={onClose} />
      <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t('splits.title')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('money.date')}
        className="tnum h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <Button size="lg" full icon={Check} disabled={!title.trim()} onClick={() => {
        const [y, m, d] = date.split('-').map(Number);
        void repo.put<Split>('splits', rec.id, { ...rec.data, title: title.trim(), date: y ? new Date(y, m - 1, d, 12).getTime() : rec.data.date });
        onClose();
      }}>{t('common.save')}</Button>
    </Sheet>
  );
}

/** MD3 (desktop): items × people with checks; tapping a check assigns. */
function AssignMatrix({ rec }: { rec: LocalRecord<Split> }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const names = useNames();
  const s = rec.data;
  const r = computeSplit(s, currencyDigits(s.currency));
  const toggle = (shopId: string, itemId: string, p: string) => {
    const shops = s.shops.map((sh) => sh.id !== shopId ? sh : { ...sh, items: sh.items.map((it) => it.id !== itemId ? it : { ...it, people: it.people.some((x) => x.personId === p) ? it.people.filter((x) => x.personId !== p) : [...it.people, { personId: p, share: 1 }] }) });
    void repo.put<Split>('splits', rec.id, { ...s, shops });
  };
  return (
    <div className="rounded-[30px] bg-card px-3 py-3.5">
      <div className="flex items-center gap-3 px-[18px] pt-2 pb-3 text-[13px] font-bold text-mut">
        <span className="flex-1">{t('splits.items')}</span>
        {s.people.map((p) => <span key={p} className="flex w-11 justify-center"><Avatar id={p} name={names(p)} size={30} /></span>)}
        <span className="w-[100px] text-right">{t('splits.price')}</span>
      </div>
      {s.shops.map((shop) => shop.items.map((it) => (
        <div key={it.id} className="flex min-h-[60px] items-center gap-3 border-0 border-b border-solid border-ln px-[18px]">
          <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{it.qty > 1 ? `${it.name} × ${it.qty}` : it.name}</span>
          {s.people.map((p) => {
            const on = it.people.some((x) => x.personId === p);
            return (
              <button key={p} type="button" aria-pressed={on} aria-label={`${names(p)} · ${it.name}`} onClick={() => toggle(shop.id, it.id, p)}
                className="flex size-11 items-center justify-center border-0 bg-transparent p-0">
                <span className={`flex size-7 items-center justify-center rounded-full ${on ? 'bg-acc text-onacc' : 'border-2 border-solid border-ln'}`}>{on && <Check size={16} />}</span>
              </button>
            );
          })}
          <span className="tnum w-[100px] text-right text-[15px] font-bold">{fmtNumber(it.price)}</span>
        </div>
      )))}
      <div className="flex min-h-[60px] items-center gap-3 px-[18px] text-[15px] font-bold text-mut">
        <span className="flex-1">{s.shops.map((sh) => [sh.taxPct ? t('splits.taxPct', { n: sh.taxPct }) : '', sh.servicePct ? t('splits.servicePct', { n: sh.servicePct }) : ''].filter(Boolean).join(' · ')).filter(Boolean).join(' / ')}</span>
        <span className="tnum">{fmtMoney(r.tax + r.service - r.discount, s.currency)}</span>
      </div>
      <div className="px-[18px] pb-2">
        <Button variant="soft" icon={PenLine} className="bg-bg" to={`/money/splits/${rec.id}/assign`}>{t('splits.editItems')}</Button>
      </div>
    </div>
  );
}

// ---------- M09: assign / edit items ----------

const emptyShop = (name = ''): SplitShop => ({ id: newId(), name, items: [], taxPct: 0, servicePct: 0, discount: 0 });

/** M09: people chips, items per shop; tap an item, then names, to assign. `/money/splits/new`, `/money/splits/:id/assign`. */
export function SplitEditor() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { repo } = useReady();
  const toast = useToast();
  const { settings } = useSettings();
  const people = usePeople();
  const names = useNames();
  const [s, setS] = useState<Split | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ kind: 'person' } | { kind: 'shop'; shopId: string } | { kind: 'item'; shopId: string; itemId: string | null } | { kind: 'shares'; shopId: string; itemId: string } | null>(null);

  useEffect(() => {
    if (id) {
      void repo.get<Split>('splits', id).then((r) => r && !r.deleted && setS(r.data));
      return;
    }
    setS({ title: '', date: Date.now(), currency: settings.currency || 'IDR', people: [ME], shops: [emptyShop()], payments: [], tags: [], links: [], expenseId: null });
    setSheet({ kind: 'shop', shopId: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, repo]);
  useEffect(() => {
    if (s && sheet?.kind === 'shop' && sheet.shopId === '') setSheet({ kind: 'shop', shopId: s.shops[0].id });
  }, [s, sheet]);

  const selItem = useMemo(() => (s && sel ? s.shops.flatMap((sh) => sh.items.map((it) => ({ shopId: sh.id, it }))).find((x) => x.it.id === sel) : undefined), [s, sel]);
  if (!s) return null;
  const digits = currencyDigits(s.currency);
  const upd = (p: Partial<Split>) => setS({ ...s, ...p });
  const updShop = (shopId: string, f: (sh: SplitShop) => SplitShop) => upd({ shops: s.shops.map((sh) => (sh.id === shopId ? f(sh) : sh)) });
  const updItem = (shopId: string, itemId: string, f: (it: SplitItem) => SplitItem) => updShop(shopId, (sh) => ({ ...sh, items: sh.items.map((it) => (it.id === itemId ? f(it) : it)) }));
  const tapPerson = (p: string) => {
    if (!selItem) return;
    updItem(selItem.shopId, selItem.it.id, (it) => ({ ...it, people: it.people.some((x) => x.personId === p) ? it.people.filter((x) => x.personId !== p) : [...it.people, { personId: p, share: 1 }] }));
  };
  const ok = s.shops.some((sh) => sh.items.length > 0);

  const calculate = async () => {
    if (!ok) return;
    const sid = id ?? newId();
    const title = s.title.trim() || s.shops.map((sh) => sh.name).filter(Boolean).join(', ') || t('money.splits');
    const r = computeSplit(s, digits);
    // Your share, saved as an expense (kept in step with the split).
    const mine = r.byPerson.get(ME) ?? 0;
    let expenseId = s.expenseId ?? null;
    if (mine > 0) {
      expenseId = expenseId ?? newId();
      const prev = await repo.get<Transaction>('transactions', expenseId);
      await repo.put<Transaction>('transactions', expenseId, {
        ...(prev && !prev.deleted ? prev.data : { type: 'expense', method: 'cash', note: '', tags: [], links: [], categoryId: 'fin-food' }),
        amount: mine, currency: s.currency, occurredAt: s.date, merchant: title, splitId: sid
      } as Transaction);
    } else if (expenseId) {
      await repo.remove('transactions', expenseId);
      expenseId = null;
    }
    await repo.put<Split>('splits', sid, { ...s, title, expenseId });
    toast({ text: t('capture.saved') });
    navigate(`/money/splits/${sid}`, { replace: true });
  };

  const tag = 'inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_7%,var(--card))] px-3 text-[14px] font-bold whitespace-nowrap text-ink';
  return (
    <SubPage title={t('splits.assign')} back={id ? `/money/splits/${id}` : '/money?seg=split'}
      footer={<Button size="lg" full icon={Check} disabled={!ok} onClick={() => void calculate()}>{t('splits.calculate')}</Button>}>
      <div className="max-w-[640px]">
        <ChipRow>
          {s.people.map((p) => <Chip key={p} on={!!selItem?.it.people.some((x) => x.personId === p)} onClick={() => tapPerson(p)}>{names(p)}</Chip>)}
          <Chip icon={Users} onClick={() => setSheet({ kind: 'person' })}>{t('splits.people')}</Chip>
        </ChipRow>
        <div className="mt-3 mb-1 text-[14px] font-semibold text-mut">{t('splits.tapHint')}</div>

        {s.shops.map((shop) => (
          <div key={shop.id}>
            <button type="button" onClick={() => setSheet({ kind: 'shop', shopId: shop.id })}
              className="mt-5 mb-1.5 flex min-h-11 w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-ink">
              <span className="min-w-0 flex-1">
                <h2 className="m-0 truncate text-[21px] font-extrabold tracking-[-0.02em]">{shop.name || t('splits.shop')}</h2>
                <span className="block truncate text-[14px] font-bold text-mut">{[t('splits.paidBy', { name: names(payerOf(shop)) }), shop.taxPct ? t('splits.taxPct', { n: shop.taxPct }) : '', shop.servicePct ? t('splits.servicePct', { n: shop.servicePct }) : ''].filter(Boolean).join(' · ')}</span>
              </span>
              <PenLine size={18} className="shrink-0 text-mut" />
            </button>
            {shop.items.map((it) => {
              const on = sel === it.id;
              const equal = it.people.every((x) => x.share === it.people[0]?.share);
              return (
                <div key={it.id} className={`mt-2.5 rounded-[22px] bg-(--in) px-[18px] py-3.5 ${on ? 'shadow-[inset_0_0_0_2px_var(--acc)]' : ''}`}>
                  <button type="button" aria-pressed={on} onClick={() => setSel(on ? null : it.id)} className="flex w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-[16px] font-bold text-ink">
                    <span className="min-w-0 flex-1 truncate">{it.qty > 1 ? `${it.name} × ${it.qty}` : it.name}</span>
                    <span className="tnum">{fmtNumber(it.price)}</span>
                  </button>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {it.people.length === 0 && <span className="text-[14px] font-bold text-warn">{t('splits.nobody')}</span>}
                    {it.people.map((x) => <span key={x.personId} className={tag}>{names(x.personId)}{!equal && <span className="text-mut">{`× ${fmtNumber(x.share)}`}</span>}</span>)}
                    <span className="flex-1" />
                    {it.people.length > 0 && (
                      <button type="button" onClick={() => setSheet({ kind: 'shares', shopId: shop.id, itemId: it.id })} className="min-h-11 border-0 bg-transparent px-1 text-[14px] font-extrabold text-acc">
                        {t(equal ? 'splits.equal' : 'splits.custom')}
                      </button>
                    )}
                    <IconButton icon={PenLine} size={18} label={t('common.edit')} className="-my-2 -mr-2 text-mut" onClick={() => setSheet({ kind: 'item', shopId: shop.id, itemId: it.id })} />
                  </div>
                </div>
              );
            })}
            <div className="mt-3.5 flex gap-2.5">
              <Button variant="soft" size="lg" icon={Plus} onClick={() => setSheet({ kind: 'item', shopId: shop.id, itemId: null })}>{t('splits.addItem')}</Button>
            </div>
          </div>
        ))}
        <div className="mt-6">
          <Button variant="soft" icon={Store} onClick={() => { const sh = emptyShop(); upd({ shops: [...s.shops, sh] }); setSheet({ kind: 'shop', shopId: sh.id }); }}>{t('splits.addShop')}</Button>
        </div>
      </div>

      {sheet?.kind === 'person' && (
        <PersonSheet have={s.people} people={people.list} names={names} onClose={() => setSheet(null)}
          onPick={(p) => upd({ people: [...s.people, p] })}
          onRemove={(p) => upd({
            people: s.people.filter((x) => x !== p),
            shops: s.shops.map((sh) => ({ ...sh, paidBy: payerOf(sh) === p ? ME : sh.paidBy, items: sh.items.map((it) => ({ ...it, people: it.people.filter((x) => x.personId !== p) })) })),
            payments: s.payments.filter((x) => x.personId !== p && x.to !== p)
          })} />
      )}
      {sheet?.kind === 'shop' && sheet.shopId && (() => {
        const shop = s.shops.find((x) => x.id === sheet.shopId);
        return shop ? <ShopSheet shop={shop} people={s.people} names={names} digits={digits} currency={s.currency} canRemove={s.shops.length > 1} onClose={() => setSheet(null)}
          onSave={(sh) => { updShop(shop.id, () => sh); setSheet(null); }}
          onRemove={() => { upd({ shops: s.shops.filter((x) => x.id !== shop.id) }); setSheet(null); }} /> : null;
      })()}
      {sheet?.kind === 'item' && (
        <ItemSheet item={s.shops.find((x) => x.id === sheet.shopId)?.items.find((x) => x.id === sheet.itemId) ?? null} digits={digits} currency={s.currency} onClose={() => setSheet(null)}
          onSave={(it) => {
            if (sheet.itemId) updItem(sheet.shopId, sheet.itemId, () => it);
            else {
              updShop(sheet.shopId, (sh) => ({ ...sh, items: [...sh.items, { ...it, people: [] }] }));
              setSel(it.id);
            }
            setSheet(null);
          }}
          onRemove={sheet.itemId ? () => { updShop(sheet.shopId, (sh) => ({ ...sh, items: sh.items.filter((x) => x.id !== sheet.itemId) })); setSheet(null); } : undefined} />
      )}
      {sheet?.kind === 'shares' && (() => {
        const it = s.shops.find((x) => x.id === sheet.shopId)?.items.find((x) => x.id === sheet.itemId);
        return it ? <SharesSheet item={it} people={s.people} names={names} onClose={() => setSheet(null)} onSave={(peopleShares) => { updItem(sheet.shopId, it.id, (x) => ({ ...x, people: peopleShares })); setSheet(null); }} /> : null;
      })()}
    </SubPage>
  );
}

function PersonSheet({ have, people, names, onPick, onRemove, onClose }: { have: string[]; people: LocalRecord<Person>[]; names: (id: string) => string; onPick: (id: string) => void; onRemove: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const [name, setName] = useState('');
  const left = people.filter((p) => !have.includes(p.id));
  const add = async () => {
    const n = name.trim();
    if (!n) return;
    setName('');
    const same = people.find((p) => p.data.name.toLowerCase() === n.toLowerCase());
    if (same) return have.includes(same.id) ? undefined : onPick(same.id);
    const id = newId();
    await repo.put<Person>('people', id, { name: n, payInfo: '' });
    onPick(id);
  };
  return (
    <Sheet onClose={onClose} label={t('splits.people')}>
      <SheetHeader title={t('splits.people')} onClose={onClose} />
      <section className="rounded-[26px] bg-bg px-[18px] py-1">
        {have.map((p) => (
          <div key={p} className="flex min-h-14 items-center gap-3 border-0 border-b border-solid border-ln last:border-b-0">
            <Avatar id={p} name={names(p)} size={34} />
            <span className="flex-1 truncate text-[16px] font-semibold">{names(p)}</span>
            {p !== ME && <IconButton icon={UserMinus} size={20} label={t('splits.removePerson', { name: names(p) })} className="text-mut" onClick={() => onRemove(p)} />}
          </div>
        ))}
      </section>
      {left.length > 0 && <ChipRow wrap>{left.map((p) => <Chip key={p.id} icon={Plus} onClick={() => onPick(p.id)}>{p.data.name}</Chip>)}</ChipRow>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.name')} aria-label={t('splits.name')}
          className="h-[52px] min-w-0 flex-1 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
        <Button type="submit" icon={Plus} disabled={!name.trim()}>{t('common.add')}</Button>
      </form>
      <Button size="lg" full icon={Check} onClick={onClose}>{t('common.done')}</Button>
    </Sheet>
  );
}

const pctField = 'tnum w-20 rounded-full border-0 bg-card px-3 py-2 text-right text-[17px] font-bold text-ink outline-none';
function ShopSheet({ shop, people, names, digits, currency, canRemove, onSave, onRemove, onClose }: { shop: SplitShop; people: string[]; names: (id: string) => string; digits: number; currency: string; canRemove: boolean; onSave: (s: SplitShop) => void; onRemove: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(shop.name);
  const [tax, setTax] = useState(shop.taxPct ? String(shop.taxPct) : '');
  const [service, setService] = useState(shop.servicePct ? String(shop.servicePct) : '');
  const [discount, setDiscount] = useState(shop.discount ? fmtNumber(shop.discount) : '');
  const [paidBy, setPaidBy] = useState(people.includes(payerOf(shop)) ? payerOf(shop) : ME);
  const pct = (v: string) => Math.min(100, Math.max(0, Number(v.replace(',', '.')) || 0));
  const line = 'flex min-h-14 items-center gap-3 rounded-[22px] bg-bg px-5';
  return (
    <Sheet onClose={onClose} label={t('splits.shop')}>
      <SheetHeader title={t('splits.shop')} onClose={onClose} />
      <input autoFocus={!shop.name} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.shopName')} aria-label={t('splits.shopName')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <div>
        <div className="mb-2 text-[14px] font-bold text-mut">{t('splits.whoPaid')}</div>
        <ChipRow wrap>{people.map((p) => <Chip key={p} small on={paidBy === p} onClick={() => setPaidBy(p)}>{names(p)}</Chip>)}</ChipRow>
      </div>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.tax')}</span><input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" className={pctField} /><span className="font-bold text-mut">%</span></label>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.service')}</span><input inputMode="decimal" value={service} onChange={(e) => setService(e.target.value)} placeholder="0" className={pctField} /><span className="font-bold text-mut">%</span></label>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.discount')}</span>
        <input inputMode="numeric" value={discount} onChange={(e) => setDiscount(digits === 0 ? (parseAmount(e.target.value) ? fmtNumber(parseAmount(e.target.value)) : '') : e.target.value)} placeholder={fmtMoney(0, currency)} className={`${pctField} w-32`} />
      </label>
      <div className="flex gap-2.5">
        {canRemove && <Button variant="danger" icon={X} onClick={onRemove}>{t('common.remove')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} onClick={() => onSave({ ...shop, name: name.trim(), paidBy, taxPct: pct(tax), servicePct: pct(service), discount: parseAmount(discount, digits) })}>{t('common.done')}</Button>
      </div>
    </Sheet>
  );
}

function ItemSheet({ item, digits, currency, onSave, onRemove, onClose }: { item: SplitItem | null; digits: number; currency: string; onSave: (it: SplitItem) => void; onRemove?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(item?.name ?? '');
  const [qty, setQty] = useState(String(item?.qty ?? 1));
  const [price, setPrice] = useState(item ? fmtNumber(item.price) : '');
  const ok = name.trim() && parseAmount(price, digits) > 0;
  return (
    <Sheet onClose={onClose} label={t('splits.item')}>
      <SheetHeader title={t(item ? 'splits.item' : 'splits.addItem')} onClose={onClose} />
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.itemName')} aria-label={t('splits.itemName')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <div className="flex gap-2.5">
        <label className="flex h-14 w-32 items-center gap-2 rounded-full bg-bg px-5">
          <span className="font-bold text-mut">×</span>
          <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} aria-label={t('splits.qty')} className="tnum w-full border-0 bg-transparent p-0 text-[17px] font-bold text-ink outline-none" />
        </label>
        <input inputMode="numeric" value={price} placeholder={fmtMoney(0, currency)} aria-label={t('splits.price')}
          onChange={(e) => setPrice(digits === 0 ? (parseAmount(e.target.value) ? fmtNumber(parseAmount(e.target.value)) : '') : e.target.value)}
          className="tnum h-14 min-w-0 flex-1 rounded-full border-0 bg-bg px-5 text-right text-[17px] font-bold text-ink outline-none" />
      </div>
      <div className="flex gap-2.5">
        {onRemove && <Button variant="danger" icon={X} onClick={onRemove}>{t('common.remove')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} disabled={!ok}
          onClick={() => onSave({ id: item?.id ?? newId(), name: name.trim(), qty: Math.max(1, Number(qty) || 1), price: parseAmount(price, digits), people: item?.people ?? [] })}>{t('common.done')}</Button>
      </div>
    </Sheet>
  );
}

/** Shares per person for one item: half steps, 0 = not on this item. */
function SharesSheet({ item, people, names, onSave, onClose }: { item: SplitItem; people: string[]; names: (id: string) => string; onSave: (p: SplitItem['people']) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [shares, setShares] = useState(() => people.map((p) => ({ personId: p, share: item.people.find((x) => x.personId === p)?.share ?? 0 })));
  const step = (i: number, d: number) => setShares(shares.map((y, j) => (j === i ? { ...y, share: Math.min(20, Math.max(0, y.share + d)) } : y)));
  return (
    <Sheet onClose={onClose} label={t('splits.shares')}>
      <SheetHeader title={item.name} onClose={onClose} />
      <section className="rounded-[26px] bg-bg px-[18px] py-1.5">
        {shares.map((x, i) => (
          <div key={x.personId} className="flex min-h-16 items-center gap-3 border-0 border-b border-solid border-ln last:border-b-0">
            <Avatar id={x.personId} name={names(x.personId)} size={34} />
            <span className={`flex-1 truncate text-[16px] font-semibold ${x.share === 0 ? 'text-mut' : ''}`}>{names(x.personId)}</span>
            <IconButton icon={Minus} size={18} label={t('splits.less', { name: names(x.personId) })} className={x.share <= 0 ? 'invisible' : ''} onClick={() => step(i, -0.5)} />
            <span className="tnum w-10 text-center text-[17px] font-extrabold">{fmtNumber(x.share)}</span>
            <IconButton icon={Plus} size={18} label={t('splits.more', { name: names(x.personId) })} onClick={() => step(i, 0.5)} />
          </div>
        ))}
      </section>
      <div className="flex gap-2.5">
        <Button variant="soft" className="flex-1" onClick={() => setShares(shares.map((y) => ({ ...y, share: y.share > 0 ? 1 : 0 })))}>{t('splits.equal')}</Button>
        <Button size="lg" className="flex-1" icon={Check} onClick={() => onSave(shares.filter((y) => y.share > 0))}>{t('common.done')}</Button>
      </div>
    </Sheet>
  );
}
