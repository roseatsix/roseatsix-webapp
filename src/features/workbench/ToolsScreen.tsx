import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  Check, ChevronRight, Combine, Download, EyeOff, FileArchive, FileDown, FileImage, FileText, ImageDown, NotebookPen, Plus, Repeat2, Scaling, ScanEye,
  ScanText, Scissors, Share2, Stamp, Table2, X
} from 'lucide-react';
import { TabPage, SubPage } from '../../app/layout';
import { Button, Group, IconButton, IconTile, Row, Segmented, tone, type Icon } from '../../components/ui';
import { fmtSize, kindOf, onHandoff, peekFiles, takeFiles } from '../toolkit/files';
import { fmtDate, fmtNumber } from '../../i18n/format';
import { useIsDesktop } from '../../screens/useIsDesktop';
import { canShareFiles, getOutput, shareOrSave, useBenchItems, type ItemRec } from './data';
import { moduleOn, useSettings } from '../../app/settings';
import { VaultRows } from '../vault/parts';

const TOOLS: [Icon, string][] = [
  [Combine, 'mergePdf'], [Scissors, 'splitPdf'], [FileDown, 'compressPdf'], [ImageDown, 'compressImage'], [Scaling, 'resizeImage'],
  [Repeat2, 'convert'], [ScanText, 'ocr'], [Stamp, 'watermark'], [EyeOff, 'hideDetails'], [FileArchive, 'shrinkZip']
];

/** Tools view: the document tools, the vault (documents by days to expiry, Quick view), notes and export. */
/** Files shared to the APK from another app: the next tool tapped opens with them. */
function SharedFiles() {
  const { t } = useTranslation();
  const files = useSyncExternalStore(onHandoff, peekFiles);
  if (!files.length) return null;
  return (
    <div className="mb-[30px]">
      <div className="flex items-center gap-1.5">
        <h2 className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.02em]">{t('tools.shared')}</h2>
        <IconButton icon={X} label={t('common.remove')} onClick={() => void takeFiles()} />
      </div>
      <Group className="grp mt-2.5">
        {files.map((f) => <Row key={f.id} icon={kindOf(f) === 'pdf' ? FileText : FileImage} title={f.name} value={fmtSize(f.bytes.length)} valueTone="mut" />)}
      </Group>
    </div>
  );
}

function ToolsPane() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const { settings } = useSettings();
  const vault = moduleOn(settings, 'vault');
  const head = (title: string, to: string, first?: boolean) => (
    <Link to={to} className={`${first ? 'mt-0' : 'mt-[30px]'} mb-0.5 flex items-center gap-1.5 text-ink no-underline`}>
      <h2 className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.02em]">{title}</h2>
      <ChevronRight size={22} strokeWidth={2.4} />
    </Link>
  );
  const vaultPart = vault && (
    <div>
      {head(t('tools.vault'), '/tools/vault', wide)}
      <VaultRows />
      <Button variant="soft" full icon={ScanEye} to="/tools/vault/quick" className="mt-4 bg-card">{t('vault.quickView')}</Button>
    </div>
  );
  const rest = (
    <div>
      {vault && (
        <>
          {head(t('tools.notes'), '/tools/notes', wide)}
          <Group className="grp">
            <Row icon={NotebookPen} title={t('tools.allNotes')} sub={t('tools.markdown')} to="/tools/notes" />
          </Group>
        </>
      )}
      <Group className={`grp ${vault || !wide ? 'mt-[30px]' : ''}`}>
        <Row icon={Download} title={t('tools.export')} sub={t('tools.exportFormats')} chevron to="/tools/export" />
      </Group>
    </div>
  );
  return (
    <div>
      <SharedFiles />
      <h2 className="m-0 text-[21px] font-extrabold tracking-[-0.02em]">{t('tools.documentTools')}</h2>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        {TOOLS.map(([I, k], i) => (
          <Link key={k} to={`/tools/t/${k}`} className={`${tone(i)} flex min-h-[92px] flex-col items-start justify-between gap-2.5 rounded-[26px] bg-(--in) p-4 text-[15px] font-bold text-ink no-underline`}>
            <span className="text-acc"><I size={28} /></span>{t(`tools.${k}`)}
          </Link>
        ))}
      </div>
      {wide ? (
        <div className="mt-[30px] grid grid-cols-2 items-start gap-12">
          {vaultPart || rest}
          {vaultPart ? rest : null}
        </div>
      ) : (
        <>
          {vaultPart}
          {rest}
        </>
      )}
    </div>
  );
}

function ItemRows({ items }: { items: ItemRec[] }) {
  const { t } = useTranslation();
  return (
    <>
      {items.map((it) => {
        const d = it.data;
        const sub = d.kind === 'convert'
          ? t(d.convert?.format === 'csv' ? 'bench.textToCsv' : 'bench.textToExcel')
          : t('bench.fieldsN', { count: d.template?.fields.length ?? 0, n: fmtNumber(d.template?.fields.length ?? 0) });
        return (
          <Row key={it.id} to={`/tools/bench/${it.id}`} icon={d.kind === 'convert' ? Table2 : FileText} title={d.name} sub={sub}
            value={d.lastRunAt ? fmtDate(d.lastRunAt, { day: 'numeric', month: 'short' }) : undefined} />
        );
      })}
    </>
  );
}

function BenchPane() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const { list } = useBenchItems();
  const converts = list.filter((x) => x.data.kind === 'convert');
  const templates = list.filter((x) => x.data.kind === 'template');
  const newBtn = <Button variant="soft" icon={Plus} to="/tools/bench/new">{t('bench.newRecipe')}</Button>;
  const convert = converts.length > 0 && (
    <>
      <h2 className="mt-[30px] mb-0.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.convert')}</h2>
      <ItemRows items={converts} />
    </>
  );
  const tpl = templates.length > 0 && (
    <>
      <h2 className={`${wide ? 'mt-0' : 'mt-[30px]'} mb-0.5 text-[21px] font-extrabold tracking-[-0.02em]`}>{t('bench.templates')}</h2>
      <ItemRows items={templates} />
    </>
  );
  if (wide)
    return (
      <div className="grid grid-cols-2 gap-12 px-3">
        <div><div className="mb-1.5 flex">{newBtn}</div>{convert}</div>
        <div>{tpl}</div>
      </div>
    );
  return (
    <>
      <div className="mt-[18px] mb-1.5 flex">{newBtn}</div>
      {convert}
      {tpl}
    </>
  );
}

export type ToolsView = 'tools' | 'bench';

/** Tools tab (Main-tools-bench): Tools | Workbench. */
export function ToolsScreen() {
  const { t } = useTranslation();
  const wide = useIsDesktop();
  const [params, setParams] = useSearchParams();
  const view: ToolsView = params.get('view') === 'bench' ? 'bench' : 'tools';
  return (
    <TabPage title={t('nav.tools')}>
      <Segmented label={t('nav.tools')} value={view} onChange={(v) => setParams(v === 'tools' ? {} : { view: v }, { replace: true })}
        className={wide ? 'mx-3 mb-6 max-w-[480px] bg-card' : 'mb-5'}
        options={[{ value: 'tools', label: t('nav.tools') }, { value: 'bench', label: t('bench.title') }]} />
      {view === 'tools' ? <ToolsPane /> : <BenchPane />}
    </TabPage>
  );
}

/** W02: choose what to make. */
export function NewRecipe() {
  const { t } = useTranslation();
  return (
    <SubPage narrow title={t('bench.newRecipe')} back="/tools?view=bench">
      <Group>
        <Row to="/tools/bench/new/convert" lead={<IconTile icon={Table2} />} title={t('bench.convertRecipe')} sub={t('bench.textToExcelOrCsv')} chevron />
        <Row to="/tools/bench/new/template" lead={<IconTile icon={FileText} />} title={t('bench.fillInTemplate')} sub={t('bench.textWithFields')} chevron />
      </Group>
    </SubPage>
  );
}

const kb = (n: number) => Math.max(1, Math.round(n / 1024));

/** W08 / W09: the file that was made; Share, Save to Files, Done back to Workbench. */
export function BenchResult() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const out = getOutput();
  const done = () => navigate('/tools?view=bench', { replace: true });
  const canShare = canShareFiles();
  return (
    <SubPage narrow title={t('bench.done')} back="/tools?view=bench" footer={<Button size="lg" full icon={Check} onClick={done}>{t('bench.done')}</Button>}>
      {out ? (
        <>
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <span className="flex size-[88px] items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ok)_14%,var(--card))] text-ok"><Check size={40} /></span>
            <div className="mt-2 text-[19px] font-extrabold break-all">{out.file.name}</div>
            <div className="tnum text-[15px] font-bold text-mut">
              {[
                out.rows !== undefined ? t('bench.rowsN', { count: out.rows, n: fmtNumber(out.rows) }) : null,
                out.cols !== undefined ? t('bench.colsN', { count: out.cols, n: fmtNumber(out.cols) }) : null,
                t('bench.kb', { n: fmtNumber(kb(out.file.size)) })
              ].filter(Boolean).join(' · ')}
            </div>
          </div>
          <h2 className="mt-4 mb-1.5 text-[21px] font-extrabold tracking-[-0.02em]">{t('bench.next')}</h2>
          <Group>
            {canShare && <Row icon={Share2} title={t('bench.share')} chevron onClick={() => void shareOrSave(out.file, true)} />}
            <Row icon={Download} title={t('bench.saveToFiles')} chevron onClick={() => void shareOrSave(out.file, false)} />
          </Group>
        </>
      ) : (
        <Link to="/tools?view=bench" className="flex min-h-16 items-center gap-2 text-[16px] font-bold text-acc no-underline">{t('bench.title')}<ChevronRight size={20} /></Link>
      )}
    </SubPage>
  );
}
