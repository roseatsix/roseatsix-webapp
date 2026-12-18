import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, CloudUpload, DatabaseBackup, Download, FileUp, HardDrive, House, Lock, NotebookPen, Repeat, RotateCcw, Wallet, type LucideIcon } from 'lucide-react';
import { SubPage } from '../../app/layout';
import { useReady } from '../../app/session';
import { moduleOn, useSettings } from '../../app/settings';
import { useToast } from '../../app/toast';
import { useOnline } from '../../app/useSync';
import { BadArchiveError, EXPORT_MODULES, type ExportModule } from '../../backup/archive';
import { exportArchive, exportFileName, importArchive, listBackups, restoreBackup, type ImportResult } from '../../backup/backup';
import { Button, Empty, Group, Row, SectionTitle, Switch } from '../../components/ui';
import { ConfirmDialog } from '../../components/Sheet';
import type { DriveFile } from '../../files/drive';
import { BadFileError } from '../../files/fileCrypto';
import { useFiles } from '../../files/FilesProvider';
import { driveToken } from '../../files/driveAuth';
import { fmtBytes, fmtDate, fmtDateTime, fmtNumber } from '../../i18n/format';
import { shareOrSave } from '../workbench/data';
import { useBackupNow, useFileCtx, withDrive } from './useBackup';

function useImportToast() {
  const { t } = useTranslation();
  const toast = useToast();
  const files = useFiles();
  return useCallback(
    (r: ImportResult) => {
      toast({ text: t('backup.restoredN', { count: r.restored, n: fmtNumber(r.restored) }) });
      if (r.files) files.saved();
    },
    [toast, files, t]
  );
}

/**
 * Import a backup or export file (.zip) picked from the device; records are merged like a restore.
 * Render `input` once on the page and call `pick` from a tap.
 */
export function useImportFile() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const ctx = useFileCtx();
  const toast = useToast();
  const done = useImportToast();
  const ref = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    setImporting(true);
    try {
      done(await importArchive(repo, ctx, new Uint8Array(await f.arrayBuffer())));
    } catch (e) {
      toast({ text: e instanceof BadArchiveError ? t('backup.badFile') : t('backup.restoreFailed') });
    } finally {
      setImporting(false);
      if (ref.current) ref.current.value = '';
    }
  };
  const input = <input ref={ref} type="file" accept=".zip,application/zip" hidden onChange={(e) => void importFile(e.target.files?.[0])} />;
  return { importing, pick: () => ref.current?.click(), input };
}

/** ST08: weekly backup, last backup, size; Restore and Import file; Export; Back up now. */
export function BackupPage() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const toast = useToast();
  const online = useOnline();
  const { run, busy } = useBackupNow();
  const { importing, pick, input } = useImportFile();
  const b = settings.backup;

  const backUp = () =>
    void run().then(
      (ok) => ok === true && toast({ text: t('backup.done') }),
      () => toast({ text: t('backup.failed') })
    );


  return (
    <SubPage narrow title={t('backup.title')}
      footer={<Button size="lg" full icon={CloudUpload} disabled={busy || !online} onClick={backUp}>{busy ? t('backup.running') : t('backup.now')}</Button>}>
      <Group>
        <Row icon={Repeat} title={t('backup.weekly')} sub={t('backup.googleDrive')}
          right={<Switch on={b?.weekly !== false} label={t('backup.weekly')} onChange={(on) => void update({ backup: { ...b, weekly: on } })} />} />
        <Row icon={Clock} title={t('backup.last')} value={b?.lastAt ? fmtDateTime(b.lastAt) : t('sync.never')} valueTone={b?.lastAt ? 'ink' : 'mut'} />
        {b?.size ? <Row icon={HardDrive} title={t('backup.size')} value={fmtBytes(b.size)} /> : null}
      </Group>
      <SectionTitle title={t('backup.restore')} />
      <Group>
        <Row icon={RotateCcw} title={t('backup.restoreFrom')} chevron to="/settings/backup/restore" />
        <Row icon={FileUp} title={t('backup.importFile')} chevron disabled={importing} onClick={pick} />
      </Group>
      {input}
      <SectionTitle title={t('tools.export')} />
      <Group>
        <Row icon={Download} title={t('backup.exportData')} sub={t('tools.exportFormats')} chevron to="/tools/export" />
      </Group>
    </SubPage>
  );
}

/** Backups in Google Drive, newest first; tap one to restore it (merged, nothing newer is overwritten). */
export function RestorePage() {
  const { t } = useTranslation();
  const { repo } = useReady();
  const ctx = useFileCtx();
  const toast = useToast();
  const files = useFiles();
  const online = useOnline();
  const done = useImportToast();
  const [list, setList] = useState<DriveFile[] | null>(null);
  const [pick, setPick] = useState<DriveFile | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (ask: boolean) => {
      setBusy(true);
      try {
        const r = await withDrive((d) => listBackups(d), ask);
        if (r !== 'redirecting' && r !== 'no-access') setList(r);
      } catch {
        toast({ text: t('files.failed') });
      } finally {
        setBusy(false);
      }
    },
    [toast, t]
  );

  // Drive access may already be held, or arrive back from the iPhone redirect (FilesProvider takes it).
  useEffect(() => {
    if (list === null && driveToken() && online) void load(false);
  }, [files.busy, online, list, load]);

  const restore = async (f: DriveFile) => {
    setPick(null);
    setBusy(true);
    try {
      const r = await withDrive((d) => restoreBackup(repo, ctx, d, f));
      if (r !== 'redirecting' && r !== 'no-access') done(r);
    } catch (e) {
      toast({ text: e instanceof BadFileError ? t('backup.badFile') : t('backup.restoreFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage narrow title={t('backup.restoreFrom')}>
      {list === null ? (
        <Group>
          <Row icon={HardDrive} title={t('backup.googleDrive')} value={t('backup.connect')} valueTone="acc" chevron disabled={busy || !online} onClick={() => void load(true)} />
        </Group>
      ) : list.length === 0 ? (
        <Empty icon={DatabaseBackup} title={t('backup.none')} />
      ) : (
        <Group>
          {list.map((f) => (
            <Row key={f.id} icon={DatabaseBackup} title={fmtDateTime(f.createdAt)} value={fmtBytes(f.size)} valueTone="mut" chevron disabled={busy} onClick={() => setPick(f)} />
          ))}
        </Group>
      )}
      {pick && (
        <ConfirmDialog title={t('backup.restoreQ')} detail={fmtDateTime(pick.createdAt)} confirm={t('backup.restore')} tone="primary" icon={RotateCcw}
          onClose={() => setPick(null)} onConfirm={() => void restore(pick)} />
      )}
    </SubPage>
  );
}

const MODULE_ROW: Record<ExportModule, { icon: LucideIcon; label: string }> = {
  journal: { icon: NotebookPen, label: 'nav.journal' },
  money: { icon: Wallet, label: 'nav.money' },
  home: { icon: House, label: 'nav.home' },
  vault: { icon: Lock, label: 'tools.vault' }
};

/** V07: pick modules, export one ZIP (JSON, CSV, Markdown, files); backup rows lead to ST08. */
export function ExportPage() {
  const { t } = useTranslation();
  const ctx = useFileCtx();
  const toast = useToast();
  const { settings } = useSettings();
  const shown = EXPORT_MODULES.filter((m) => moduleOn(settings, m));
  const [off, setOff] = useState<ExportModule[]>([]);
  const [busy, setBusy] = useState(false);
  const chosen = shown.filter((m) => !off.includes(m));

  const go = async () => {
    setBusy(true);
    try {
      const now = Date.now();
      const { bytes, missing } = await exportArchive(ctx, chosen, now);
      const file = new File([new Uint8Array(bytes)], exportFileName(now), { type: 'application/zip' });
      await shareOrSave(file, true);
      if (missing) toast({ text: t('backup.missingFiles', { count: missing, n: fmtNumber(missing) }) });
    } catch {
      toast({ text: t('backup.exportFailed') });
    } finally {
      setBusy(false);
    }
  };

  const last = settings.backup?.lastAt;
  return (
    <SubPage narrow title={t('tools.export')}
      footer={<Button size="lg" full icon={Download} disabled={busy || !chosen.length} onClick={() => void go()}>{t('tools.export')}</Button>}>
      <SectionTitle title={t('tools.export')} first />
      <Group>
        {shown.map((m) => {
          const { icon, label } = MODULE_ROW[m];
          const on = !off.includes(m);
          return <Row key={m} icon={icon} title={t(label)} right={<Switch on={on} label={t(label)} onChange={(v) => setOff((o) => (v ? o.filter((x) => x !== m) : [...o, m]))} />} />;
        })}
      </Group>
      <SectionTitle title={t('backup.title')} />
      <Group>
        <Row icon={DatabaseBackup} title={t('backup.file')} sub={last ? t('backup.lastOn', { date: fmtDate(last, { day: 'numeric', month: 'short' }) }) : t('sync.never')} chevron to="/settings/backup" />
        <Row icon={RotateCcw} title={t('backup.restore')} chevron to="/settings/backup/restore" />
      </Group>
    </SubPage>
  );
}
