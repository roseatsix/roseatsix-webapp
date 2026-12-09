import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router';
import { AuthProvider, useReady, useUser, useVault, VaultProvider } from './app/session';
import { PreUnlockAppearance, SettingsProvider } from './app/settings';
import { Shell } from './app/Shell';
import { RefreshCw } from 'lucide-react';
import { Button } from './components/ui';
import { GardenSheet } from './features/security/LockScreen';
import { LockGate } from './features/security/lock';
import { GcalPage } from './features/settings/GcalPage';
import { NotificationsPage } from './features/settings/NotificationsPage';
import { PassphrasePage, RecoveryPage, SecurityPage } from './features/settings/SecurityPages';
import { GeneralPage, ModulesPage, SettingsScreen, TodayCardsPage } from './features/settings/SettingsScreen';
import { SyncPage } from './features/settings/SyncPage';
import { ToastProvider } from './app/toast';
import { CaptureProvider } from './features/capture/CaptureProvider';
import { FilesProvider } from './files/FilesProvider';
import { CategoriesScreen, CategoryEdit } from './features/categories/CategoriesScreen';
import { EntryDetail, EntryForm } from './features/journal/EntryPages';
import { Review } from './features/journal/Review';
import { RemindersPage } from './features/reminders/RemindersPage';
import { BackupScheduler } from './features/backup/useBackup';
import { BenchResult, NewRecipe, ToolsScreen } from './features/workbench/ToolsScreen';
// Document tools load on first use (pdf-lib, pdf.js, fflate stay out of the main bundle).
const ToolRoute = lazy(() => import('./features/toolkit/ToolRoute'));
const ToolResult = lazy(() => import('./features/toolkit/ResultPage').then((m) => ({ default: m.ToolResult })));
const vaultPage = (name: keyof typeof import('./features/vault/VaultPages')) => lazy(() => import('./features/vault/VaultPages').then((m) => ({ default: m[name] as () => React.ReactNode })));
const notesPage = (name: keyof typeof import('./features/vault/NotesPages')) => lazy(() => import('./features/vault/NotesPages').then((m) => ({ default: m[name] as () => React.ReactNode })));
const VaultList = vaultPage('VaultList');
const VaultDocPage = vaultPage('VaultDocPage');
const VaultForm = vaultPage('VaultForm');
const VaultQuickView = vaultPage('VaultQuickView');
const VaultFilePage = vaultPage('VaultFilePage');
const NotesList = notesPage('NotesList');
const NoteEditor = notesPage('NoteEditor');
const backupPage = (name: keyof typeof import('./features/backup/BackupPages')) => lazy(() => import('./features/backup/BackupPages').then((m) => ({ default: m[name] as () => React.ReactNode })));
const BackupPage = backupPage('BackupPage');
const RestorePage = backupPage('RestorePage');
const ExportPage = backupPage('ExportPage');
const lazyEl = (C: React.ComponentType) => <Suspense fallback={null}><C /></Suspense>;
import { BenchEditRoute, BenchHistoryRoute, BenchRunRoute, NewConvertRoute, NewTemplateRoute } from './features/workbench/BenchPages';
import { MoneyScreen } from './features/money/MoneyScreen';
import { BudgetsPage, MonthPage } from './features/money/MonthPages';
import { TransactionsTable } from './features/money/TransactionsTable';
import { SubDetail, SubForm } from './features/money/SubPages';
import { AssignRedirect, SplitDetail, SplitEditor } from './features/money/SplitPages';
import { ScanReceipt } from './features/money/ScanPages';
import { TxDetail, TxForm } from './features/money/TxPages';
import { WideOnly } from './screens/WideOnly';
import { HomeScreen } from './features/home/HomeScreen';
import { LabelRedirect, ScanItem } from './features/home/ScanItem';
import { InventoryList, ItemDetail, ItemForm } from './features/home/ItemPages';
import { PlacePage, PlacesPage } from './features/home/PlacePages';
import { AttentionPage, ShoppingPage } from './features/home/AttentionPages';
import { ReminderSync } from './features/reminders/ReminderSync';
import { HabitDetail, HabitEdit, HabitsScreen } from './features/habits/HabitsScreen';
import { JournalScreen } from './features/journal/JournalScreen';
import { SearchPage } from './features/search/SearchPage';
import { TagDetail, TagsScreen } from './features/tags/TagsPages';
import { TaskDetail } from './features/tasks/TaskDetail';
import { TaskEdit } from './features/tasks/TaskEdit';
import { TasksScreen } from './features/tasks/TasksScreen';
import { Setup } from './screens/Setup';
import { SignIn } from './screens/SignIn';
import { Today } from './screens/Today';
import { Unlock } from './screens/Unlock';

function Message({ text, retry }: { text: string; retry?: () => void }) {
  const { t } = useTranslation();
  return (
    <GardenSheet top={360} icon={112}>
      <div className="flex flex-1 flex-col gap-4 px-[22px] pt-[34px]">
        <p className="m-0 text-center text-[17px] font-bold">{text}</p>
        {retry && <Button size="lg" full icon={RefreshCw} onClick={retry}>{t('sync.retry')}</Button>}
      </div>
    </GardenSheet>
  );
}

/** Every screen of the unlocked app (also used by the UI tests). */
/** A fresh editor per note (the route's id is read once). */
function NoteEditorKeyed() {
  const { id } = useParams();
  return <NoteEditor key={id} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Today />} />
      <Route path="/journal" element={<JournalScreen />} />
      <Route path="/journal/year" element={<Navigate to="/journal?view=year" replace />} />
      <Route path="/journal/month" element={<Navigate to="/journal?view=month" replace />} />
      <Route path="/journal/review" element={<Review />} />
      <Route path="/journal/new" element={<EntryForm />} />
      <Route path="/journal/entry/:id" element={<EntryDetail />} />
      <Route path="/journal/entry/:id/edit" element={<EntryForm />} />
      <Route path="/journal/categories" element={<CategoriesScreen />} />
      <Route path="/journal/categories/:id" element={<CategoryEdit />} />
      <Route path="/settings/reminders" element={<RemindersPage />} />
      <Route path="/tasks" element={<TasksScreen />} />
      <Route path="/habits" element={<HabitsScreen />} />
      <Route path="/habits/new" element={<HabitEdit />} />
      <Route path="/habits/:id" element={<HabitDetail />} />
      <Route path="/habits/:id/edit" element={<HabitEdit />} />
      <Route path="/tasks/new" element={<TaskEdit />} />
      <Route path="/tasks/:id" element={<TaskDetail />} />
      <Route path="/tasks/:id/edit" element={<TaskEdit />} />
      <Route path="/money" element={<MoneyScreen />} />
      <Route path="/money/new" element={<TxForm />} />
      <Route path="/money/tx/:id" element={<TxDetail />} />
      <Route path="/money/tx/:id/edit" element={<TxForm />} />
      <Route path="/money/month" element={<MonthPage />} />
      <Route path="/money/budgets" element={<BudgetsPage />} />
      <Route path="/money/scan" element={<ScanReceipt />} />
      <Route path="/money/splits" element={<Navigate to="/money?seg=split" replace />} />
      <Route path="/money/splits/new" element={<SplitEditor />} />
      <Route path="/money/splits/:id" element={<SplitDetail />} />
      <Route path="/money/splits/:id/assign" element={<AssignRedirect />} />
      <Route path="/money/splits/:id/shop/:shopId" element={<SplitEditor />} />
      <Route path="/money/subs/new" element={<SubForm />} />
      <Route path="/money/subs/:id" element={<SubDetail />} />
      <Route path="/money/subs/:id/edit" element={<SubForm />} />
      <Route path="/money/transactions" element={<WideOnly wide={<TransactionsTable />} phone="/money/month" />} />
      <Route path="/home" element={<HomeScreen />} />
      <Route path="/home/items" element={<InventoryList />} />
      <Route path="/home/items/new" element={<ItemForm />} />
      <Route path="/home/items/:id" element={<ItemDetail />} />
      <Route path="/home/items/:id/edit" element={<ItemForm />} />
      <Route path="/home/places" element={<PlacesPage />} />
      <Route path="/home/places/:id" element={<PlacePage />} />
      <Route path="/home/attention" element={<AttentionPage />} />
      <Route path="/home/shopping" element={<ShoppingPage />} />
      <Route path="/home/scan" element={<ScanItem />} />
      <Route path="/q/:id" element={<LabelRedirect />} />
      <Route path="/tools" element={<ToolsScreen />} />
      <Route path="/tools/t/:tool" element={<Suspense fallback={null}><ToolRoute /></Suspense>} />
      <Route path="/tools/result" element={<Suspense fallback={null}><ToolResult /></Suspense>} />
      <Route path="/tools/vault" element={lazyEl(VaultList)} />
      <Route path="/tools/vault/new" element={lazyEl(VaultForm)} />
      <Route path="/tools/vault/quick" element={lazyEl(VaultQuickView)} />
      <Route path="/tools/vault/:id" element={lazyEl(VaultDocPage)} />
      <Route path="/tools/vault/:id/edit" element={lazyEl(VaultForm)} />
      <Route path="/tools/vault/:id/file/:fid" element={lazyEl(VaultFilePage)} />
      <Route path="/tools/export" element={lazyEl(ExportPage)} />
      <Route path="/tools/notes" element={lazyEl(NotesList)} />
      <Route path="/tools/notes/new" element={lazyEl(NoteEditor)} />
      <Route path="/tools/notes/:id" element={<Suspense fallback={null}><NoteEditorKeyed /></Suspense>} />
      <Route path="/tools/bench/new" element={<NewRecipe />} />
      <Route path="/tools/bench/new/convert" element={<NewConvertRoute />} />
      <Route path="/tools/bench/new/template" element={<NewTemplateRoute />} />
      <Route path="/tools/bench/result" element={<BenchResult />} />
      <Route path="/tools/bench/:id" element={<BenchRunRoute />} />
      <Route path="/tools/bench/:id/edit" element={<BenchEditRoute />} />
      <Route path="/tools/bench/:id/history" element={<BenchHistoryRoute />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/tags" element={<TagsScreen />} />
      <Route path="/tags/:tag" element={<TagDetail />} />
      <Route path="/settings" element={<SettingsScreen />} />
      <Route path="/settings/general" element={<GeneralPage />} />
      <Route path="/settings/today" element={<TodayCardsPage />} />
      <Route path="/settings/modules" element={<ModulesPage />} />
      <Route path="/settings/notifications" element={<NotificationsPage />} />
      <Route path="/settings/google-calendar" element={<GcalPage />} />
      <Route path="/settings/security" element={<SecurityPage />} />
      <Route path="/settings/security/passphrase" element={<PassphrasePage />} />
      <Route path="/settings/security/recovery" element={<RecoveryPage />} />
      <Route path="/settings/sync" element={<SyncPage />} />
      <Route path="/settings/backup" element={lazyEl(BackupPage)} />
      <Route path="/settings/backup/restore" element={lazyEl(RestorePage)} />
      <Route path="*" element={<Today />} />
    </Routes>
  );
}

function UnlockedApp() {
  const { repo } = useReady();
  return (
    <SettingsProvider repo={repo}>
      <ToastProvider>
      <LockGate>
      <FilesProvider>
      <CaptureProvider>
      <ReminderSync />
      <BackupScheduler />
      <Shell>
        <AppRoutes />
      </Shell>
      </CaptureProvider>
      </FilesProvider>
      </LockGate>
      </ToastProvider>
    </SettingsProvider>
  );
}

function VaultGate() {
  const { t } = useTranslation();
  const vault = useVault();
  const s = vault.state;
  switch (s.kind) {
    case 'loading':
      return null;
    case 'needsNetwork':
      return <Message text={t('unlock.needsNetwork')} retry={vault.retry} />;
    case 'error':
      return <Message text={t('unlock.failed', { msg: s.message })} retry={vault.retry} />;
    case 'needsSetup':
      return <Setup />;
    case 'needsUnlock':
      return <Unlock keyring={s.keyring} />;
    case 'ready':
      return <UnlockedApp />;
  }
}

function Gate() {
  const user = useUser();
  return (
    <PreUnlockAppearance>
      {() =>
        user === undefined ? null : !user ? (
          <SignIn />
        ) : (
          <VaultProvider key={user.uid} uid={user.uid}>
            <VaultGate />
          </VaultProvider>
        )
      }
    </PreUnlockAppearance>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  );
}
