import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface ToastOptions {
  tone?: ToastTone;
  title?: string;
  durationMs?: number;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  title?: string;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<ToastTone, { ring: string; icon: typeof Info; iconClass: string }> = {
  success: { ring: 'ring-emerald-500/30', icon: CheckCircle2, iconClass: 'text-emerald-500' },
  error: { ring: 'ring-rose-500/30', icon: XCircle, iconClass: 'text-rose-500' },
  warning: { ring: 'ring-amber-500/30', icon: AlertTriangle, iconClass: 'text-amber-500' },
  info: { ring: 'ring-brand-500/30', icon: Info, iconClass: 'text-brand-500 dark:text-brand-400' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = ++nextId.current;
      const item: ToastItem = { id, message, tone: options.tone ?? 'info', title: options.title };
      setToasts((current) => [...current.slice(-3), item]);
      window.setTimeout(() => dismiss(id), options.durationMs ?? 4500);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 p-4 sm:items-end">
        {toasts.map((item) => {
          const styles = TONE_STYLES[item.tone];
          const Icon = styles.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-white p-3.5 shadow-lg ring-1 ${styles.ring} dark:bg-slate-900 dark:shadow-black/40`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.iconClass}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {item.title && <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>}
                <p className="text-sm break-words text-slate-600 dark:text-slate-300">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
