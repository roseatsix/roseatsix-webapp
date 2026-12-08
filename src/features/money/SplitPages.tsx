import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Check, ChevronRight, Copy, Link2, Link2Off, Minus, PenLine, Plus, Store, Trash2, Users, X } from 'lucide-react';
import { useNow } from '../../app/data';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { ConfirmDialog, Sheet, SheetHeader } from '../../components/Sheet';
import { Button, Chip, ChipRow, IconButton, MoreLink, SectionTitle } from '../../components/ui';
import { newId } from '../../db/ops';
import type { LocalRecord } from '../../db/types';
import { CATEGORY_PALETTE } from '../../domain/types';
import { computeSplit, currencyDigits, isSettled, ME, owedToMe, parseAmount, type Person, type Split, type SplitItem, type SplitShop, type Transaction } from '../../domain/money';
import { shareText, snapshotOf } from '../../domain/share';
import { firestore } from '../../firebase/init';
import { fmtDay, fmtMoney, fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { publishShare, revokeShare } from '../../sync/shares';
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

/** Share link and Copy text for a split (M08, Money tab). */
function useShareActions(rec: LocalRecord<Split> | null | undefined) {
  const { t } = useTranslation();
  const { repo, uid } = useReady();
  const toast = useToast();
  const names = useNames();
  const [busy, setBusy] = useState(false);
  if (!rec) return null;
  const digits = currencyDigits(rec.data.currency);
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ text: done });
    } catch {
      toast({ text: text.slice(0, 80) });
    }
  };
  return {
    busy,
    shared: !!rec.data.shareId,
    async link() {
      if (busy) return;
      if (!navigator.onLine) return toast({ text: t('sync.offline') });
      setBusy(true);
      try {
        const snap = snapshotOf(rec.data, names, digits);
        if (rec.data.shareId) await revokeShare(firestore, rec.data.shareId).catch(() => undefined);
        const { id, url } = await publishShare(firestore, uid, snap);
        await repo.put<Split>('splits', rec.id, { ...rec.data, shareId: id });
        if (navigator.share) await navigator.share({ title: rec.data.title, url }).catch(() => copy(url, t('splits.linkCopied')));
        else await copy(url, t('splits.linkCopied'));
      } catch {
        toast({ text: t('splits.linkFailed') });
      } finally {
        setBusy(false);
      }
    },
    async revoke() {
      if (!rec.data.shareId) return;
      try {
        await revokeShare(firestore, rec.data.shareId);
        await repo.put<Split>('splits', rec.id, { ...rec.data, shareId: null });
        toast({ text: t('splits.revoked') });
      } catch {
        toast({ text: t('splits.linkFailed') });
      }
    },
    text() {
      const snap = snapshotOf(rec.data, names, digits);
      void copy(shareText(snap, (n) => fmtMoney(n, rec.data.currency), { total: t('splits.total'), paid: t('splits.paid'), me: t('splits.me') }), t('splits.textCopied'));
    }
  };
}

function ShareButtons({ rec, compact }: { rec: LocalRecord<Split>; compact?: boolean }) {
  const { t } = useTranslation();
  const share = useShareActions(rec)!;
  return (
    <div className="flex flex-wrap gap-2.5">
      <Button icon={Link2} disabled={share.busy} className={compact ? 'h-12' : 'flex-1'} onClick={() => void share.link()}>{t('splits.shareLink')}</Button>
      <Button variant="soft" icon={Copy} className={`${compact ? 'h-12 bg-bg' : 'flex-1'}`} onClick={share.text}>{t('splits.copyText')}</Button>
      {rec.data.shareId && !compact && <Button variant="soft" icon={Link2Off} className="flex-1" onClick={() => void share.revoke()}>{t('splits.revoke')}</Button>}
    </div>
  );
}

/** Who owes you: tap a person to mark paid / not paid. */
function PeopleList({ rec }: { rec: LocalRecord<Split> }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const names = useNames();
  const s = rec.data;
  const r = computeSplit(s, currencyDigits(s.currency));
  const toggle = (p: string) => {
    const paid = s.payments.some((x) => x.personId === p);
    void repo.put<Split>('splits', rec.id, { ...s, payments: paid ? s.payments.filter((x) => x.personId !== p) : [...s.payments, { personId: p, paidAt: Date.now() }] });
  };
  return (
    <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
      {s.people.map((p) => {
        const paid = p === ME || s.payments.some((x) => x.personId === p);
        const body = (
          <>
            <Avatar id={p} name={names(p)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{names(p)}</span>
              <span className={`tnum mt-px block text-[13px] ${paid ? 'text-ok' : 'text-mut'}`}>{t(paid ? 'splits.paid' : 'splits.notPaid')}</span>
            </span>
            <span className={`tnum text-[15px] font-bold whitespace-nowrap ${paid ? 'text-ok' : ''}`}>{p === ME ? t('splits.yourShare') : fmtMoney(r.byPerson.get(p) ?? 0, s.currency)}</span>
          </>
        );
        const cls = 'flex min-h-16 w-full items-center gap-3.5 border-0 border-b border-solid border-ln bg-transparent p-0 text-left text-ink last:border-b-0';
        return p === ME ? <div key={p} className={cls}>{body}</div> : (
          <button key={p} type="button" aria-pressed={paid} onClick={() => toggle(p)} className={cls}>{body}</button>
        );
      })}
    </section>
  );
}

const shopSub = (t: TFunction, shop: SplitShop) =>
  [t('splits.itemsN', { count: shop.items.length }), shop.taxPct || shop.servicePct ? t('splits.taxService') : ''].filter(Boolean).join(', ');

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
  const card = (
    <MoneyCard>
      <Link to={`/money/splits/${cur.id}`} className="text-ink no-underline">
        <div className="text-[17px] font-bold">{s.title}</div>
        <div className="mt-0.5 text-[14px] text-mut">{t('splits.meta', { date: shortDate(s.date), shops: t('splits.shopsN', { count: s.shops.length }), people: t('splits.peopleN', { count: s.people.length }) })}</div>
      </Link>
      <BigNumber value={fmtMoney(owedToMe(s, digits), s.currency)} sub={t('splits.owedToYou')} />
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
              <span className="tnum mt-px block truncate text-[13px] text-mut">{shopSub(t, shop)}</span>
            </span>
            <span className="tnum text-[15px] font-bold whitespace-nowrap">{fmtMoney(Math.round(total * 10 ** digits) / 10 ** digits, s.currency)}</span>
          </Link>
        );
      })}
      <SectionTitle title={t('splits.people')} />
      {s.people.map((p) => {
        const paid = p === ME || s.payments.some((x) => x.personId === p);
        return (
          <div key={p} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--acc)_16%,var(--card))] text-[16px] font-extrabold text-acc">{names(p).charAt(0).toUpperCase()}</span>
            <span className="flex-1 truncate text-[16px] font-semibold">{names(p)}</span>
            <span className="tnum text-[15px] font-bold">{fmtMoney(r.byPerson.get(p) ?? 0, s.currency)}</span>
            <span className={`inline-flex w-[78px] items-center justify-end gap-[5px] text-[13.5px] font-bold ${p === ME ? 'text-mut' : paid ? 'text-ok' : 'text-warn'}`}>
              {p !== ME && paid && <Check size={16} />}
              {p === ME ? t('splits.you') : t(paid ? 'splits.paid' : 'splits.owes')}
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
      {!done && <span className="tnum text-[15px] font-bold whitespace-nowrap">{fmtMoney(owedToMe(s.data, currencyDigits(s.data.currency)), s.data.currency)}</span>}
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
            if (s.shareId) await revokeShare(firestore, s.shareId).catch(() => undefined);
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
            <SectionTitle title={t('splits.whoOwes')} />
            <PeopleList rec={rec} />
            <div className="mt-5"><ShareButtons rec={rec} /></div>
          </div>
        </div>
        {sheets}
      </SubPage>
    );

  return (
    <SubPage title={s.title} back="/money?seg=split" actions={actions}>
      {head}
      <SectionTitle title={t('splits.whoOwes')} />
      <PeopleList rec={rec} />
      <SectionTitle title={t('splits.items')} action={<MoreLink to={`/money/splits/${rec.id}/assign`}>{t('splits.assign')}</MoreLink>} />
      <section className="rounded-[26px] bg-(--in) px-[18px] py-1.5">
        {s.shops.flatMap((shop) => shop.items).map((it) => (
          <div key={it.id} className="flex min-h-16 items-center gap-3.5 border-0 border-b border-solid border-ln last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{it.qty > 1 ? `${it.name} × ${it.qty}` : it.name}</span>
              <span className="mt-px block truncate text-[13px] text-mut">
                {it.people.length === 0 ? t('splits.nobody') : it.people.length === s.people.length && s.people.length > 2 ? t('splits.everyone') : it.people.map((p) => names(p.personId)).join(', ')}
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
    setS({ title: '', date: Date.now(), currency: settings.currency || 'IDR', people: [ME], shops: [emptyShop()], payments: [], tags: [], links: [], shareId: null, expenseId: null });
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
          <Chip icon={Plus} onClick={() => setSheet({ kind: 'person' })}>{t('splits.addPerson')}</Chip>
        </ChipRow>
        <div className="mt-3 mb-1 text-[14px] font-semibold text-mut">{t('splits.tapHint')}</div>

        {s.shops.map((shop) => (
          <div key={shop.id}>
            <button type="button" onClick={() => setSheet({ kind: 'shop', shopId: shop.id })}
              className="mt-5 mb-1.5 flex min-h-11 w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-ink">
              <h2 className="m-0 min-w-0 flex-1 truncate text-[21px] font-extrabold tracking-[-0.02em]">{shop.name || t('splits.shop')}</h2>
              <span className="text-[15px] font-bold text-mut">{[t('splits.taxPct', { n: shop.taxPct }), t('splits.servicePct', { n: shop.servicePct })].join(' · ')}</span>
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
                    {it.people.map((x) => <span key={x.personId} className={tag}>{names(x.personId)}{!equal && <span className="text-mut">{`× ${x.share}`}</span>}</span>)}
                    <span className="flex-1" />
                    {it.people.length > 1 && (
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
        <PersonSheet have={s.people} people={people.list} onClose={() => setSheet(null)}
          onPick={(p) => { upd({ people: [...s.people, p] }); setSheet(null); }} />
      )}
      {sheet?.kind === 'shop' && sheet.shopId && (() => {
        const shop = s.shops.find((x) => x.id === sheet.shopId);
        return shop ? <ShopSheet shop={shop} digits={digits} currency={s.currency} canRemove={s.shops.length > 1} onClose={() => setSheet(null)}
          onSave={(sh) => { updShop(shop.id, () => sh); setSheet(null); }}
          onRemove={() => { upd({ shops: s.shops.filter((x) => x.id !== shop.id) }); setSheet(null); }} /> : null;
      })()}
      {sheet?.kind === 'item' && (
        <ItemSheet item={s.shops.find((x) => x.id === sheet.shopId)?.items.find((x) => x.id === sheet.itemId) ?? null} digits={digits} currency={s.currency} onClose={() => setSheet(null)}
          onSave={(it) => {
            if (sheet.itemId) updItem(sheet.shopId, sheet.itemId, () => it);
            else {
              updShop(sheet.shopId, (sh) => ({ ...sh, items: [...sh.items, { ...it, people: s.people.map((p) => ({ personId: p, share: 1 })) }] }));
              setSel(it.id);
            }
            setSheet(null);
          }}
          onRemove={sheet.itemId ? () => { updShop(sheet.shopId, (sh) => ({ ...sh, items: sh.items.filter((x) => x.id !== sheet.itemId) })); setSheet(null); } : undefined} />
      )}
      {sheet?.kind === 'shares' && (() => {
        const it = s.shops.find((x) => x.id === sheet.shopId)?.items.find((x) => x.id === sheet.itemId);
        return it ? <SharesSheet item={it} names={names} onClose={() => setSheet(null)} onSave={(peopleShares) => { updItem(sheet.shopId, it.id, (x) => ({ ...x, people: peopleShares })); setSheet(null); }} /> : null;
      })()}
    </SubPage>
  );
}

function PersonSheet({ have, people, onPick, onClose }: { have: string[]; people: LocalRecord<Person>[]; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { repo } = useReady();
  const [name, setName] = useState('');
  const left = people.filter((p) => !have.includes(p.id));
  const add = async () => {
    const n = name.trim();
    if (!n) return;
    const same = people.find((p) => p.data.name.toLowerCase() === n.toLowerCase());
    if (same) return onPick(same.id);
    const id = newId();
    await repo.put<Person>('people', id, { name: n, payInfo: '' });
    onPick(id);
  };
  return (
    <Sheet onClose={onClose} label={t('splits.addPerson')}>
      <SheetHeader title={t('splits.addPerson')} onClose={onClose} />
      {left.length > 0 && <ChipRow wrap>{left.map((p) => <Chip key={p.id} onClick={() => onPick(p.id)}>{p.data.name}</Chip>)}</ChipRow>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.name')} aria-label={t('splits.name')}
          className="h-[52px] min-w-0 flex-1 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
        <Button type="submit" disabled={!name.trim()}>{t('common.add')}</Button>
      </form>
    </Sheet>
  );
}

const pctField = 'tnum w-20 rounded-full border-0 bg-card px-3 py-2 text-right text-[17px] font-bold text-ink outline-none';
function ShopSheet({ shop, digits, currency, canRemove, onSave, onRemove, onClose }: { shop: SplitShop; digits: number; currency: string; canRemove: boolean; onSave: (s: SplitShop) => void; onRemove: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(shop.name);
  const [tax, setTax] = useState(shop.taxPct ? String(shop.taxPct) : '');
  const [service, setService] = useState(shop.servicePct ? String(shop.servicePct) : '');
  const [discount, setDiscount] = useState(shop.discount ? fmtNumber(shop.discount) : '');
  const pct = (v: string) => Math.min(100, Math.max(0, Number(v.replace(',', '.')) || 0));
  const line = 'flex min-h-14 items-center gap-3 rounded-[22px] bg-bg px-5';
  return (
    <Sheet onClose={onClose} label={t('splits.shop')}>
      <SheetHeader title={t('splits.shop')} onClose={onClose} />
      <input autoFocus={!shop.name} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('splits.shopName')} aria-label={t('splits.shopName')}
        className="h-14 rounded-full border-0 bg-bg px-5 text-[17px] font-semibold text-ink outline-none" />
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.tax')}</span><input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" className={pctField} /><span className="font-bold text-mut">%</span></label>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.service')}</span><input inputMode="decimal" value={service} onChange={(e) => setService(e.target.value)} placeholder="0" className={pctField} /><span className="font-bold text-mut">%</span></label>
      <label className={line}><span className="flex-1 text-[16px] font-semibold">{t('splits.discount')}</span>
        <input inputMode="numeric" value={discount} onChange={(e) => setDiscount(digits === 0 ? (parseAmount(e.target.value) ? fmtNumber(parseAmount(e.target.value)) : '') : e.target.value)} placeholder={fmtMoney(0, currency)} className={`${pctField} w-32`} />
      </label>
      <div className="flex gap-2.5">
        {canRemove && <Button variant="danger" icon={X} onClick={onRemove}>{t('common.remove')}</Button>}
        <Button size="lg" className="flex-1" icon={Check} onClick={() => onSave({ ...shop, name: name.trim(), taxPct: pct(tax), servicePct: pct(service), discount: parseAmount(discount, digits) })}>{t('common.done')}</Button>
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

function SharesSheet({ item, names, onSave, onClose }: { item: SplitItem; names: (id: string) => string; onSave: (p: SplitItem['people']) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [shares, setShares] = useState(item.people);
  return (
    <Sheet onClose={onClose} label={t('splits.shares')}>
      <SheetHeader title={item.name} onClose={onClose} />
      <section className="rounded-[26px] bg-bg px-[18px] py-1.5">
        {shares.map((x, i) => (
          <div key={x.personId} className="flex min-h-16 items-center gap-3 border-0 border-b border-solid border-ln last:border-b-0">
            <Avatar id={x.personId} name={names(x.personId)} size={34} />
            <span className="flex-1 truncate text-[16px] font-semibold">{names(x.personId)}</span>
            <IconButton icon={Minus} size={18} label={t('splits.less', { name: names(x.personId) })} className={x.share <= 1 ? 'invisible' : ''} onClick={() => setShares(shares.map((y, j) => (j === i ? { ...y, share: Math.max(1, y.share - 1) } : y)))} />
            <span className="tnum w-8 text-center text-[17px] font-extrabold">{x.share}</span>
            <IconButton icon={Plus} size={18} label={t('splits.more', { name: names(x.personId) })} onClick={() => setShares(shares.map((y, j) => (j === i ? { ...y, share: Math.min(20, y.share + 1) } : y)))} />
          </div>
        ))}
      </section>
      <div className="flex gap-2.5">
        <Button variant="soft" className="flex-1" onClick={() => setShares(shares.map((y) => ({ ...y, share: 1 })))}>{t('splits.equal')}</Button>
        <Button size="lg" className="flex-1" icon={Check} onClick={() => onSave(shares)}>{t('common.done')}</Button>
      </div>
    </Sheet>
  );
}
