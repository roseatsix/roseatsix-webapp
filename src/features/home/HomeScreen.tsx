import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChevronRight, Fullscreen, PackageMinus } from 'lucide-react';
import { useNow } from '../../app/data';
import { TabPage } from '../../app/layout';
import { Group, tone } from '../../components/ui';
import { needsAttention, placeCounts } from '../../domain/inventory';
import { fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { AttentionCard, ShoppingRows, useAttentionText } from './AttentionPages';
import { useInventory } from './data';
import { homeIcon } from './icons';
import { itemIcon } from './parts';

const TONE = { bad: 'text-bad', warn: 'text-warn', ok: 'text-ok', mut: 'text-mut' } as const;

function Heading({ to, title, first }: { to: string; title: string; first?: boolean }) {
  return (
    <Link to={to} className={`mb-0.5 flex items-center gap-1.5 text-ink no-underline ${first ? '' : 'mt-[30px]'}`}>
      <h2 className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.02em]">{title}</h2>
      <ChevronRight size={22} className="text-mut" />
    </Link>
  );
}

/** Home tab (Main-home): scan / no barcode, needs attention, places, shopping list. */
export function HomeScreen() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const now = useNow();
  const inv = useInventory();
  const text = useAttentionText();
  const attention = needsAttention(inv.ix, now);
  const counts = placeCounts(inv.ix, inv.placeMap);
  const top = inv.places.filter((p) => !p.data.parentId);
  const [first, ...rest] = attention;

  const actions = (
    <div className="mb-2 grid grid-cols-2 gap-2.5">
      <Link to="/home/scan" className="btn-p inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-acc px-3 text-[16px] font-bold text-onacc no-underline">
        <Fullscreen size={20} />{t('home.scan')}
      </Link>
      <Link to="/home/items/new" className="inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-(--in) px-3 text-[16px] font-bold text-ink no-underline">
        <PackageMinus size={20} />{t('home.noBarcode')}
      </Link>
    </div>
  );
  const attentionBlock = (
    <>
      <Heading to="/home/attention" title={t('home.needsAttention')} first={wide} />
      {attention.length === 0 ? <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('home.nothingNeedsAttention')}</p> : (
        <div className="mt-1.5 flex flex-col gap-3">
          <AttentionCard a={first} inv={inv} now={now} />
          {rest.length > 0 && (
            <Group>
              {rest.slice(0, 4).map((a) => {
                const rec = inv.itemById.get(a.itemId);
                if (!rec) return null;
                const I = itemIcon(rec.data, rec.data.categoryId ? inv.catById.get(rec.data.categoryId) : undefined);
                const r = text(a, now);
                const sub = a.kind === 'replace' || a.kind === 'unused' ? r.text : (rec.data.placeId ? inv.placeMap.get(rec.data.placeId)?.name : '') || r.text;
                return (
                  <Link key={a.itemId} to={`/home/items/${rec.id}`} className="flex min-h-16 items-center gap-3.5 border-b border-solid border-ln text-ink no-underline">
                    <span className="flex w-[26px] shrink-0 justify-center text-acc"><I size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{rec.data.name}</span>
                      <span className="tnum block truncate text-[13px] text-mut">{sub}</span>
                    </span>
                    {r.short && <span className={`tnum text-[15px] font-bold whitespace-nowrap ${TONE[r.tone]}`}>{r.short}</span>}
                  </Link>
                );
              })}
            </Group>
          )}
        </div>
      )}
    </>
  );
  const places = (
    <>
      <Heading to="/home/places" title={t('home.places')} />
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        {top.map((p, i) => {
          const I = homeIcon(p.data.icon ?? 'archive');
          return (
            <Link key={p.id} to={`/home/items?place=${p.id}`} className={`${tone(i)} flex min-h-24 flex-col items-start gap-1.5 rounded-[26px] bg-(--in) p-4 text-ink no-underline`}>
              <span className="text-acc"><I size={24} /></span>
              <span className="mt-1 text-[16px] font-bold">{p.data.name}</span>
              <span className="tnum text-[13px] text-mut">{t('home.itemsN', { count: counts.get(p.id) ?? 0, n: fmtNumber(counts.get(p.id) ?? 0) })}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
  const shopping = (
    <>
      <Heading to="/home/shopping" title={t('home.shoppingList')} />
      <ShoppingRows inv={inv} now={now} />
    </>
  );
  const allItems = (
    <Link to="/home/items" className="mt-[30px] flex items-center gap-1.5 text-ink no-underline">
      <h2 className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.02em]">{t('home.allItems')}</h2>
      <span className="tnum text-[15px] font-bold text-mut">{fmtNumber(inv.active.length)}</span>
      <ChevronRight size={22} className="text-mut" />
    </Link>
  );

  if (wide) {
    return (
      <TabPage title={t('nav.home')}>
        <div className="mx-3 mb-6 max-w-[480px] [&>div]:mb-0">{actions}</div>
        <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-12 px-3">
          <div>{attentionBlock}</div>
          <div className="[&>a:first-child]:mt-0">{places}{shopping}{allItems}</div>
        </div>
      </TabPage>
    );
  }
  return (
    <TabPage title={t('nav.home')}>
      {actions}
      <div className="h-4" />
      {attentionBlock}
      {places}
      {shopping}
      {allItems}
    </TabPage>
  );
}
