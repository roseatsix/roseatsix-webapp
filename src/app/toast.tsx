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
          className="anim-rise fixed inset-x-4 bottom-[calc(112px+env(safe-area-inset-bottom)*0.5)] z-40 mx-auto flex h-[60px] max-w-[440px] items-center rounded-[20px] bg-ink pr-2 pl-5 text-[16px] font-bold text-bg shadow-[0_14px_30px_-10px_rgba(0,0,0,.45)] lg:bottom-6 lg:left-[272px]">
          <span className="flex-1 truncate">{toast.text}</span>
          {toast.action && (
            <button onClick={() => { toast.action!.run(); setToast(null); }} className="h-11 shrink-0 rounded-[14px] border-0 bg-transparent px-4 text-[16px] font-extrabold text-bg underline">
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
