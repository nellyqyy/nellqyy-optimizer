import { useSiegeConfig } from "../components/SiegeConfigContext";
import { SiegeSaveBar } from "../components/SiegeSaveBar";
import { desktop } from "../../../../lib/desktop";
export function SiegeGameSettingsTab() {
  const { iniText, busy, error } = useSiegeConfig();
  return (
    <div className="space-y-4">
      <h2 className="font-semibold text-xl">GameSettings.ini · Live preview</h2>
      <p className="text-sm text-slate-400">
        This preview includes your unsaved graphics and display choices. Save
        changes writes them to your selected profile. Controls, audio, hardware
        information and unrelated values are preserved.
      </p>
      <SiegeSaveBar />
      <textarea
        aria-label="GameSettings.ini editor"
        value={iniText}
        readOnly
        rows={25}
        className="w-full rounded-xl bg-black/40 border border-white/10 p-4 font-mono text-xs leading-relaxed"
        placeholder={
          busy ? "Reading your profile…" : "Select your Siege profile above."
        }
      />
      <p className="text-xs text-slate-500">
        Use Display & FOV or Graphics Settings to make changes. Read-only
        preview prevents accidental edits to controls and hardware IDs.
      </p>
      <button
        onClick={() => desktop("open-backups").catch(() => {})}
        className="text-xs text-amber-200"
      >
        Open backups
      </button>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
