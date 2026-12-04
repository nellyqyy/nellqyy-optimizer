import { useSiegeConfig } from "./SiegeConfigContext";
import { useSiegeProfile } from "./SiegeProfileContext";
export function SiegeSaveBar() {
  const config = useSiegeConfig(),
    selection = useSiegeProfile();
  return (
    <section className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-4 space-y-3">
      <div className="flex gap-4 items-center flex-wrap">
        <div className="flex-1">
          <h2 className="font-semibold text-sm">
            {config.edits.length
              ? `${config.edits.length} unsaved setting${config.edits.length === 1 ? "" : "s"}`
              : "Saved profile settings"}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Changes preview immediately. Click Save changes to write and verify
            your actual file. Close Siege first.
          </p>
        </div>
        <button
          onClick={config.save}
          disabled={config.busy || !config.edits.length || !!config.error}
          className="rounded-lg bg-amber-400 text-black px-4 py-2 text-xs font-bold disabled:opacity-40"
        >
          {config.busy ? "Reading / saving…" : "Save changes"}
        </button>
        <button
          onClick={config.reload}
          disabled={config.busy}
          className="text-xs text-slate-300"
        >
          Discard & reload
        </button>
      </div>
      <select
        aria-label="Active Siege profile"
        disabled={config.busy || selection.loading}
        value={selection.profile}
        onChange={(e) => selection.select(e.target.value)}
        className="w-full rounded-lg p-2 bg-[#111927] text-xs"
      >
        <option value="">Select your Siege profile</option>
        {selection.profiles.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      {(config.error || selection.error) && (
        <p role="alert" className="text-xs text-red-300">
          {config.error || selection.error}
        </p>
      )}
      {config.edits.length > 0 && (
        <details>
          <summary className="text-xs cursor-pointer text-amber-200">
            Review pending changes
          </summary>
          <ul className="text-xs font-mono mt-2 space-y-1">
            {config.edits.map((e: any) => (
              <li key={e.section + e.key}>
                {e.key}: {e.before} → {e.value}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
