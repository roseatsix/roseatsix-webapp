import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useReady } from './session';
import { moduleOn, TAB_MODULE, useSettings } from './settings';

/**
 * Phone gestures on tab pages (design/CHANGES.md):
 * - swipe left/right between the views of a page and, past the ends, to the next/previous bottom tab;
 * - pull down at the very top to sync.
 */

/** Bottom tabs in order, with the views each one switches between (query param, values, default). */
export const TABS = ['/', '/journal', '/money', '/home', '/tools'] as const;
const VIEWS: Record<string, { param: string; list: string[] }> = {
  '/journal': { param: 'view', list: ['day', 'month', 'year'] },
  '/money': { param: 'seg', list: ['exp', 'split', 'sub'] },
  '/tools': { param: 'view', list: ['tools', 'bench'] }
};

function viewUrl(tab: string, i: number): string {
  const v = VIEWS[tab];
  if (!v || i <= 0) return tab;
  return `${tab}?${v.param}=${v.list[i]}`;
}

/** Where a swipe goes from this page: dir 1 = next (swipe left), -1 = previous. */
export function swipeTarget(pathname: string, search: string, dir: 1 | -1, tabs: readonly string[] = TABS): string | null {
  const tab = tabs.indexOf(pathname);
  if (tab < 0) return null;
  const v = VIEWS[pathname];
  if (v) {
    const cur = Math.max(0, v.list.indexOf(new URLSearchParams(search).get(v.param) ?? v.list[0]));
    const next = cur + dir;
    if (next >= 0 && next < v.list.length) return viewUrl(pathname, next);
  }
  const t = tab + dir;
  if (t < 0 || t >= tabs.length) return null;
  const to = tabs[t];
  // Entering the previous tab lands on its last view, so swiping back and forth is one strip.
  return dir === 1 ? to : viewUrl(to, (VIEWS[to]?.list.length ?? 1) - 1);
}

/** What a touch starting here belongs to: a field, a horizontally scrolling row, or nothing (the page). */
function owner(el: EventTarget | null): 'field' | 'row' | null {
  for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
    if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable || n.getAttribute('role') === 'slider' || n.hasAttribute('data-nogesture')) return 'field';
    if (n.scrollWidth > n.clientWidth + 1) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') return 'row';
    }
  }
  return null;
}

export type PullStage = 'idle' | 'pull' | 'release' | 'syncing' | 'done' | 'failed' | 'offline';
const RELEASE = 90;
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Direction of the last swipe, so the next page can slide in from that side; `view` = within the same tab. */
let lastSwipe: { dir: 1 | -1; view: boolean } | null = null;
export function takeSwipe() {
  const d = lastSwipe;
  lastSwipe = null;
  return d;
}

/** Scroll position (and page height, so it isn't clamped while the new view loads) kept across a swipe. */
let keep: { y: number; h: number } | null = null;
/** True right after a swipe: the page keeps its scroll position instead of going to the top. */
export const keepsScroll = () => !!keep;

/**
 * What a swipe moves. Between views of one tab the switch at the top stays put and only the view under it moves;
 * to another tab (or at the ends) the whole page moves.
 */
function movers(content: HTMLElement, view: boolean): HTMLElement[] {
  const kids = [...content.children] as HTMLElement[];
  if (!view) return [content];
  const first = kids[0];
  return first && (first.getAttribute('role') === 'tablist' || first.querySelector(':scope > [role=tablist]')) ? kids.slice(1) : [content];
}

export function usePageGestures(enabled: boolean, content: RefObject<HTMLElement | null>) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { engine } = useReady();
  const [pull, setPull] = useState(0);
  const [stage, setStage] = useState<PullStage>('idle');
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const { settings } = useSettings();
  const loc = useRef({ pathname, search, tabs: TABS as readonly string[] });
  loc.current = { pathname, search, tabs: TABS.filter((x) => !TAB_MODULE[x] || moduleOn(settings, TAB_MODULE[x]!)) };

  // After a swipe: keep the scroll position, and slide the new view in from the side it came from.
  useLayoutEffect(() => {
    const d = takeSwipe();
    const el = content.current;
    if (!d || !el) return;
    if (keep) {
      const k = keep;
      el.style.minHeight = `${k.h}px`;
      window.scrollTo(0, k.y);
      setTimeout(() => { el.style.minHeight = ''; }, 800);
      // Cleared after this commit, so the scroll reset of this same render still sees it.
      setTimeout(() => { keep = null; }, 0);
    }
    if (reduced()) return;
    for (const m of movers(el, d.view))
      m.animate([{ transform: `translateX(${d.dir * 40}%)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [pathname, search, content]);

  useEffect(() => {
    if (!enabled) return;
    let x0 = 0, y0 = 0, t0 = 0, axis: 'x' | 'y' | null = null, active = false, top = false, dx = 0, py = 0;
    let own: 'field' | 'row' | null = null;
    let moving: HTMLElement[] = [];
    const el = () => content.current;
    const isView = (to: string | null) => !!to && to.split('?')[0] === loc.current.pathname;
    const place = (x: number, anim: boolean) => {
      for (const m of moving) {
        m.style.transition = anim && !reduced() ? 'transform .22s cubic-bezier(.2,.8,.2,1)' : 'none';
        m.style.transform = x ? `translateX(${x}px)` : '';
      }
    };
    const start = (e: TouchEvent) => {
      active = false;
      if (e.touches.length !== 1 || document.querySelector('dialog[open]') || stageRef.current === 'syncing') return;
      own = owner(e.target);
      if (own === 'field') return;
      const p = e.touches[0];
      x0 = p.clientX; y0 = p.clientY; t0 = performance.now(); axis = null; dx = 0; py = 0; moving = [];
      top = window.scrollY <= 0;
      active = true;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const p = e.touches[0];
      const mx = p.clientX - x0, my = p.clientY - y0;
      if (!axis) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
        if (axis === 'x' && own === 'row') { active = false; return; }
        if (axis === 'y' && !(top && my > 0)) { active = false; return; }
      }
      e.preventDefault();
      if (axis === 'x') {
        const has = swipeTarget(loc.current.pathname, loc.current.search, mx < 0 ? 1 : -1, loc.current.tabs);
        dx = has ? mx : mx * 0.25;
        const c = el();
        const next = c ? movers(c, isView(has)) : [];
        if (next.length !== moving.length || next.some((m, i) => m !== moving[i])) { place(0, false); moving = next; }
        place(dx, false);
      } else {
        py = Math.max(0, my * 0.5);
        setPull(py);
        setStage(py >= RELEASE ? 'release' : 'pull');
      }
    };
    const end = () => {
      if (!active || !axis) { active = false; return; }
      active = false;
      const dt = Math.max(1, performance.now() - t0);
      if (axis === 'x') {
        const c = el();
        const w = window.innerWidth;
        const dir: 1 | -1 = dx < 0 ? 1 : -1;
        const to = swipeTarget(loc.current.pathname, loc.current.search, dir, loc.current.tabs);
        const commit = to && (Math.abs(dx) > w * 0.25 || Math.abs(dx) / dt > 0.5);
        place(commit ? -dir * w : 0, true);
        if (commit && to) {
          const view = isView(to);
          const go = () => {
            place(0, false);
            moving = [];
            lastSwipe = { dir, view };
            keep = { y: window.scrollY, h: c?.offsetHeight ?? 0 };
            navigate(to, { replace: view });
          };
          if (reduced()) go();
          else setTimeout(go, 200);
        }
        return;
      }
      if (py >= RELEASE) void runSync();
      else { setPull(0); setStage('idle'); }
    };
    const runSync = async () => {
      if (!navigator.onLine) {
        setStage('offline'); setPull(64);
        setTimeout(() => { setStage('idle'); setPull(0); }, 1500);
        return;
      }
      setStage('syncing'); setPull(64);
      await engine.sync().catch(() => undefined);
      const s = engine.getStatus();
      if (s.state === 'error' || s.state === 'offline') {
        setStage(s.state === 'offline' ? 'offline' : 'failed');
        setTimeout(() => { if (stageRef.current === 'failed' || stageRef.current === 'offline') { setStage('idle'); setPull(0); } }, 4000);
      } else {
        setDoneAt(s.lastSyncAt ?? Date.now());
        setStage('done');
        setTimeout(() => { setStage('idle'); setPull(0); }, 1500);
      }
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end, { passive: true });
    window.addEventListener('touchcancel', end, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, [enabled, content, engine, navigate]);

  return { pull, stage, doneAt, dismiss: () => { setStage('idle'); setPull(0); } };
}
