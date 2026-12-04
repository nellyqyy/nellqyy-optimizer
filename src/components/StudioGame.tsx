import { useEffect, useState } from "react";
import {
  ChevronRight,
  FolderOpen,
  RotateCcw,
  Play,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import { WorkspaceBack } from "./WorkspaceBack";
import { CompetitiveMode } from "./CompetitiveMode";
import { GameWindowsTools } from "./games/GameWindowsTools";
import {
  studioGame,
  launchModes,
  studioFilenames,
  studioFields,
} from "../../shared/studio-profiles.js";
import { desktop, runOperation } from "../lib/desktop";
import { usePreferences } from "../lib/preferences";
const sections: any = {
  field: ["Mission briefing", "Kit", "Session"],
  journal: ["Field journal", "Equipment", "Expedition"],
  arena: ["Match setup", "Loadout", "Warm-up"],
  garage: ["Workshop", "Hardware", "Telemetry"],
};
export function StudioGame({ id, onBack }: { id: string; onBack: () => void }) {
  const game = studioGame(id),
    labels = game.tabs,
    prefs = usePreferences(),
    modes = launchModes(id);
  const [tab, T] = useState(0),
    [snap, S] = useState<any>({ items: [] }),
    [draft, D] = useState<Record<string, string>>({}),
    [busy, B] = useState(false),
    [notice, N] = useState(""),
    [mode, M] = useState("standard");
  const file = studioFilenames(id);
  const suggestion = Object.entries(
    game.suggest as Record<string, string>,
  ).filter(([k, v]) =>
    snap.items.some(
      (r: any) => r.key === k && r.current !== null && r.current !== v,
    ),
  );
  async function refresh() {
    const s = await desktop("studio-read", { id });
    S(s);
    D({});
  }
  useEffect(() => {
    refresh().catch((e) => N(e.message));
  }, [id]);
  async function action(fn: () => Promise<void>) {
    B(true);
    N("");
    try {
      await fn();
    } catch (e: any) {
      N(e.message || String(e));
    } finally {
      B(false);
    }
  }
  async function change(restore = false) {
    const r = await runOperation(
      restore
        ? "Restore " + game.name
        : game.name + " · apply reviewed settings",
      "studio-change",
      {
        id,
        file: snap.file,
        expectedHash: snap.hash,
        restore,
        changes: Object.entries(draft).map(([key, value]) => ({ key, value })),
      },
    );
    await refresh();
    N(r.success ? r.output : r.error);
  }
  const pair = (k: string, v: string) =>
    D((d) => {
      const n = { ...d };
      if (!v) delete n[k];
      else n[k] = v;
      return n;
    });
  return (
    <main
      className={"studio-game s-" + game.style}
      style={{ "--accent": game.color } as any}
    >
      <header>
        <WorkspaceBack onBack={onBack} />
        <span>
          GAME LIBRARY <b>/</b> {game.genre}
        </span>
      </header>
      <section className="studio-mast">
        <img
          src={import.meta.env.BASE_URL + "studio/" + id + "-scene.webp"}
          alt=""
        />
        <div>
          <small>{game.genre} / WORKSPACE</small>
          <h1>{game.name}</h1>
          <p>{game.scene} · settings and session controls</p>
        </div>
      </section>
      <nav aria-label="Workspace sections">
        {labels.map((name: string, i: number) => (
          <button
            key={name}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => T(i)}
          >
            <small>0{i + 1}</small> {name}
          </button>
        ))}
      </nav>
      {tab === 1 ? (
        <GameWindowsTools game={id} />
      ) : tab === 2 ? (
        <CompetitiveMode initialGame={id} />
      ) : (
        <div className="studio-layout">
          <section className="studio-native">
            <small className="eyebrow">
              {file.length ? "01 / CONFIGURATION" : "01 / STEAM PLAYER"}
            </small>
            <h2>{file.length ? "Graphics profile" : "Launch comparisons"}</h2>
            {file.length > 0 ? (
              <>
                <p>
                  Select your own <b>{file.join(" or ")}</b>. Only existing
                  settings are editable. Close the game before applying.
                </p>
                <div className="studio-file">
                  <code>{snap.file || "No profile selected"}</code>
                  <button
                    disabled={busy || snap.restore}
                    onClick={() =>
                      action(async () => {
                        const s = await desktop("studio-select", { id });
                        if (!s.canceled) {
                          S(s);
                          D({});
                        }
                      })
                    }
                  >
                    <FolderOpen size={15} /> Choose file
                  </button>
                  <button
                    disabled={busy}
                    aria-label="Refresh file"
                    onClick={() => action(refresh)}
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
                {game.preset && (
                  <div className="studio-suggest">
                    <div>
                      <small>COMPARISON PRESET</small>
                      <b>{game.preset}</b>
                    </div>
                    <button
                      disabled={busy || snap.restore || !suggestion.length}
                      onClick={() => D(Object.fromEntries(suggestion))}
                    >
                      Preview available changes
                    </button>
                  </div>
                )}
                {snap.error && <p role="alert">{snap.error}</p>}
                {(snap.items.length
                  ? snap.items
                  : studioFields(id).map((f) => ({ ...f, current: null }))
                ).map((row: any) => (
                  <label className="studio-row" key={row.key}>
                    <span>
                      <b>{row.title}</b>
                      <small>{row.key}</small>
                    </span>
                    <select
                      aria-label={row.title}
                      disabled={busy || row.current === null || snap.restore}
                      value={draft[row.key] || ""}
                      onChange={(e) => pair(row.key, e.target.value)}
                    >
                      <option value="">
                        {row.current === null
                          ? "Unavailable"
                          : "Keep · " + row.current}
                      </option>
                      {row.values
                        .filter((v: string) => v !== row.current)
                        .map((v: string) => (
                          <option key={v}>{v}</option>
                        ))}
                    </select>
                  </label>
                ))}
                {Object.keys(draft).length > 0 && (
                  <div className="studio-diff">
                    {Object.entries(draft).map(([k, v]) => (
                      <p key={k}>
                        {k}: {snap.items.find((i: any) => i.key === k)?.current}{" "}
                        → <b>{v}</b>
                      </p>
                    ))}
                  </div>
                )}
                <div className="studio-actions">
                  <button
                    className="apply"
                    disabled={
                      busy || !Object.keys(draft).length || snap.restore
                    }
                    onClick={() => action(() => change())}
                  >
                    Apply {Object.keys(draft).length || ""}{" "}
                    {Object.keys(draft).length === 1 ? "change" : "changes"}{" "}
                    <ChevronRight size={14} />
                  </button>
                  <button
                    disabled={busy || !snap.restore}
                    onClick={() => action(() => change(true))}
                  >
                    <RotateCcw size={14} />
                    Restore original
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  Pick a startup mode. Steam passes these options for this
                  launch; individual game builds can ignore engine flags.
                </p>
                <fieldset className="studio-modes">
                  <legend>Launch mode</legend>
                  {modes.map((m) => (
                    <label key={m.id}>
                      <input
                        type="radio"
                        checked={mode === m.id}
                        onChange={() => M(m.id)}
                      />
                      <span>
                        <b>{m.title}</b>
                        <small>{m.detail}</small>
                        {prefs.studioShowArgs && m.args && (
                          <code>{m.args}</code>
                        )}
                      </span>
                    </label>
                  ))}
                </fieldset>
              </>
            )}
          </section>
          <aside>
            <div className="studio-panel">
              <small className="eyebrow">PLAY / STEAM</small>
              <h3>Launch {game.name}</h3>
              <p>
                {modes.find((m) => m.id === mode)?.title}. Steam handles
                installation and sign-in.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  action(async () =>
                    N((await desktop("studio-launch", { id, mode })).message),
                  )
                }
              >
                <Play size={14} /> Open in Steam
              </button>
            </div>
            {prefs.studioNotes && <SessionNotes id={id} scene={game.method} />}
            <button className="studio-jump" onClick={() => T(1)}>
              Windows controls <ArrowUpRight size={15} />
            </button>
          </aside>
        </div>
      )}
      {notice && (
        <p role="status" className="studio-status">
          {notice}
        </p>
      )}
    </main>
  );
}
function SessionNotes({ id, scene }: { id: string; scene: string }) {
  const key = "sxq-measure-" + id;
  const [vals, V] = useState<string[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem(key) || "[]");
      return [String(a[0] || ""), String(a[1] || "")];
    } catch {
      return ["", ""];
    }
  });
  const delta = Number(vals[1]) - Number(vals[0]);
  return (
    <div className="studio-panel">
      <small className="eyebrow">YOUR MEASUREMENTS</small>
      <h3>Compare a run</h3>
      <p>{scene} Enter average FPS from your own counter.</p>
      <div className="studio-inputs">
        {["Before", "After"].map((n, i) => (
          <label key={n}>
            {n}
            <input
              type="number"
              min="1"
              max="2000"
              value={vals[i]}
              onChange={(e) => {
                const s = e.target.value;
                if (s && (+s <= 0 || +s > 2000)) return;
                const a = [...vals];
                a[i] = s;
                V(a);
                localStorage.setItem(key, JSON.stringify(a));
              }}
            />
          </label>
        ))}
      </div>
      {vals.every((v) => Number(v) > 0) && (
        <output>
          {delta > 0 ? "+" : ""}
          {delta.toFixed(1)} FPS · measured by you
        </output>
      )}
    </div>
  );
}
