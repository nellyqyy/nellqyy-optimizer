import { useState } from "react";
import { desktop } from "../../../../lib/desktop";
export const SystemRestoreTab = () => {
  const [error, setError] = useState("");
  return (
    <div className="p-6 rounded-xl border border-white/10 bg-[#10141e] text-slate-300">
      <h2 className="text-lg font-bold text-white">Optimization backups</h2>
      <p className="text-sm mt-3">
        Each reversible tweak saves the original values before applying. Switch
        it off in its page to restore those values.
      </p>
      <p className="text-sm mt-3">
        INI edits keep an original file backup. Archived logs can be moved back
        from their archive folder. These backups are separate from Windows
        System Restore.
      </p>
      <button
        className="mt-5 px-4 py-2 rounded-lg bg-white/10 text-sm"
        onClick={() =>
          desktop("open-backups").catch((e) => setError(String(e)))
        }
      >
        Open backups
      </button>
      {error && <p className="text-red-300 text-xs mt-3">{error}</p>}
    </div>
  );
};
