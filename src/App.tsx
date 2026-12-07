import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AuthProvider, useReady, useUser, useVault, VaultProvider } from './app/session';
import { PreUnlockAppearance, SettingsProvider } from './app/settings';
import { Shell } from './app/Shell';
import { Card, Centered, Pill } from './components/ui';
import { ToastProvider } from './app/toast';
import { CaptureProvider } from './features/capture/CaptureProvider';
import { CategoriesScreen } from './features/categories/CategoriesScreen';
import { CategoryEditor } from './features/categories/CategoryEditor';
import { ReminderSync } from './features/reminders/ReminderSync';
import { MonthView } from './features/journal/MonthView';
import { HabitsScreen } from './features/habits/HabitsScreen';
import { JournalScreen } from './features/journal/JournalScreen';
import { YearScreen } from './features/journal/YearScreen';
import { SearchProvider } from './features/search/SearchProvider';
import { TaskDetail } from './features/tasks/TaskDetail';
import { TasksScreen } from './features/tasks/TasksScreen';
import { Placeholder } from './screens/Placeholder';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';
import { SignIn } from './screens/SignIn';
import { SyncTest } from './screens/SyncTest';
import { Today } from './screens/Today';
import { Unlock } from './screens/Unlock';

function Message({ text, retry }: { text: string; retry?: () => void }) {
  const { t } = useTranslation();
  return (
    <Centered>
      <div className="flex flex-1 items-center">
        <Card large className="flex w-full flex-col gap-3 p-5">
          <p className="m-0 text-[16px] font-bold">{text}</p>
          {retry && <Pill variant="soft" onClick={retry}>{t('settings.syncNow')}</Pill>}
        </Card>
      </div>
    </Centered>
  );
}

function UnlockedApp() {
  const { repo } = useReady();
  return (
    <SettingsProvider repo={repo}>
      <ToastProvider>
      <CaptureProvider>
      <SearchProvider>
      <ReminderSync />
      <Shell>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/journal" element={<JournalScreen />} />
          <Route path="/journal/year" element={<YearScreen />} />
          <Route path="/journal/month" element={<MonthView />} />
          <Route path="/journal/categories" element={<CategoriesScreen />} />
          <Route path="/journal/categories/:id" element={<CategoryEditor />} />
          <Route path="/tasks" element={<TasksScreen />} />
          <Route path="/habits" element={<HabitsScreen />} />
          <Route path="/tasks/:id" element={<TaskDetail />} />
          <Route path="/money" element={<Placeholder titleKey="nav.money" phase={4} />} />
          <Route path="/home" element={<Placeholder titleKey="nav.home" phase={5} />} />
          <Route path="/tools" element={<Placeholder titleKey="nav.tools" phase={6} />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/sync-test" element={<SyncTest />} />
          <Route path="*" element={<Today />} />
        </Routes>
      </Shell>
      </SearchProvider>
      </CaptureProvider>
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
      return <Message text={t('auth.loading')} />;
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
      {(theme) =>
        user === undefined ? null : !user ? (
          <SignIn theme={theme} />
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
