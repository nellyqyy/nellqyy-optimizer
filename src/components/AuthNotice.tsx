import { useEffect, useState } from "react";
import { desktop, subscribe } from "../lib/desktop";
export function AuthNotice() {
  const [status, setStatus] = useState<any>(null),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const off = subscribe("discord-auth-status", setStatus);
    desktop("auth-status")
      .then(setStatus)
      .catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      off();
      clearInterval(timer);
    };
  }, []);
  if (status?.state !== "retrying") return null;
  const seconds = Math.max(0, Math.ceil((status.retryAt - now) / 1000));
  return (
    <aside
      role="status"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-amber-400/30 bg-[#201b11] shadow-2xl p-4 flex gap-4 items-center text-xs"
    >
      <div className="flex-1">
        <strong className="text-amber-200">
          Discord verification temporarily paused
        </strong>
        <p className="mt-1 text-amber-100/70">
          Your login is kept. Changes are paused until access can be verified.{" "}
          {seconds ? `Retrying in ${seconds}s.` : "Checking again shortly."}
        </p>
      </div>
      <button
        disabled={seconds > 0}
        onClick={() => desktop("auth-check").catch(() => {})}
        className="px-3 py-2 bg-white/10 rounded-xl text-amber-100 disabled:opacity-40"
      >
        Retry now
      </button>
    </aside>
  );
}
