import { useEffect, useState } from "react";
import { useSiegeProfile } from "./SiegeProfileContext";
import { desktop, runOperation } from "../../../../lib/desktop";
export function SiegeVulkanBeta() {
  const { profile, loading } = useSiegeProfile(),
    [mode, setMode] = useState("balanced"),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false);
  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    if (!profile) return;
    const refresh = async () => {
      setReading(true);
      try {
        const result = await desktop("siege-beta-read", {
          file: profile,
          mode,
        });
        if (live) {
          setData(result);
          setError("");
        }
      } catch (e) {
        if (live) {
          setData(null);
          setError(String(e));
        }
      } finally {
        if (live) setReading(false);
      }
    };
    void refresh();
    window.addEventListener("nellqyy-state-changed", refresh);
    return () => {
      live = false;
      window.removeEventListener("nellqyy-state-changed", refresh);
    };
  }, [profile, mode]);
  const owned = data?.owned,
    on = data?.enabled,
    recover = data?.recoverable;
  return (
    <article
      className="mt-6 rounded-xl border border-amber-400/20 bg-[#10141e] p-5"
      data-testid="siege-vulkan-beta"
    >
      <div className="flex items-center gap-3">
        <h3 className="text-sm font-semibold text-white">
          Vulkan-inspired performance preset
        </h3>
        <span className="rounded border border-amber-400/30 px-2 py-0.5 text-[10px] font-bold text-amber-300">
          EXPERIMENTAL
        </span>
        <span className="ml-auto text-xs text-slate-400">
          {recover ? "Needs recovery" : on ? "Applied" : "Off"}
        </span>
      </div>
      <div className="siege-experiment-controls">
        <label>
          Experiment
          <select
            aria-label="Siege experiment"
            disabled={busy || owned}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="balanced">Rendering workload</option>
            <option value="memory">Texture memory & sampling</option>
            <option value="gpu">T-AA + 85% render ceiling</option>
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        Reduce geometry, shading, reflection and effects workload, with
        texture/shadow quality capped at Medium. Lower existing settings stay
        lower. This changes game settings; it does not enable the Vulkan API or
        reproduce its engine features.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        Simpler visuals and reduced distant detail. Display resolution, refresh
        rate, frame cap, FOV and input remain unchanged. Scaling experiments
        change internal resolution and T-AA; the fixed-scale comparison disables
        the adaptive target. Close Siege first; compare the same benchmark after
        applying.
      </p>
      {!profile && (
        <p className="mt-3 text-xs text-amber-200">
          Choose your Siege profile above first.
        </p>
      )}
      {(error || data?.error) && (
        <p role="alert" className="mt-3 text-xs text-amber-200">
          {error || data.error}
        </p>
      )}
      {data && (
        <details className="mt-4 text-xs text-slate-400" open>
          <summary className="cursor-pointer text-amber-200">
            Exact changes · {data.changes?.length || 0} currently differ
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="py-2">Setting</th>
                  <th>Current INI</th>
                  <th>Experiment target</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((i: any) => (
                  <tr key={i.key} className="border-b border-white/5">
                    <td className="py-2 pr-3">
                      {i.title}
                      <span className="block text-[10px] text-slate-500">
                        {i.note}
                      </span>
                    </td>
                    <td>{i.current}</td>
                    <td>
                      {i.value} {i.changed ? "· changes" : "· retained"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.changes?.some(
            (e: any) => e.key === "OverallQualityLevelName",
          ) && (
            <p className="mt-3">
              Quality mode will become Custom so the game uses these values; the
              original mode is backed up.
            </p>
          )}
          <p className="mt-3 break-all text-[10px]">{data.file}</p>
        </details>
      )}
      {data?.available && !owned && !data.changes.length && (
        <p className="mt-3 text-xs text-emerald-300">
          Already at or below the preset. Nothing needs changing.
        </p>
      )}
      <details className="siege-experiment-notes">
        <summary>What this can and cannot reproduce</summary>
        <p>
          Ubisoft’s Vulkan renderer used dynamic texture indexing, render-target
          aliasing and asynchronous GPU compute. These require engine
          integration. This tool changes supported configuration fields to
          reduce rendering work; it cannot add Vulkan or those engine features.
        </p>
        <p>
          Driver wrappers, injected DLLs and third-party “Vulkan patches” are
          not required for these changes. Apply one experiment and compare
          Siege’s benchmark before keeping it.
        </p>
        <button
          onClick={() =>
            desktop("open-resource", { id: "siege-vulkan-research" }).catch(
              (e) => setError(String(e)),
            )
          }
        >
          Read Ubisoft’s explanation ↗
        </button>
      </details>
      <div className="mt-4 flex gap-3 items-center">
        <button
          role="switch"
          aria-label="Vulkan-inspired EXPERIMENTAL preset"
          aria-checked={!!on}
          disabled={
            busy ||
            reading ||
            loading ||
            !profile ||
            !data ||
            (!owned && (!data.available || !data.changes.length))
          }
          onClick={async () => {
            setBusy(true);
            try {
              await runOperation(
                owned
                  ? "Restore Vulkan-inspired EXPERIMENTAL"
                  : "Apply Vulkan-inspired EXPERIMENTAL",
                "siege-beta-toggle",
                {
                  file: profile,
                  expectedHash: data.hash,
                  enabled: !owned,
                  mode,
                },
              );
            } finally {
              setBusy(false);
            }
          }}
          className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-xs text-amber-200 disabled:opacity-40"
        >
          {busy
            ? "Working…"
            : recover
              ? "Recover originals"
              : on
                ? "Restore originals"
                : "Enable preset"}
        </button>
        <button
          disabled={busy || reading || !profile}
          onClick={() => window.dispatchEvent(new Event("nellqyy-state-changed"))}
          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
        >
          Reload preset
        </button>
      </div>
    </article>
  );
}
