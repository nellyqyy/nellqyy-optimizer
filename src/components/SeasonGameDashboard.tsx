import { useEffect, useState } from "react";
import {
  FolderOpen,
  RefreshCw,
  RotateCcw,
  ChevronRight,
  Check,
  Activity,
} from "lucide-react";
import { WorkspaceBack } from "./WorkspaceBack";
import { desktop, runOperation } from "../lib/desktop";
import { CompetitiveMode } from "./CompetitiveMode";
import { GameWindowsTools } from "./games/GameWindowsTools";
import { seasonGame } from "../../shared/season-config.js";
import type { GameItem } from "./data/games";
const labels: any = {
  eldenring: ["Equipment", "Performance", "System"],
  tsushima: ["Techniques", "Focus", "System"],
  fc27: ["Game plan", "Match session", "PC tools"],
  mw4: ["Loadout", "Deployment", "Hardware"],
  dota2: ["Video", "Match session", "System"],
  tarkov: ["Loadout", "Raid session", "Workbench"],
};
export function SeasonGameDashboard({
  game,
  onBack,
}: {
  game: GameItem;
  onBack: () => void;
}) {
  const meta = seasonGame(game.id),
    [tab, setTab] = useState(0),
    [data, setData] = useState<any>(null),
    [draft, setDraft] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [focus, setFocus] = useState(""),
    [running, setRunning] = useState(false),
    [review, setReview] = useState(false);
  async function reload() {
    try {
      setData(await desktop("season-read", { game: game.id }));
      setDraft({});
      setReview(false);
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    void reload();
    let live = true;
    const scan = () =>
      desktop("process-status")
        .then((s) => {
          if (live) setRunning(!!s[game.id]?.running);
        })
        .catch(() => {});
    void scan();
    const timer = setInterval(scan, 6000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [game.id]);
  async function choose() {
    setBusy(true);
    try {
      const r = await desktop("season-select", { game: game.id });
      if (!r.canceled) {
        setData(r);
        setDraft({});
        setReview(false);
      }
      setError("");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function apply(restore = false) {
    setBusy(true);
    try {
      const r = await runOperation(
        restore ? "Restore " + game.name : "Apply " + game.name + " settings",
        "season-apply",
        {
          game: game.id,
          file: data.file,
          expectedHash: data.hash,
          restore,
          changes: Object.entries(draft).map(([id, value]) => ({ id, value })),
        },
      );
      if (!r.success) throw Error(r.error);
      setError(r.output);
      await reload();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const items =
      data?.items ||
      meta.fields.map((f) => ({
        ...f,
        available: false,
        reason: "Checking settings…",
      })),
    selected = items.find((i) => i.id === focus) || items[0];
  function stage(next: Record<string, string>) {
    if (
      game.id === "eldenring" &&
      Object.keys(next).some((k) => k !== "QualitySetting") &&
      items.some((i) => i.id === "QualitySetting" && i.available)
    )
      next.QualitySetting = "CUSTOM";
    setDraft(next);
    setReview(false);
  }
  function row(i: any) {
    return (
      <article
        key={i.id}
        className={
          "season-setting " + (draft[i.id] !== undefined ? "staged" : "")
        }
      >
        <div>
          <small>
            {i.group} {i.enabled ? "· APPLIED" : ""}
          </small>
          <h3>{i.title}</h3>
          <p>{i.detail}</p>
          <span className="setting-current">
            Current: {i.current ?? "Unavailable"}
          </span>
          {!i.available && <p className="compatibility">{i.reason}</p>}
        </div>
        <div className="season-input">
          <select
            disabled={!i.available || busy || running}
            aria-label={i.title}
            value={draft[i.id] ?? i.current ?? i.target}
            onChange={(e) => {
              stage({ ...draft, [i.id]: e.target.value });
            }}
          >
            {!i.values.includes(i.current) && i.current !== undefined && (
              <option value={i.current}>{i.current} · detected</option>
            )}
            {i.values.map((v: string) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button
            disabled={!i.available || busy || running}
            aria-pressed={draft[i.id] !== undefined}
            onClick={() => {
              const next = { ...draft };
              if (next[i.id] !== undefined) delete next[i.id];
              else next[i.id] = i.target;
              stage(next);
            }}
          >
            {draft[i.id] !== undefined ? (
              <>
                <Check size={14} />
                Staged
              </>
            ) : (
              <>
                Stage preset
                <ChevronRight size={14} />
              </>
            )}
          </button>
        </div>
      </article>
    );
  }
  return (
    <main
      className={"season-page season-" + game.id}
      style={{ "--game-accent": game.accent } as any}
    >
      <header className="season-top">
        <WorkspaceBack onBack={onBack} />
        <span>SILENT × QXCK / GAME WORKSPACE</span>
        <span className={running ? "running" : ""}>
          <Activity size={14} />
          {running ? "Running" : "Closed"}
        </span>
      </header>
      <div className="season-masthead">
        <p>{game.tagline}</p>
        <h1>{game.name}</h1>
        <span>
          YOUR CONFIGURATION / {Object.keys(draft).length} STAGED CHANGES
        </span>
      </div>
      <nav className="season-tabs">
        {labels[game.id].map((name: string, i: number) => (
          <button
            key={name}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => setTab(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="season-body">
        {tab === 1 ? (
          <CompetitiveMode initialGame={game.id} />
        ) : tab === 2 ? (
          <GameWindowsTools game={game.id} />
        ) : (
          <>
            <section className="season-profile">
              <FolderOpen size={20} />
              <div>
                <strong>
                  {meta.format === "registry"
                    ? "Detected game settings"
                    : "Active game profile"}
                </strong>
                <p>{data?.file || meta.location}</p>
                <small>
                  Only recognized settings are editable. Close the game to make
                  changes.
                </small>
              </div>
              <button disabled={busy} onClick={choose}>
                {meta.format === "registry" ? "Detect" : "Choose file"}
              </button>
              <button
                disabled={busy}
                onClick={reload}
                aria-label="Refresh settings"
              >
                <RefreshCw size={16} />
              </button>
            </section>
            {running && (
              <p className="ng-notice">
                Close {game.name} before applying. Restart it afterwards so the
                changes take effect.
              </p>
            )}
            {game.id === "eldenring" ? (
              <div className="season-equipment">
                <aside>
                  {items.map((i) => (
                    <button
                      key={i.id}
                      aria-current={selected?.id === i.id ? "true" : undefined}
                      onClick={() => setFocus(i.id)}
                    >
                      {i.title}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </aside>
                <div>
                  {selected && row(selected)}
                  <blockquote>
                    Refine your setup.
                    <br />
                    Keep the details that matter.
                  </blockquote>
                </div>
              </div>
            ) : game.id === "fc27" ? (
              <div className="season-match">
                <aside>
                  <strong>YOUR GAME PLAN</strong>
                  <b>{items.filter((i) => i.enabled).length}</b>
                  <span>settings applied</span>
                  <p>
                    Build a stable match profile. Review resolution changes
                    together.
                  </p>
                </aside>
                <div>{items.map(row)}</div>
              </div>
            ) : (
              <div
                className={
                  "season-settings " +
                  (["tarkov", "dota2"].includes(game.id) ? "inventory" : "")
                }
              >
                {items.map(row)}
              </div>
            )}
            {review && (
              <section className="season-review">
                <h2>Review your changes</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Setting</th>
                      <th>Current</th>
                      <th>After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(draft).map(([id, v]) => (
                      <tr key={id}>
                        <td>{items.find((i) => i.id === id)?.title}</td>
                        <td>{items.find((i) => i.id === id)?.current}</td>
                        <td>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>
                  A backup is created before writing. Only these settings are
                  changed.
                </p>
                <button disabled={busy || running} onClick={() => apply()}>
                  Apply reviewed settings
                </button>
              </section>
            )}
            <footer className="season-save">
              <span>
                {Object.keys(draft).length
                  ? Object.keys(draft).length + " pending changes"
                  : "No pending changes"}
              </span>
              <button
                disabled={busy || running || !Object.keys(draft).length}
                onClick={() => setReview(true)}
              >
                Review changes
              </button>
              <button
                disabled={busy || running || !data?.file}
                onClick={() => apply(true)}
              >
                <RotateCcw size={14} />
                {data?.recoverable
                  ? "Recover previous change"
                  : "Restore original settings"}
              </button>
            </footer>
            {data?.error && <p className="ng-notice">{data.error}</p>}
          </>
        )}
        {error && (
          <p role="status" className="ng-notice">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
