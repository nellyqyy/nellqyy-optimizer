import { useEffect, useState } from "react";
import { desktop } from "../lib/desktop";
export function GameProcessStatus({ game }: { game: string }) {
  const [status, setStatus] = useState<
    "checking" | "running" | "offline" | "unknown"
  >("checking");
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const r = await desktop("process-status");
        if (!stopped)
          setStatus(
            r.success && r[game] && !r[game].unknown
              ? r[game].running
                ? "running"
                : "offline"
              : "unknown",
          );
      } catch {
        if (!stopped) setStatus("unknown");
      }
      if (!stopped) timer = setTimeout(poll, 3000);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [game]);
  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1.5 border rounded-full text-[11px] font-mono ${status === "running" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-white/10 text-slate-400"}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${status === "running" ? "bg-emerald-400" : "bg-slate-500"}`}
      />
      {status === "checking"
        ? "Checking game…"
        : status === "running"
          ? "Game running"
          : status === "offline"
            ? "Game not running"
            : "Game status unavailable"}
    </span>
  );
}
