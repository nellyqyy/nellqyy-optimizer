import { useState, useEffect } from "react";
import { ShieldCheck, Terminal, RotateCcw, FolderOpen } from "lucide-react";
import catalog from "../../shared/optimizations.json";
import type { SiegeProfileSelection } from "../tweaks/pages/siege/components/SiegeProfileContext";
import { desktop, runOperation } from "../lib/desktop";
export function OptimizationPanel({
  game,
  groups,
  title = "Optimizations",
  siegeSelection,
}: {
  game: string;
  groups?: string[];
  title?: string;
  siegeSelection?: SiegeProfileSelection;
}) {
  const [state, setState] = useState<Record<string, any>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const {
    profiles = [],
    profile = "",
    loading: profileLoading = false,
    error: profileError = "",
    select: setProfile = () => {},
    refresh: refreshProfiles = async () => {},
  } = siegeSelection || {};
  const items = catalog.filter(
    (t) => t.games.includes(game) && (!groups || groups.includes(t.group)),
  );
  useEffect(() => {
    let live = true;
    const refresh = () =>
      desktop("optimization-state")
        .then((r) => {
          if (live) {
            setState(r.state);
            setError("");
          }
        })
        .catch((e) => {
          if (live) setError(String(e));
        });
    refresh();
    window.addEventListener("nellqyy-state-changed", refresh);
    const timer = setInterval(refresh, 5000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("nellqyy-state-changed", refresh);
    };
  }, [game]);
  async function toggle(id: string, enabled: boolean) {
    if (busy) return;
    setBusy(true);
    await runOperation(
      items.find((i) => i.id === id)?.title || "Optimization",
      "optimization-toggle",
      { id, enabled, profile },
    );
    setBusy(false);
  }
  async function recover(id: string) {
    if (busy) return;
    setBusy(true);
    await runOperation("Recover original settings", "optimization-recover", {
      id,
    });
    setBusy(false);
  }
  async function restore() {
    if (busy) return;
    setBusy(true);
    for (const item of items.filter((t) => state[t.id]?.enabled)) {
      const r = await runOperation(
        `Restore ${item.title}`,
        "optimization-toggle",
        { id: item.id, enabled: false, profile },
      );
      if (!r.success) break;
    }
    setBusy(false);
  }
  return (
    <div className="space-y-5">
      <div className="flex justify-between gap-4 items-start">
        <div>
          <h2 className="font-bold text-xl text-white">{title}</h2>
          <p className="mt-2 text-sm text-slate-400">
            All tweaks start off. Enabling a switch runs its action immediately;
            disabling restores your previous settings.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Previously applied choices are remembered. Nothing is automatically
            applied on launch. One-time tasks stay off.
          </p>
        </div>
        <ShieldCheck className="shrink-0 text-emerald-400" />
      </div>
      {error && (
        <p
          role="alert"
          className="text-xs text-amber-300 bg-amber-500/10 rounded-xl p-3"
        >
          {error}
        </p>
      )}
      {profileError && (
        <p role="alert" className="text-xs text-amber-300">
          {profileError}
        </p>
      )}
      {game === "siege" && (
        <p className="text-xs text-cyan-200">
          Close Siege before changing its INI settings. Priority changes require
          the game to be running.
        </p>
      )}
      {game === "siege" && (
        <div className="block text-xs text-slate-400">
          Siege profile for file tweaks
          <button
            aria-label="Refresh profiles"
            type="button"
            disabled={busy || profileLoading}
            onClick={refreshProfiles}
            className="ml-3 text-cyan-300 hover:underline"
          >
            Refresh profiles
          </button>
          <select
            aria-label="Siege tweak profile"
            value={profile}
            disabled={busy || profileLoading}
            onChange={(e) => setProfile(e.target.value)}
            className="block w-full mt-2 bg-[#101623] text-slate-200 border border-white/10 p-3 rounded-xl"
          >
            <option value="">
              {profiles.length
                ? "Choose a profile"
                : "No GameSettings.ini detected — launch Siege once"}
            </option>
            {profiles.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      )}
      {game === "siege" && !profile && (
        <p className="text-xs text-amber-200">
          {profileLoading
            ? "Loading profiles…"
            : "Choose a profile above to enable file tweaks. The same selection is used in GameSettings.ini."}
        </p>
      )}
      <div className="space-y-3">
        {items.map((item) => {
          const on = !!state[item.id]?.enabled,
            oneShot = "oneShot" in item && item.oneShot;
          return (
            <div
              key={item.id}
              className={`rounded-xl border p-5 flex items-center gap-5 ${on ? "bg-emerald-500/5 border-emerald-500/25" : "bg-[#10141e] border-white/[.07]"}`}
            >
              <div className="p-2.5 rounded-lg bg-white/5 text-slate-400">
                <Terminal size={19} />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  {item.description}
                </p>
                {["failed", "blocked", "pending"].includes(
                  state[item.id]?.status,
                ) && (
                  <div className="mt-2">
                    <p className="text-xs text-amber-300">
                      {state[item.id]?.error ||
                        "An interrupted attempt needs recovery."}
                    </p>
                    {state[item.id]?.retryAllowed ||
                    state[item.id]?.status === "blocked" ? (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Nothing was applied by this attempt. Fix the issue above
                        and retry.
                      </p>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => recover(item.id)}
                        className="mt-2 px-3 py-1.5 text-xs rounded-lg border border-amber-400/30 text-amber-200 disabled:opacity-40"
                      >
                        Restore backup
                      </button>
                    )}
                  </div>
                )}
              </div>
              {oneShot ? (
                <button
                  disabled={busy || !!error}
                  onClick={() => toggle(item.id, true)}
                  className="px-4 py-2 rounded-lg bg-white/10 text-sm text-white disabled:opacity-40"
                >
                  Run
                </button>
              ) : (
                <button
                  role="switch"
                  aria-checked={on}
                  aria-label={item.title}
                  disabled={
                    busy ||
                    !!error ||
                    (item.type === "ini" &&
                      !on &&
                      (!profile || profileLoading || !!profileError))
                  }
                  onClick={() => toggle(item.id, !on)}
                  className={`w-11 h-6 rounded-full shrink-0 transition-colors disabled:opacity-40 ${on ? "bg-emerald-500" : "bg-slate-700"}`}
                >
                  <span
                    className={`block w-4 h-4 bg-white rounded-full transition-transform ${on ? "translate-x-6" : "translate-x-1"}`}
                  />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button
          disabled={busy || !items.some((i) => state[i.id]?.enabled)}
          onClick={restore}
          className="px-4 py-2 rounded-lg bg-white/5 text-xs text-slate-300 disabled:opacity-30 flex gap-2 items-center"
        >
          <RotateCcw size={14} />
          Restore applied tweaks
        </button>
        <button
          onClick={() =>
            desktop("open-backups").catch((e) => setError(String(e)))
          }
          className="px-4 py-2 rounded-lg bg-white/5 text-xs text-slate-300 flex gap-2 items-center"
        >
          <FolderOpen size={14} />
          Open backups
        </button>
      </div>
    </div>
  );
}
