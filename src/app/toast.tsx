import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}
const Ctx = createContext<(t: Omit<Toast, 'id'>, ms?: number) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const seq = useRef(0);
  const show = useCallback((t: Omit<Toast, 'id'>, ms = 5000) => {
    const id = ++seq.current;
    setToast({ ...t, id });
    setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), ms);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {toast && (
        <div role="status" key={toast.id}
          className="rise fixed inset-x-3 bottom-[calc(max(26px,env(safe-area-inset-bottom))+80px)] z-40 mx-auto flex max-w-[440px] items-center justify-between gap-3 rounded-full border border-border bg-card py-1.5 pr-1.5 pl-5 shadow-float lg:bottom-6">
          <span className="truncate text-[15px] font-bold">{toast.text}</span>
          {toast.action && (
            <button onClick={() => { toast.action!.run(); setToast(null); }} className="min-h-11 shrink-0 rounded-full bg-accent px-4 text-[15px] font-bold text-on">
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
