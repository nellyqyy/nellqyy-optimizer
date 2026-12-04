import { useEffect, useState } from "react";
import {
  Activity,
  RotateCcw,
  Play,
  Save,
  Cpu,
  Gauge,
  HardDrive,
} from "lucide-react";
import { desktop, runOperation } from "../lib/desktop";
import { GAMES_DATA } from "./data/games";
import { GameWindowsTools } from "./games/GameWindowsTools";
const defaults = (game: string) => ({
  game,
  cpu: "unchanged",
  gpu: "unchanged",
  io: "unchanged",
  power: false,
  auto: false,
});
export function CompetitiveMode({
  initialGame = "siege",
}: {
  initialGame?: string;
}) {
  const [game, setGame] = useState(initialGame),
    [draft, setDraft] = useState(defaults(initialGame)),
    [data, setData] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [tools, setTools] = useState(false);
  async function refresh() {
    try {
      const r = await desktop("competitive-read");
      setData(r);
      return r;
    } catch (e) {
      setNotice(String(e));
    }
  }
  useEffect(() => {
    let live = true;
    desktop("competitive-read")
      .then((r) => {
        if (live) {
          setData(r);
          setDraft(r.profiles[game] || defaults(game));
        }
      })
      .catch((e) => setNotice(String(e)));
    const timer = setInterval(() => {
      if (live) void refresh();
    }, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [game]);
  const selected = GAMES_DATA.find(
      (g) => (g.id === "r6" ? "siege" : g.id) === game,
    ),
    running = data?.processes?.[game]?.running;
  const control = (
    key: "cpu" | "gpu" | "io",
    title: string,
    detail: string,
    choices: string[][],
    Icon: any,
  ) => (
    <article>
      <Icon size={22} />
      <h3>{title}</h3>
      <p>{detail}</p>
      <select
        aria-label={title}
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      >
        {choices.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </article>
  );
  async function run(end = false) {
    setBusy(true);
    setNotice("");
    try {
      const r = await runOperation(
        end ? "Restore competitive session" : "Start competitive session",
        end ? "competitive-end" : "competitive-start",
        end ? {} : draft,
      );
      if (!r.success) throw Error(r.error);
      setNotice(r.output);
      await refresh();
    } catch (e) {
      setNotice(String(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="competitive">
      <header className="competitive-hero">
        <div>
          <small>SESSION CONTROL</small>
          <h2>Play with a plan.</h2>
          <p>
            Choose your scheduling controls. Measure the difference. Restore in
            one click.
          </p>
        </div>
        <Activity size={54} />
      </header>
      <div className="competitive-toolbar">
        <select
          aria-label="Competitive game"
          value={game}
          disabled={busy}
          onChange={(e) => setGame(e.target.value)}
        >
          {GAMES_DATA.map((g) => (
            <option key={g.id} value={g.id === "r6" ? "siege" : g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <span className={running ? "live" : ""}>
          {running ? "Game detected" : "Game closed"}
        </span>
        <span>
          {data?.active
            ? "Session " + data.active.status
            : "All session controls off"}
        </span>
      </div>
      {data?.active && (
        <aside className="session-active">
          <div>
            <strong>
              {data.active.game} ·{" "}
              {data.active.status === "pending"
                ? "Recovery available"
                : "Session active"}
            </strong>
            <p>
              Original priorities are saved. Close the game to end an active
              session automatically while the optimizer is open.
            </p>
          </div>
          <button disabled={busy} onClick={() => run(true)}>
            <RotateCcw size={16} />{" "}
            {data.active.status === "pending"
              ? "Recover session"
              : "End & restore"}
          </button>
        </aside>
      )}
      <div className="competitive-controls">
        {control(
          "cpu",
          "CPU scheduling",
          "Above Normal gives the game preference when CPU time is contested. High is an advanced comparison.",
          [
            ["unchanged", "Keep current"],
            ["Normal", "Normal"],
            ["AboveNormal", "Above Normal"],
            ["High", "High · advanced"],
          ],
          Cpu,
        )}
        {control(
          "gpu",
          "GPU scheduling",
          "Separate from GPU selection. Uses Windows process scheduling; drivers or protected games may refuse it.",
          [
            ["unchanged", "Keep current"],
            ["normal", "Normal"],
            ["above", "Above Normal · experimental"],
          ],
          Gauge,
        )}
        {control(
          "io",
          "Disk I/O scheduling",
          "Normal restores normal priority; lowering priority is a diagnostic option, not an FPS boost. Experimental Windows support.",
          [
            ["unchanged", "Keep current"],
            ["normal", "Normal"],
            ["low", "Low"],
            ["verylow", "Very low"],
          ],
          HardDrive,
        )}
      </div>
      <div className="session-options">
        <label>
          <input
            type="checkbox"
            checked={draft.power}
            onChange={(e) => setDraft({ ...draft, power: e.target.checked })}
          />
          <span>
            <strong>Use High Performance power plan</strong>
            <small>
              For this session. More heat and power use; requires the existing
              Windows plan.
            </small>
          </span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.auto}
            onChange={(e) => setDraft({ ...draft, auto: e.target.checked })}
          />
          <span>
            <strong>Apply saved profile when the game launches</strong>
            <small>
              Only while the optimizer is open. Save the profile to enable or
              disable this behaviour.
            </small>
          </span>
        </label>
      </div>
      <footer className="competitive-actions">
        <button
          disabled={busy || !!data?.active || !running}
          onClick={() => run()}
        >
          <Play size={16} />
          Start session
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await desktop("competitive-save", draft);
              setNotice("Session profile saved.");
              await refresh();
            } catch (e) {
              setNotice(String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Save size={16} />
          Save profile
        </button>
        <button onClick={() => setTools(!tools)}>
          {tools ? "Hide" : "Show"} GPU selection & background apps
        </button>
      </footer>
      <p className="session-note">
        A priority change is not a guaranteed performance gain. If Windows
        refuses access, the operation stops and reports the error. Java
        Minecraft uses the priority control on its game page. End your session
        before quitting the optimizer; a saved recovery remains available after
        an interruption.
      </p>
      {tools && <GameWindowsTools game={game} />}
      {(notice || data?.lastError) && (
        <p className="ng-notice" role="status">
          {notice || data.lastError}
        </p>
      )}
    </section>
  );
}
