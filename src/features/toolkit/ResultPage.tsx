import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Check, ChevronRight, Download, FileLock, ImageDown, Scissors, Share2 } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { Button, Group, Row, SectionTitle } from '../../components/ui';
import { shareOrSave } from '../workbench/data';
import { moduleOn, useSettings } from '../../app/settings';
import { asFile, getResult, handFiles, kindOf } from './files';
import { usePreview, useFileSub } from './parts';

/** T10: the file a tool made: preview, Share, Save to Files, Save to vault, and the next tool for it. */
export function ToolResult() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const r = getResult();
  const sub = useFileSub();
  const preview = usePreview(r?.file, 300);
  const done = () => navigate('/tools', { replace: true });
  const { settings } = useSettings();
  const vault = moduleOn(settings, 'vault');
  if (!r)
    return (
      <SubPage title={t('tk.done')} back="/tools">
        <Link to="/tools" className="flex min-h-16 items-center gap-2 text-[16px] font-bold text-acc no-underline">{t('nav.tools')}<ChevronRight size={20} /></Link>
      </SubPage>
    );
  const f = r.file;
  const kind = kindOf(f);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;
  const next = (tool: string) => {
    handFiles([f]);
    navigate(`/tools/t/${tool}`);
  };
  return (
    <SubPage title={t('tk.done')} back="/tools" footer={<Button size="lg" full icon={Check} onClick={done}>{t('tk.done')}</Button>}>
      <div className="flex flex-col items-center pt-5 pb-1.5 text-center">
        <span className="flex size-[76px] items-center justify-center rounded-full bg-ok text-white"><Check size={38} /></span>
        <div className="mt-4 text-[24px] font-extrabold break-all">{f.name}</div>
        <div className="tnum mt-1 text-[15px] text-mut">{sub(f)}</div>
      </div>
      {preview && (
        <div className="mt-4 flex justify-center">
          <img src={preview} alt="" className="max-h-[200px] max-w-[150px] rounded-[10px] bg-white object-contain shadow-[0_8px_22px_-10px_rgba(0,0,0,.35)]" />
        </div>
      )}
      <SectionTitle title={t('tk.next')} />
      <Group>
        {canShare && <Row icon={Share2} title={t('bench.share')} chevron onClick={() => void shareOrSave(asFile(f), true)} />}
        <Row icon={Download} title={t('bench.saveToFiles')} chevron onClick={() => void shareOrSave(asFile(f), false)} />
        {vault && <Row icon={FileLock} title={t('tk.saveToVault')} chevron to="/tools/vault/new?import=1" />}
        {kind === 'pdf' && r.tool !== t('tools.splitPdf') && <Row icon={Scissors} title={t('tk.splitThis')} chevron onClick={() => next('splitPdf')} />}
        {(kind === 'image' || kind === 'heic') && r.tool !== t('tools.compressImage') && <Row icon={ImageDown} title={t('tk.compressThis')} chevron onClick={() => next('compressImage')} />}
      </Group>
    </SubPage>
  );
}
