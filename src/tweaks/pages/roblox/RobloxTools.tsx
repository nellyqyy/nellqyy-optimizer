import { useEffect, useState } from "react";
import { RefreshCw, SlidersHorizontal, FolderOpen, Undo2 } from "lucide-react";
import { desktop, runOperation } from "../../../lib/desktop";
interface Settings {
  quality: number;
  hash: string;
  file: string;
  canRestore: boolean;
}
export function RobloxTools() {
  const [loaded, setLoaded] = useState<Settings | null>(null),
    [quality, setQuality] = useState(5),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const s = await desktop<Settings>("roblox-settings-read");
      setLoaded(s);
      setQuality(Math.max(1, Math.min(10, s.quality)));
    } catch (e) {
      setLoaded(null);
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function change(restore = false) {
    if (!loaded) return;
    setBusy(true);
    setError("");
    try {
      const result = await runOperation(
        restore ? "Restore Roblox graphics" : "Save Roblox graphics",
        restore ? "roblox-settings-restore" : "roblox-settings-save",
        restore ? {} : { quality, expectedHash: loaded.hash },
      );
      if (result.success) await refresh();
    } finally {
      setBusy(false);
    }
  }
  async function open(channel: string, id: string) {
    setError("");
    try {
      await desktop(channel, { id });
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <section className="mt-7 space-y-5">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <SlidersHorizontal className="text-red-400" size={20} />
          Roblox settings & tools
        </h2>
        <button
          disabled={busy}
          onClick={refresh}
          className="flex gap-2 items-center text-xs text-slate-400 hover:text-white disabled:opacity-50"
        >
          <RefreshCw size={14} />
          Refresh settings
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200"
        >
          {error}
        </p>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="p-5 bg-[#10141e] border border-white/10 rounded-2xl">
          <h3 className="font-semibold">Graphics quality</h3>
          <p className="text-xs text-slate-400 leading-relaxed mt-2">
            Choose a saved quality level from 1 to 10. Close Roblox before
            saving. The original settings are backed up, and nothing changes
            until you click Save.
          </p>
          <p className="text-xs text-slate-500 mt-3">
            Current saved value:{" "}
            {loaded
              ? loaded.quality === 0
                ? "Automatic"
                : loaded.quality
              : "Unavailable"}
          </p>
          <label
            className="flex items-center justify-between mt-5 text-sm"
            htmlFor="roblox-quality-level"
          >
            New quality{" "}
            <span className="text-cyan-300 font-mono">{quality} / 10</span>
          </label>
          <input
            id="roblox-quality-level"
            type="range"
            min="1"
            max="10"
            step="1"
            value={quality}
            disabled={!loaded || busy}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-cyan-400 my-3 disabled:opacity-40"
          />
          <div className="flex gap-3 flex-wrap">
            <button
              disabled={!loaded || busy}
              onClick={() => change()}
              className="rounded-xl px-4 py-2 bg-[#ff4655] text-white text-xs font-semibold disabled:opacity-40"
            >
              Save graphics quality
            </button>
            <button
              disabled={!loaded?.canRestore || busy}
              onClick={() => change(true)}
              className="rounded-xl px-3 py-2 border border-white/10 text-xs flex items-center gap-2 disabled:opacity-40"
            >
              <Undo2 size={14} />
              Undo editor changes
            </button>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            Switch off the low-quality tweak before using this editor. If Roblox
            changes the file later, restore manually from backups.
          </p>
        </div>
        <div className="p-5 bg-[#10141e] border border-white/10 rounded-2xl">
          <h3 className="font-semibold">Quick access</h3>
          <p className="text-xs text-slate-400 mt-2 mb-4">
            Open your real game folders or Windows settings.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["Settings folder", "open-game-folder", "roblox-settings"],
              ["Log folder", "open-game-folder", "roblox-logs"],
              ["Graphics preference", "open-windows-settings", "graphics"],
              ["Display settings", "open-windows-settings", "display"],
            ].map(([label, channel, id]) => (
              <button
                key={id}
                onClick={() => open(channel, id)}
                className="rounded-xl p-3 border border-white/10 hover:bg-white/5 text-left text-xs flex gap-2 items-center"
              >
                <FolderOpen size={14} className="text-cyan-300" />
                {label}
              </button>
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-white/5">
            <h4 className="text-sm font-semibold">In-game setup</h4>
            <ul className="text-xs text-slate-400 leading-relaxed mt-2 space-y-2 list-disc pl-4">
              <li>
                Open the Roblox menu → Settings and select Manual graphics mode
                to choose your quality level.
              </li>
              <li>
                Use the in-game Maximum Frame Rate option if your client offers
                it. Choose a limit your PC can sustain.
              </li>
              <li>
                Turn on Performance Stats in Roblox to compare FPS and frame
                times before and after a change.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
