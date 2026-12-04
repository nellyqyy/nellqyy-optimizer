import library from "../../../shared/game-library.json";
import { useEffect, useState } from "react";
import { Monitor, FolderOpen, RefreshCw, ExternalLink } from "lucide-react";
import { desktop, runOperation } from "../../lib/desktop";
type AppRow = { pid: number; name: string; started: string; memoryMB: number };
const names: Record<string, string> = {
  ...Object.fromEntries(library.map((g) => [g.id, g.name])),
  fortnite: "Fortnite",
  cs2: "Counter-Strike 2",
  breakpoint: "Ghost Recon Breakpoint",
  dayz: "DayZ",
  wardogs: "WARDOGS",
  bodycam: "Bodycam",
  dbd: "Dead by Daylight",
  apex: "Apex Legends",
  cod: "Call of Duty",
};
export function GameWindowsTools({ game }: { game: string }) {
  const [gpu, setGpu] = useState<any>(null),
    [apps, setApps] = useState<AppRow[] | null>(null),
    [selected, setSelected] = useState<string[]>([]),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const reload = () =>
    desktop("game-windows-status", { game })
      .then(setGpu)
      .catch((e) => setError(String(e)));
  useEffect(() => {
    void reload();
    const update = () => void reload();
    window.addEventListener("nellqyy-state-changed", update);
    return () => window.removeEventListener("nellqyy-state-changed", update);
  }, [game]);
  async function scan() {
    setBusy(true);
    setError("");
    setConfirmed(false);
    setSelected([]);
    try {
      const list = await desktop("background-apps-read");
      setApps(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function choose() {
    setBusy(true);
    setError("");
    try {
      const s = await desktop("game-windows-select", { game });
      if (!s.canceled) setGpu(s);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggle() {
    setBusy(true);
    try {
      await runOperation("GPU preference — " + names[game], "game-gpu-toggle", {
        game,
        file: gpu.file,
        enabled: !(gpu.enabled || gpu.recoverable),
      });
      await reload();
    } finally {
      setBusy(false);
    }
  }
  async function closeApps() {
    setBusy(true);
    try {
      const result = await runOperation(
        "Close selected background app windows",
        "background-apps-close",
        {
          confirmed,
          items: (apps || [])
            .filter((a) => selected.includes(a.pid + ":" + a.started))
            .map(({ pid, started }) => ({ pid, started })),
        },
      );
      if (result.success) {
        setSelected([]);
        setConfirmed(false);
        setApps(await desktop("background-apps-read"));
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const owned = gpu?.enabled || gpu?.recoverable;
  return (
    <section
      className="game-windows"
      aria-label={names[game] + " Windows controls"}
    >
      <header className="game-windows-heading">
        <Monitor size={19} />
        <div>
          <h3>Before you launch {names[game]}</h3>
          <p>
            Per-game graphics preferences and a review of apps competing for
            resources.
          </p>
        </div>
      </header>
      {error && (
        <p role="alert" className="exp-error">
          {error}
        </p>
      )}
      <div className="game-windows-grid">
        <article>
          <small>PER-GAME · POWERSHELL</small>
          <h3>High-performance GPU preference</h3>
          <p>
            Ask Windows to use the high-performance GPU for this executable.
            Most useful on PCs with integrated and dedicated graphics; it does
            not overclock your GPU.
          </p>
          <div className="game-exe">
            <code>{gpu?.file || "Select the game executable to begin"}</code>
            <button disabled={busy || owned} onClick={choose}>
              <FolderOpen size={14} /> Choose .exe
            </button>
          </div>
          <p className="game-windows-note">
            Original registry value saved locally. Restore puts it back exactly;
            unrelated graphics preferences are preserved.
          </p>
          {gpu?.alreadyHigh && !owned && (
            <p>Already set in Windows. No change made by this app.</p>
          )}
          {gpu?.recoverable && (
            <p>Saved change needs recovery. Restore before applying again.</p>
          )}
          <button
            className="native-toggle"
            role="switch"
            aria-label={"High-performance GPU for " + names[game]}
            aria-checked={!!gpu?.enabled}
            disabled={busy || !gpu?.file || (!owned && gpu?.alreadyHigh)}
            onClick={toggle}
          >
            {gpu?.recoverable
              ? "Recover original"
              : gpu?.enabled
                ? "Restore original"
                : "Enable GPU preference"}
          </button>
          <button
            className="game-inline-refresh"
            aria-label="Refresh GPU preference"
            disabled={busy}
            onClick={reload}
          >
            <RefreshCw size={14} />
          </button>
        </article>
        <article>
          <small>WINDOWS 11 · GUIDED CONTROL</small>
          <h3>Optimizations for windowed games</h3>
          <p>
            Review the Windows option for a compatible DirectX 10/11 game in
            windowed or borderless mode. This is not a DirectX 12 optimization.
          </p>
          <ol>
            <li>Choose your game .exe on the left.</li>
            <li>Open Graphics settings, then select or add that executable.</li>
            <li>
              Enable the global option if needed, review the per-game override
              and restart.
            </li>
          </ol>
          {["cod", "wardogs", "bodycam"].includes(game) && (
            <p>
              This game uses DirectX 12; this DX10/11 control does not apply to
              it.
            </p>
          )}
          {game === "apex" && (
            <p>
              Use only for a compatible DX11 installation. It does not apply
              when Apex uses DX12.
            </p>
          )}
          {gpu && !gpu.windows11 && (
            <p>Requires Windows 11. This PC does not report Windows 11.</p>
          )}
          <button
            disabled={
              busy ||
              !gpu?.file ||
              !gpu.windows11 ||
              ["cod", "wardogs", "bodycam"].includes(game)
            }
            onClick={async () => {
              try {
                const r = await desktop("game-windowed-settings", {
                  game,
                  file: gpu.file,
                });
                setNotice(r.message);
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Review in Windows <ExternalLink size={13} />
          </button>
          <small className="game-windows-note">
            Opening Settings does not apply a tweak.
          </small>
        </article>
      </div>
      <article className="background-review">
        <div>
          <small>THIS SESSION · YOUR SELECTION</small>
          <h3>Background app review</h3>
          <p>
            Review browser, Discord and Spotify windows before playing. Save
            your work first. Closing Discord also ends voice chat; some apps may
            keep background processes running.
          </p>
        </div>
        <button disabled={busy} onClick={scan}>
          <RefreshCw size={14} />
          {apps ? "Refresh app list" : "Review running apps"}
        </button>
        {apps && (
          <div className="background-apps">
            {apps.length ? (
              apps.map((a) => {
                const id = a.pid + ":" + a.started;
                return (
                  <label key={id}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={selected.includes(id)}
                      onChange={(e) => {
                        setConfirmed(false);
                        setSelected((s) =>
                          e.target.checked
                            ? [...s, id]
                            : s.filter((x) => x !== id),
                        );
                      }}
                    />
                    <strong>{a.name}</strong>
                    <span>
                      PID {a.pid} · {a.memoryMB} MB for this process
                    </span>
                  </label>
                );
              })
            ) : (
              <p>No supported app windows found. No changes needed.</p>
            )}
          </div>
        )}
        {!!selected.length && (
          <div className="background-confirm">
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={busy}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I saved my work and want to request closure of these{" "}
              {selected.length} app windows.
            </label>
            <button disabled={busy || !confirmed} onClick={closeApps}>
              Close selected windows
            </button>
            <small>
              Uses a normal close request. Respond to any app prompts. Nothing
              is force-killed or automatically reopened.
            </small>
          </div>
        )}
      </article>
      <p role="status" className="windows-tool-notice">
        {notice}
      </p>
    </section>
  );
}
