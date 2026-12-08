import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { Copy, RotateCcw } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useToast } from '../../app/toast';
import { IconButton } from '../../components/ui';
import { formatValue, renderTemplate } from '../../domain/workbench';
import { fmtDate, fmtNumber, fmtTime } from '../../i18n/format';
import { ConvertEditor, ConvertRun } from './ConvertPages';
import { useBenchItem, useRuns, type ItemRec } from './data';
import { fieldLabel, TemplateEditor, TemplateRun } from './TemplatePages';

const when = (at: number) => `${fmtDate(at, { day: 'numeric', month: 'short' })}, ${fmtTime(at)}`;
const th = 'px-3 py-3 text-left text-[12px] font-extrabold whitespace-nowrap text-mut';
const td = 'tnum px-3 py-3 text-[14px] font-semibold whitespace-nowrap';

/** W10 / W13 / WD3 / WD4: one row per run. */
function History({ rec }: { rec: ItemRec }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const runs = useRuns(rec.id);
  const tpl = rec.data.template;
  const fields = tpl?.fields ?? [];
  const copy = async (values: Record<string, string>) => {
    if (!tpl) return;
    const text = renderTemplate(tpl, values).text;
    try {
      await navigator.clipboard.writeText(text);
      toast({ text: t('bench.copied') });
    } catch {
      toast({ text: text.slice(0, 80) });
    }
  };
  const again = (runId: string) => navigate(`/tools/bench/${rec.id}${rec.data.kind === 'template' ? `?run=${runId}` : ''}`);
  const head = rec.data.kind === 'template'
    ? fields.map((f) => fieldLabel(f.name))
    : [t('bench.source'), t('bench.kept'), t('bench.skipped'), t('bench.removed'), t('bench.fileCol')];
  return (
    <SubPage title={t('bench.historyOf', { name: rec.data.name })} back={`/tools/bench/${rec.id}`}>
      {runs.length === 0 ? (
        <p className="m-0 py-3 text-[15px] font-bold text-mut">{t('bench.noRuns')}</p>
      ) : (
        <div className="no-scrollbar relative -mx-[22px] overflow-x-auto px-[22px] lg:mx-0 lg:px-0">
          <table className="w-full border-collapse rounded-[22px] bg-(--in)">
            <thead>
              <tr className="border-0 border-b border-solid border-ln">
                <th className={th}>{t('bench.time')}</th>
                {head.map((h, i) => <th key={i} className={`${th} ${rec.data.kind === 'convert' && i > 0 && i < 4 ? 'text-right' : ''}`}>{h}</th>)}
                <th className={th}><span className="sr-only">{t('bench.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-0 border-b border-solid border-ln last:border-b-0">
                  <td className={`${td} text-mut`}>{when(r.data.runAt)}</td>
                  {rec.data.kind === 'template'
                    ? fields.map((f) => <td key={f.name} className={`${td} ${f.type === 'number' ? 'text-right' : ''}`}>{formatValue(f, r.data.values?.[f.name] ?? '')}</td>)
                    : (
                      <>
                        <td className={td}>{r.data.source || t('bench.pastedText')}</td>
                        <td className={`${td} text-right`}>{fmtNumber(r.data.kept ?? 0)}</td>
                        <td className={`${td} text-right`}>{fmtNumber(r.data.skipped ?? 0)}</td>
                        <td className={`${td} text-right`}>{fmtNumber(r.data.removed ?? 0)}</td>
                        <td className={td}>{r.data.output}</td>
                      </>
                    )}
                  <td className="px-1 py-1 whitespace-nowrap">
                    <span className="flex">
                      <IconButton icon={RotateCcw} size={20} label={t('bench.runAgain')} onClick={() => again(r.id)} />
                      {rec.data.kind === 'template' && <IconButton icon={Copy} size={20} label={t('bench.copy')} onClick={() => void copy(r.data.values ?? {})} />}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SubPage>
  );
}

function useRec() {
  const { id } = useParams();
  return useBenchItem(id);
}

/** /tools/bench/:id */
export function BenchRunRoute() {
  const rec = useRec();
  if (!rec) return null;
  return rec.data.kind === 'convert' ? <ConvertRun key={rec.id} rec={rec} /> : <TemplateRun key={rec.id} rec={rec} />;
}

/** /tools/bench/:id/edit */
export function BenchEditRoute() {
  const rec = useRec();
  if (!rec) return null;
  return rec.data.kind === 'convert' ? <ConvertEditor key={rec.id} rec={rec} /> : <TemplateEditor key={rec.id} rec={rec} />;
}

/** /tools/bench/:id/history */
export function BenchHistoryRoute() {
  const rec = useRec();
  return rec ? <History rec={rec} /> : null;
}

export function NewConvertRoute() {
  return <ConvertEditor rec={null} />;
}

export function NewTemplateRoute() {
  return <TemplateEditor rec={null} />;
}
