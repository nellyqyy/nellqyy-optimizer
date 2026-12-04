import { useEffect, useState, useRef } from "react";
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Terminal,
} from "lucide-react";
import { subscribe } from "../lib/desktop";
const appendLogs = (before: string[], after: string[]) =>
  after
    .reduce((all, line) => (all.at(-1) === line ? all : [...all, line]), before)
    .slice(-200);
export function OperationPopup() {
  const [op, setOp] = useState<any>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (op && !ref.current?.open) ref.current?.showModal();
    else if (!op) ref.current?.close();
  }, [op]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setOp((p: any) => ({
        ...d,
        logs: d.running ? d.logs : appendLogs(p?.logs || [], d.logs),
      }));
    };
    window.addEventListener("nellqyy-operation", on);
    const off = subscribe("operation-progress", (d) =>
      setOp((p: any) => (p ? { ...p, logs: appendLogs(p.logs, [d.line]) } : p)),
    );
    return () => {
      window.removeEventListener("nellqyy-operation", on);
      off();
    };
  }, []);
  if (!op) return null;
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        if (op.running) e.preventDefault();
        else setOp(null);
      }}
      onClose={() => {
        if (!op.running) setOp(null);
      }}
      className="operation-dialog m-auto w-full max-w-2xl border-0 bg-transparent p-6"
      aria-label="Optimization progress"
    >
      <section className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0c101b] text-slate-200 shadow-2xl p-6">
        <div className="flex gap-3 items-center">
          {op.running ? (
            <Loader2 className="animate-spin text-amber-400" />
          ) : op.status === "unchanged" ? (
            <Info className="text-sky-300" />
          ) : op.success ? (
            <CheckCircle2 className="text-emerald-400" />
          ) : (
            <AlertCircle className="text-red-400" />
          )}
          <h2 className="font-bold text-lg flex-1">
            {op.running
              ? "Running script…"
              : op.status === "unchanged"
                ? "No change needed"
                : op.success
                  ? "Script ran successfully"
                  : "Could not apply the change"}
          </h2>
          {!op.running && (
            <button aria-label="Close result" onClick={() => setOp(null)}>
              <X />
            </button>
          )}
        </div>
        <p className="text-sm mt-3 text-slate-400">{op.title}</p>
        <div
          role="log"
          aria-live="polite"
          className="mt-4 rounded-xl bg-black/50 p-4 max-h-72 overflow-auto text-xs font-mono whitespace-pre-wrap wrap-break-word"
        >
          {op.logs.map((l: string, i: number) => (
            <div key={i} className="mb-1">
              {l}
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <Terminal size={14} />
          {op.running
            ? "Waiting for the actual result…"
            : op.success
              ? "Operation completed."
              : "The operation failed. Review the log before retrying."}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <Terminal size={14} />
          {op.running
            ? "Waiting for the actual result…"
            : op.status === "unchanged"
              ? "No settings were changed."
              : op.success
                ? "Operation completed."
                : "The operation failed. Review the log before retrying."}
        </div>
        {!op.running && (
          <button
            onClick={() => setOp(null)}
            className="mt-5 w-full bg-white/10 hover:bg-white/15 rounded-lg py-2 text-sm"
          >
            Done
          </button>
        )}
      </section>
    </dialog>
  );
}
