import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Keyboard, X, Zap, ZapOff } from 'lucide-react';
import { useBack } from '../../app/layout';
import { findByCode, fmtBarcode, labelIdFrom, normBarcode, stockOf } from '../../domain/inventory';
import { getDetector } from '../../files/barcode';
import { fmtNumber } from '../../i18n/format';
import { useInventory } from './data';
import { lookupBarcode } from './ItemPages';
import { itemIcon } from './parts';

type Hit = { code: string; itemId: string | null; name: string | null };

/** H01: live barcode / QR scan. Known item → Add; unknown code → New item; a QR label opens its item or place. */
export function ScanItem() {
  const { t } = useTranslation();
  const back = useBack('/home');
  const navigate = useNavigate();
  const inv = useInventory();
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [hit, setHit] = useState<Hit | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const invRef = useRef(inv);
  invRef.current = inv;

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) return setFailed(true);
    let s: MediaStream | null = null;
    let gone = false;
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then((ms) => {
        if (gone) return ms.getTracks().forEach((x) => x.stop());
        s = ms;
        setStream(ms);
        const caps = ms.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorch(caps?.torch ? false : null);
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      s?.getTracks().forEach((x) => x.stop());
    };
  }, []);
  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
  }, [stream]);

  const handle = (raw: string) => {
    const code = normBarcode(raw);
    const found = findByCode(code, invRef.current.items, invRef.current.places);
    if (found?.kind === 'place') return navigate(`/home/places/${found.id}`, { replace: true });
    if (found && labelIdFrom(code)) return navigate(`/home/items/${found.id}`, { replace: true });
    if (labelIdFrom(code)) return; // a label from elsewhere: ignore
    setHit((h) => (h?.code === code ? h : { code, itemId: found?.id ?? null, name: null }));
    if (!found && navigator.onLine) void lookupBarcode(code).then((name) => setHit((h) => (h?.code === code ? { ...h, name } : h)));
  };

  // Read a frame every 250 ms while the camera runs.
  useEffect(() => {
    if (!stream) return;
    let stop = false;
    let timer = 0;
    void getDetector().then((d) => {
      const tick = async () => {
        if (stop) return;
        const v = video.current;
        if (v && v.readyState >= 2) {
          const found = await d.detect(v).catch(() => []);
          if (found[0]?.rawValue) handle(found[0].rawValue);
        }
        timer = window.setTimeout(() => void tick(), 250);
      };
      void tick();
    }).catch(() => setFailed(true));
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [stream]);

  const flip = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track || torch === null) return;
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => undefined);
    setTorch(!torch);
  };
  const glass = 'flex items-center justify-center border-0 bg-white/14 p-0 text-white';
  const item = hit?.itemId ? inv.itemById.get(hit.itemId) : undefined;
  const I = item ? itemIcon(item.data, item.data.categoryId ? inv.catById.get(item.data.categoryId) : undefined) : null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#2a2a33,#101014_70%)] text-white">
      {stream && <video ref={video} autoPlay playsInline muted className="absolute inset-0 size-full object-cover" />}
      <div className="absolute inset-x-0 top-0 z-[3] flex h-16 items-center px-2.5 pt-[env(safe-area-inset-top)]">
        <button type="button" aria-label={t('common.close')} onClick={back} className={`${glass} size-[46px] rounded-full`}><X size={24} /></button>
        <h1 className="m-0 flex-1 text-center text-[20px] font-extrabold">{t('home.scan')}</h1>
        {torch !== null ? (
          <button type="button" aria-label={t('scan.flash')} aria-pressed={torch} onClick={() => void flip()} className={`${glass} size-[46px] rounded-full`}>{torch ? <Zap size={22} /> : <ZapOff size={22} />}</button>
        ) : (
          <button type="button" aria-label={t('home.typeCode')} onClick={() => setTyping(true)} className={`${glass} size-[46px] rounded-full`}><Keyboard size={22} /></button>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-10 top-[calc(50%-160px)] flex h-[200px] items-center justify-center rounded-[24px] border-[3px] border-solid border-white">
        <span className="absolute inset-x-3.5 top-1/2 h-[3px] rounded-[3px] bg-acc" />
      </div>
      {failed && !hit && !typing && (
        <div className="absolute inset-x-4 bottom-[30px] flex flex-col items-center gap-3 rounded-[30px] bg-white p-[18px] text-[#222]">
          <div className="text-[16px] font-bold">{t('home.noCamera')}</div>
          <button type="button" onClick={() => setTyping(true)} className="h-12 rounded-full border-0 bg-acc px-5 text-[15px] font-extrabold text-onacc">{t('home.typeCode')}</button>
        </div>
      )}
      {typing && !hit && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { handle(typed); setTyping(false); } }}
          className="absolute inset-x-4 bottom-[30px] flex items-center gap-3 rounded-[30px] bg-white p-3 pl-5 text-[#222]">
          <input autoFocus inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t('home.barcode')} placeholder={t('home.barcode')}
            className="tnum min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] font-bold text-[#222] outline-none" />
          <button type="submit" className="h-12 rounded-full border-0 bg-acc px-5 text-[15px] font-extrabold text-onacc">{t('common.done')}</button>
        </form>
      )}
      {hit && (
        <div className="absolute inset-x-4 bottom-[30px] flex items-center gap-3.5 rounded-[30px] bg-white p-[18px] text-[#222]">
          {I && <span className="flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-[#f0ebe3] text-[#8a6d3b]"><I size={28} /></span>}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-extrabold">{item?.data.name ?? hit.name ?? t('home.unknownCode')}</div>
            <div className="tnum mt-0.5 truncate text-[14px] text-[#777]">
              {item ? t('home.codeStock', { code: fmtBarcode(hit.code), n: fmtNumber(stockOf((inv.batchesOf.get(item.id) ?? []).map((b) => b.data))) }) : fmtBarcode(hit.code)}
            </div>
          </div>
          <button type="button"
            onClick={() => navigate(item ? `/home/items/${item.id}?add=1` : `/home/items/new?code=${hit.code}${hit.name ? `&name=${encodeURIComponent(hit.name)}` : ''}`)}
            className="h-12 shrink-0 rounded-full border-0 bg-acc px-5 text-[15px] font-extrabold text-onacc">
            {t(item ? 'common.add' : 'home.newItem')}
          </button>
        </div>
      )}
    </div>
  );
}

/** `/q/:id`: a printed QR label opened by any camera app. */
export function LabelRedirect() {
  const { id } = useParams();
  const inv = useInventory();
  if (!inv.loaded) return null;
  const hit = id ? findByCode(`/q/${id}`, inv.items, inv.places) : null;
  return <Navigate to={hit?.kind === 'item' ? `/home/items/${hit.id}` : hit?.kind === 'place' ? `/home/places/${hit.id}` : '/home'} replace />;
}
