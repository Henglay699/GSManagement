import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  message: string;
  duration: number;
}

interface ToastApi {
  show: (tone: ToastTone, message: string, opts?: { title?: string; duration?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const DEFAULT_MS = 4000;
const MAX_TOASTS = 4;

const TONES: Record<ToastTone, { title: string; box: string; bar: string; icon: React.ReactNode }> = {
  success: {
    title: "Success",
    box: "from-emerald-500 to-emerald-600",
    bar: "bg-emerald-200/70",
    icon: <CheckCircle2 size={18} />,
  },
  error: {
    title: "Error",
    box: "from-rose-500 to-rose-600",
    bar: "bg-rose-200/70",
    icon: <XCircle size={18} />,
  },
  warning: {
    title: "Warning",
    box: "from-amber-500 to-amber-600",
    bar: "bg-amber-100/70",
    icon: <AlertTriangle size={18} />,
  },
  info: {
    title: "Info",
    box: "from-indigo-500 to-indigo-600",
    bar: "bg-indigo-200/70",
    icon: <Info size={18} />,
  },
};

const noop = () => {};
const ToastContext = createContext<ToastApi>({
  show: noop,
  success: noop,
  error: noop,
  warning: noop,
  info: noop,
});

function Toast({ t, onClose }: { t: ToastItem; onClose: (id: number) => void }) {
  const s = TONES[t.tone];
  const [paused, setPaused] = useState(false);
  return (
    <div
      role={t.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`toast-in relative overflow-hidden rounded-2xl bg-gradient-to-br ${s.box} text-white shadow-xl shadow-slate-900/15`}
    >
      <div className="flex items-start gap-3 p-4 pr-3">
        <span className="grid place-items-center size-8 shrink-0 rounded-full bg-white/20">{s.icon}</span>
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="text-sm font-bold leading-5">{t.title}</div>
          <div className="text-[13px] leading-5 text-white/90 break-words">{t.message}</div>
        </div>
        <button
          type="button"
          onClick={() => onClose(t.id)}
          aria-label="Dismiss"
          className="grid place-items-center size-7 shrink-0 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
        >
          <X size={14} />
        </button>
      </div>
      <div
        className={`toast-bar absolute bottom-0 left-0 h-1 w-full ${s.bar}`}
        style={{ animationDuration: `${t.duration}ms`, animationPlayState: paused ? "paused" : "running" }}
        onAnimationEnd={() => onClose(t.id)}
      />
    </div>
  );
}

// App-wide popup notifications. They close by themselves when the bar at the
// bottom runs out (hover to pause), or with the × button.
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback<ToastApi["show"]>((tone, message, opts) => {
    const item: ToastItem = {
      id: nextId.current++,
      tone,
      message,
      title: opts?.title ?? TONES[tone].title,
      duration: opts?.duration ?? DEFAULT_MS,
    };
    setToasts((prev) => [...prev, item].slice(-MAX_TOASTS));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (m, title) => show("success", m, { title }),
      error: (m, title) => show("error", m, { title, duration: 6000 }),
      warning: (m, title) => show("warning", m, { title }),
      info: (m, title) => show("info", m, { title }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[100] flex flex-col gap-3 w-[22rem] max-w-[calc(100vw-2rem)] pointer-events-none [&>*]:pointer-events-auto"
      >
        {toasts.map((t) => (
          <Toast key={t.id} t={t} onClose={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
