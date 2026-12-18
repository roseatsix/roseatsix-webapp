import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import i18n from '../i18n';
import { freshReload } from './recover';

/** If the app throws while rendering: a Reload button instead of a blank page. */
export class CrashBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <button type="button" onClick={() => void freshReload()}
          className="flex h-14 items-center gap-2.5 rounded-full border-0 bg-acc px-7 text-[17px] font-bold text-onacc">
          <RefreshCw size={22} />
          {i18n.t('update.reload')}
        </button>
      </div>
    );
  }
}
