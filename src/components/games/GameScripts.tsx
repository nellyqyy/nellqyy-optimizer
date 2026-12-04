import { useEffect, useState } from "react";
import { Terminal, FolderOpen, RotateCcw } from "lucide-react";
import { desktop, runOperation } from "../../lib/desktop";
import fields from "../../../shared/game-tweaks.json";
export function GameScripts({ game }: { game: string }) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function reload() {
    try {
      setData(await desktop("game-scripts-read", { game }));
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    void reload();
    const refresh = () => void reload();
    window.addEventListener("nellqyy-state-changed", refresh);
    return () => window.removeEventListener("nellqyy-state-changed", refresh);
  }, [game]);
  return (
    <section className="game-scripts">
      <div className="windows-tools-heading">
        <div>
          <Terminal size={20} />
          <h3>Game-specific PowerShell profiles</h3>
        </div>
        <button disabled={busy} className="windows-refresh" onClick={reload}>
          <RotateCcw size={13} />
          Reload scripts
        </button>
      </div>
      <p className="windows-tools-intro">
        Two profiles built around this game’s rendering workload. They group
        existing game settings and run a verified Windows file-write script,
        with backup and restore. Close the game first. FPS gains depend on your
        starting settings and hardware.
      </p>
      <div className="native-profile">
        <FolderOpen size={18} />
        <div>
          <strong>Target game configuration</strong>
          <p>
            {data?.file ||
              "Choose the settings file for the installation you play."}
          </p>
        </div>
        <button
          disabled={busy}
          onClick={async () => {
            try {
              await desktop("game-config-select", { game });
              await reload();
              window.dispatchEvent(new Event("nellqyy-state-changed"));
            } catch (e) {
              setError(String(e));
            }
          }}
        >
          Choose file
        </button>
      </div>
      {(error || data?.error) && (
        <p className="native-notice" role="alert">
          {error || data.error}
        </p>
      )}
      <div className="windows-feature-grid">
        {data?.items?.map((p: any) => (
          <article className="windows-feature" key={p.id}>
            <Terminal size={20} />
            <div>
              <small>
                WINDOWS SCRIPT · {Object.keys(p.changes).length} SETTINGS
              </small>
              <h3>{p.title}</h3>
              <p>{p.description}</p>
              <details>
                <summary>Exact changes & tradeoffs</summary>
                <p>{p.tradeoff}</p>
                {Object.entries(p.changes).map(([id, value]) => (
                  <p key={id}>
                    <code>
                      {fields.find((f) => f.game === game && f.id === id)?.key}{" "}
                      {p.caps?.includes(id) ? "≤" : "="} {String(value)}
                    </code>
                  </p>
                ))}
              </details>
              {p.reason && <p role="alert">{p.reason}</p>}
            </div>
            <div className="windows-feature-actions">
              <button
                role="switch"
                aria-label={p.title}
                aria-checked={!!p.enabled}
                className="native-toggle"
                disabled={
                  busy || (!p.available && !p.enabled && !p.recoverable)
                }
                onClick={async () => {
                  setBusy(true);
                  try {
                    await runOperation(
                      (p.enabled || p.recoverable ? "Restore " : "Apply ") +
                        p.title,
                      "game-script-toggle",
                      {
                        game,
                        id: p.id,
                        file: data.file,
                        expectedHash: data.hash,
                        enabled: !(p.enabled || p.recoverable),
                      },
                    );
                    await reload();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {p.recoverable ? "Recover" : p.enabled ? "Restore" : "Enable"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
