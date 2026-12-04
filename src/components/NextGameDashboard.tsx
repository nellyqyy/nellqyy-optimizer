import { WorkspaceBack } from "./WorkspaceBack";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  ChevronRight,
  Copy,
} from "lucide-react";
import { desktop, runOperation } from "../lib/desktop";
import { GameWindowsTools } from "./games/GameWindowsTools";
import type { GameItem } from "./data/games";
import guides from "../../shared/next-guides.json";
export const nextGameIds = Object.keys(guides);
export function NextGameDashboard({
  game,
  onBack,
}: {
  game: GameItem;
  onBack: () => void;
}) {
  const meta = (guides as any)[game.id],
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState(0),
    [focus, setFocus] = useState(""),
    [process, setProcess] = useState<any>(null),
    [filter, setFilter] = useState(""),
    [baseline, setBaseline] = useState(""),
    [after, setAfter] = useState("");
  async function reload() {
    try {
      setData(await desktop("next-game-read", { game: game.id }));
      setError("");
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
          if (live) setProcess(s.success ? s[game.id] : null);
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
      const r = await desktop("next-game-select", { game: game.id });
      if (!r.canceled) setData(r);
      setError("");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(item: any) {
    setBusy(true);
    try {
      await runOperation(game.name + " — " + item.title, "next-game-toggle", {
        game: game.id,
        id: item.id,
        enabled: !(item.enabled || item.recoverable),
        file: data.file,
        expectedHash: data.hash,
      });
      await reload();
    } finally {
      setBusy(false);
    }
  }
  const items = (data?.items || []).filter((i: any) =>
      (i.title + " " + i.detail).toLowerCase().includes(filter.toLowerCase()),
    ),
    selected = items.find((i: any) => i.id === focus) || items[0];
  const control = (i: any) => (
    <button
      className={"ng-toggle " + (i.enabled ? "is-on" : "")}
      role="switch"
      aria-label={i.title}
      aria-checked={!!i.enabled}
      disabled={busy || (!i.available && !i.recoverable) || process?.running}
      onClick={() => toggle(i)}
    >
      {i.recoverable ? "Recover" : i.enabled ? "Restore" : "Enable"}
      <ChevronRight size={15} />
    </button>
  );
  const values = (i: any) => (
    <details>
      <summary>Values & compatibility</summary>
      {i.current?.map((r: any) => (
        <code key={r.key}>
          {r.key}: {r.value} → {r.target}
        </code>
      ))}
      {!i.available && <p>{i.reason}</p>}
    </details>
  );
  const content = (i: any) => (
    <>
      <div className="ng-item-heading">
        <small>{i.group} · SCRIPT</small>
        <span>
          {i.enabled ? "APPLIED" : i.recoverable ? "REVIEW BACKUP" : "OFF"}
        </span>
      </div>
      <h3>{i.title}</h3>
      <p>{i.detail}</p>
      {values(i)}
      {control(i)}
    </>
  );
  return (
    <main
      className={"next-game ng-" + game.id}
      style={{ "--game-accent": game.accent } as any}
    >
      <header className="ng-top">
        <WorkspaceBack onBack={onBack} />
        <span>{meta.subtitle}</span>
        <span className="ng-status">
          <i className={process?.running ? "live" : ""} />
          {process
            ? process.running
              ? "Game running"
              : "Game closed"
            : "Status unavailable"}
        </span>
      </header>
      <div className="ng-title">
        <div>
          <p>YOUR SETUP / YOUR CHOICE</p>
          <h1>{game.name}</h1>
        </div>
        <span className="ng-counter">
          {data?.items?.filter((i: any) => i.enabled).length || 0}
          <small>APPLIED</small>
        </span>
      </div>
      <nav className="ng-tabs" aria-label="Game sections">
        {meta.tabs.map((name: string, i: number) => (
          <button
            key={name}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => setTab(i)}
          >
            <span>0{i + 1}</span>
            {name}
          </button>
        ))}
      </nav>
      <div className="ng-workspace">
        {tab === 2 ? (
          <GameWindowsTools game={game.id} />
        ) : tab === 1 ? (
          <section className="ng-guide">
            <h2>{meta.tabs[1]}</h2>
            {meta.guide.map((t: string, i: number) => (
              <article key={t}>
                <b>0{i + 1}</b>
                <p>{t}</p>
              </article>
            ))}
            {game.id === "cs2" && (
              <div className="ng-console">
                <h3>Optional console commands</h3>
                <p>
                  Copy, then paste into CS2’s developer console. This button
                  does not apply anything.
                </p>
                {["fps_max_ui 60", "fps_max 240"].map((code) => (
                  <button
                    key={code}
                    onClick={() =>
                      desktop("copy-text", { text: code }).catch((e) =>
                        setError(String(e)),
                      )
                    }
                  >
                    <code>{code}</code>
                    <Copy size={15} />
                  </button>
                ))}
              </div>
            )}
            <div className="ng-compare">
              <h3>Compare your own results</h3>
              <p>
                Enter average FPS from two equivalent runs. This is your
                measurement, not an automatic benchmark.
              </p>
              <label>
                Before
                <input
                  type="number"
                  min="1"
                  max="2000"
                  value={baseline}
                  onChange={(e) => setBaseline(e.target.value)}
                />
              </label>
              <label>
                After
                <input
                  type="number"
                  min="1"
                  max="2000"
                  value={after}
                  onChange={(e) => setAfter(e.target.value)}
                />
              </label>
              {Number(baseline) > 0 && Number(after) > 0 && (
                <output>
                  {((Number(after) / Number(baseline) - 1) * 100).toFixed(1)}%
                  change in measured average FPS
                </output>
              )}
            </div>
          </section>
        ) : (
          <>
            <section className="ng-profile">
              <FolderOpen size={21} />
              <div>
                <h2>Active configuration</h2>
                <p>{data?.file || meta.path}</p>
                <small>
                  Close the game first. Choose the profile you actually play on.
                </small>
              </div>
              <button disabled={busy} onClick={choose}>
                Choose file
              </button>
              <button
                aria-label="Refresh configuration"
                disabled={busy}
                onClick={reload}
              >
                <RefreshCw size={16} />
              </button>
              {data?.file && (
                <button
                  disabled={busy}
                  onClick={() =>
                    desktop("next-game-folder", { game: game.id }).catch((e) =>
                      setError(String(e)),
                    )
                  }
                >
                  Show file
                </button>
              )}
            </section>
            {process?.running && (
              <p className="ng-notice">
                Close {game.name} before editing its files. Relaunch after
                applying scripts so the settings take effect.
              </p>
            )}
            <div className="ng-list-heading">
              <h2>{meta.tabs[0]}</h2>
              <input
                aria-label="Search game scripts"
                placeholder="Find a script…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            {game.id === "wardogs" ? (
              <div className="ng-inspector">
                <div>
                  {items.map((i: any) => (
                    <button
                      key={i.id}
                      aria-pressed={selected?.id === i.id}
                      onClick={() => setFocus(i.id)}
                    >
                      <span>{i.title}</span>
                      <small>{i.enabled ? "ON" : "OFF"}</small>
                    </button>
                  ))}
                </div>
                {selected && <article>{content(selected)}</article>}
              </div>
            ) : game.id === "cs2" ? (
              <div className="ng-table">
                {items.map((i: any) => (
                  <article key={i.id}>
                    <div>
                      <small>{i.group}</small>
                      <h3>{i.title}</h3>
                      <p>{i.detail}</p>
                      {values(i)}
                    </div>
                    {control(i)}
                  </article>
                ))}
              </div>
            ) : (
              <div className="ng-cards">
                {items.map((i: any, n: number) => (
                  <article key={i.id}>
                    <span className="ng-index">
                      {String(n + 1).padStart(2, "0")}
                    </span>
                    {content(i)}
                  </article>
                ))}
              </div>
            )}
            {!items.length && <p>No matching scripts.</p>}
            <footer className="ng-foot">
              <ShieldCheck size={17} />
              <p>
                Everything starts off. Lower existing quality values are kept.
                Scripts back up original values and verify the write. Results
                depend on hardware and game version; restore anything you do not
                prefer.
              </p>
            </footer>
          </>
        )}
        {error && (
          <p role="alert" className="ng-notice">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
