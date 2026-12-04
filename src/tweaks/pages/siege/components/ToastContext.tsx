import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
} from "react";
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
} from "lucide-react";

export type ToastType = "success" | "info" | "warning" | "danger";

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextType {
  showToast: (toast: {
    type: ToastType;
    title: string;
    message?: string;
    duration?: number;
  }) => void;
  removeToast: (id?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [currentToast, setCurrentToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const removeToast = useCallback((id?: string) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCurrentToast((prev) => {
      if (!prev) return null;
      if (id && prev.id !== id) return prev;
      return null;
    });
  }, []);

  const showToast = useCallback(
    ({
      type,
      title,
      message,
      duration = 3500,
    }: {
      type: ToastType;
      title: string;
      message?: string;
      duration?: number;
    }) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const item: ToastItem = { id, type, title, message };
      setCurrentToast(item);

      if (duration > 0) {
        timerRef.current = setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}

      {currentToast && (
        <aside
          id="toast-container"
          aria-label="Notifications"
          className="fixed bottom-5 right-5 z-50 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        >
          <div
            key={currentToast.id}
            role="alert"
            className={`pointer-events-auto p-3.5 rounded-xl border backdrop-blur-md shadow-2xl flex items-start gap-3 transition-all duration-200 animate-in fade-in slide-in-from-bottom-3 ${
              currentToast.type === "danger"
                ? "bg-[#18080a] border-red-500/40 text-red-200 shadow-red-950/40"
                : currentToast.type === "warning"
                  ? "bg-[#181206] border-amber-500/40 text-amber-200 shadow-amber-950/40"
                  : currentToast.type === "success"
                    ? "bg-[#06150e] border-emerald-500/40 text-emerald-200 shadow-emerald-950/40"
                    : "bg-[#0c101b] border-white/10 text-slate-200 shadow-black/60"
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {currentToast.type === "danger" && (
                <AlertCircle className="w-4 h-4 text-red-400" />
              )}
              {currentToast.type === "warning" && (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              {currentToast.type === "success" && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
              {currentToast.type === "info" && (
                <Info className="w-4 h-4 text-blue-400" />
              )}
            </div>

            <div className="flex-1 min-w-0 pr-1">
              <div className="text-xs font-semibold leading-tight text-white">
                {currentToast.title}
              </div>
              {currentToast.message && (
                <div className="text-[11px] text-slate-300 mt-1 leading-normal">
                  {currentToast.message}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => removeToast(currentToast.id)}
              className="shrink-0 text-slate-400 hover:text-white p-0.5 rounded transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};
