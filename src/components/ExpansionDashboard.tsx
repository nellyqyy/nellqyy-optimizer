import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  FolderOpen,
  RefreshCw,
  Terminal,
  ShieldCheck,
  Activity,
  ExternalLink,
  Flame,
  Triangle,
} from "lucide-react";
import { desktop, runOperation } from "../lib/desktop";
import { GameItem } from "./data/games";
import { LaunchBuilder } from "./WorkspaceTools";
import { GameWindowsTools } from "./games/GameWindowsTools";
import { WindowsToolbox } from "./games/WindowsToolbox";
import scripts from "../../shared/game-scripts.json";
const menus: any = {
  dbd: [
    ["scripts", "Performance loadout"],
    ["graphics", "Graphics"],
    ["repair", "Recovery"],
    ["windows", "Windows tools"],
  ],
  apex: [
    ["scripts", "PERFORMANCE"],
    ["graphics", "VIDEO"],
    ["launch", "FRAME CAP"],
    ["repair", "REPAIR"],
    ["windows", "WINDOWS"],
  ],
  cod: [
    ["scripts", "OPTIMIZE"],
    ["graphics", "GRAPHICS"],
    ["repair", "RECOVERY"],
    ["windows", "WINDOWS"],
  ],
};
const titles: any = {
  dbd: [
    "THE NEXT TRIAL",
    "DEAD BY DAYLIGHT",
    "Build your performance loadout.",
  ],
  apex: [
    "OUTLANDS / PC",
    "APEX LEGENDS",
    "A cleaner frame. A more consistent drop.",
  ],
  cod: ["PC / CONFIGURATION", "CALL OF DUTY", "Your settings. Mission ready."],
};
export function ExpansionDashboard({
  game,
  onBack,
}: {
  game: GameItem;
  onBack: () => void;
}) {
  const [tab, setTab] = useState("scripts"),
    [data, setData] = useState<any>(null),
    [profiles, setProfiles] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState<any>(null),
    [inspect, setInspect] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const [d, p] = await Promise.all([
          desktop("game-config-read", { game: game.id }),
          desktop("game-scripts-read", { game: game.id }),
        ]);
        if (live) {
          setData(d);
          setProfiles(p);
          setError("");
        }
      } catch (e) {
        if (live) setError(String(e));
      }
    }
    load();
    const state = () => load();
    window.addEventListener("nellqyy-state-changed", state);
    const detect = () =>
      desktop("process-status")
        .then((s) => {
          if (live) setStatus(s.success ? s[game.id] : null);
        })
        .catch(() => {});
    detect();
    const timer = setInterval(detect, 5000);
    return () => {
      live = false;
      window.removeEventListener("nellqyy-state-changed", state);
      clearInterval(timer);
    };
  }, [game.id]);
  async function choose() {
    setBusy(true);
    setError("");
    try {
      const r = await desktop("game-config-select", { game: game.id });
      if (!r.canceled) {
        setData(r);
        window.dispatchEvent(new Event("nellqyy-state-changed"));
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const items =
    profiles?.items ||
    scripts
      .filter((s) => s.game === game.id)
      .map((s) => ({
        ...s,
        available: false,
        reason: "Choose your game profile to load these controls.",
      }));
  async function apply(item: any, profile: boolean, value?: string) {
    setBusy(true);
    try {
      const result = await runOperation(
        (item.enabled || item.recoverable ? "Restore " : "Apply ") + item.title,
        profile ? "game-script-toggle" : "game-config-toggle",
        {
          game: game.id,
          id: item.id,
          enabled: !(item.enabled || item.recoverable),
          file: profile ? profiles?.file : data?.file,
          expectedHash: profile ? profiles?.hash : data?.hash,
          ...(!profile ? { value: value || item.default } : {}),
        },
      );
      if (!result.success) setError(result.error);
    } finally {
      setBusy(false);
    }
  }
  const active = items.filter((i) => i.enabled).length,
    selection = items.find((i) => i.id === inspect) || items[0];
  const external = (id: string) =>
    desktop("open-resource", { id }).catch((e) => setError(String(e)));
  const ScriptCard = ({ item, index }: { item: any; index: number }) => (
    <article
      key={item.id}
      className={`exp-script ${item.enabled ? "is-applied" : ""}`}
      onMouseEnter={() => setInspect(item.id)}
      onFocus={() => setInspect(item.id)}
    >
      <div className="exp-script-number">
        {String(index + 1).padStart(2, "0")}
      </div>
      <div className="exp-script-content">
        <span className="exp-kind">
          <Terminal size={11} />
          {game.id === "cod" ? "GAME CONFIG PROFILE" : "POWERSHELL PROFILE"}
        </span>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <details>
          <summary>Review changes & trade-offs</summary>
          <p>{item.tradeoff}</p>
          <dl>
            {Object.entries(item.changes).map(([id, v]) => {
              const f = data?.items?.find((i: any) => i.id === id);
              const before = f?.current;
              const target =
                item.caps.includes(id) && Number(before) <= Number(v)
                  ? before
                  : v;
              return (
                <div key={id}>
                  <dt>{f?.title || id}</dt>
                  <dd>
                    {before ?? "Not detected"} → {String(target)}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p>
            Original values are backed up. Close the game before applying;
            restore before using overlapping controls.
          </p>
        </details>
        {!item.available && (
          <small className="exp-unavailable">{item.reason}</small>
        )}
      </div>
      <button
        role="switch"
        aria-label={item.title}
        aria-checked={!!item.enabled}
        disabled={
          busy || (!item.enabled && !item.recoverable && !item.available)
        }
        onClick={() => apply(item, true)}
      >
        {busy
          ? "Working…"
          : item.recoverable
            ? "Recover"
            : item.enabled
              ? "Restore"
              : "Enable"}
        <ChevronRight size={14} />
      </button>
    </article>
  );
  const content = (
    <>
      {tab === "scripts" && (
        <>
          <p className="exp-section-note">
            {items.length} optional profiles · Review the exact changes before
            enabling. Overlapping profiles are alternatives.
          </p>
          <div
            className={`exp-script-layout ${game.id === "cod" ? "cod-script-layout" : ""}`}
          >
            <section className="exp-script-list">
              {items.map((item, index) => ScriptCard({ item, index }))}
            </section>
            {game.id === "apex" && (
              <aside className="apex-context">
                <Triangle size={30} />
                <span>SELECTED PROFILE</span>
                <h3>{selection?.title}</h3>
                <p>{selection?.tradeoff}</p>
                <hr />
                <p>
                  Apply one profile, launch the game, and compare the same
                  firing-range route.
                </p>
                <button onClick={() => external("apex-performance")}>
                  EA’s settings guide <ExternalLink size={13} />
                </button>
              </aside>
            )}
          </div>
        </>
      )}
      {tab === "graphics" && (
        <div className="exp-native-settings">
          <p className="exp-section-note">
            Individual values from your selected file. Missing fields stay
            unavailable; no guessed keys are inserted.
          </p>
          {data?.items?.map((item: any) => (
            <NativeRow
              key={item.id}
              item={item}
              busy={busy}
              onApply={(v) => apply(item, false, v)}
            />
          ))}
          {!data?.items?.length && (
            <p>Select a supported profile to read individual settings.</p>
          )}
        </div>
      )}
      {tab === "launch" && (
        <div className="exp-launch">
          <LaunchBuilder initialGame="apex" />
        </div>
      )}
      {tab === "repair" && (
        <ExpansionRepair game={game.id} busy={busy} setBusy={setBusy} />
      )}
      {tab === "windows" && (
        <>
          <GameWindowsTools game={game.id} />
          <WindowsToolbox />
        </>
      )}
    </>
  );
  const nav = (
    <nav aria-label={game.name + " sections"}>
      {menus[game.id].map(([id, label]: string[]) => (
        <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
          {game.id === "dbd" && <span className="dbd-diamond" />}
          {label}
        </button>
      ))}
    </nav>
  );
  return (
    <div className={`exp-page exp-${game.id}`}>
      <header className="exp-top">
        <button onClick={onBack}>
          <ArrowLeft size={15} />
          Game library
        </button>
        <span>NELLQYY / {titles[game.id][0]}</span>
        <div className={status?.running ? "is-running" : ""}>
          <i />
          {status?.running
            ? "GAME RUNNING"
            : status
              ? "GAME CLOSED"
              : "STATUS UNKNOWN"}
        </div>
      </header>
      {game.id === "dbd" ? (
        <div className="dbd-shell">
          <aside className="dbd-navigation">
            <Flame size={43} />
            <h1>
              DEAD BY
              <br />
              DAYLIGHT
            </h1>
            {nav}
            <div className="dbd-loadout-count">
              <strong>{active}</strong>
              <span>ACTIVE PROFILES</span>
            </div>
          </aside>
          <main>
            <div className="exp-heading">
              <span>YOUR LOADOUT</span>
              <h2>{menus.dbd.find((m: any) => m[0] === tab)?.[1]}</h2>
              <p>Optional changes for your next trial.</p>
            </div>
            <ProfileBar />
            <Notice />
            {content}
          </main>
        </div>
      ) : game.id === "apex" ? (
        <>
          <div className="apex-masthead">
            <div>
              <Triangle size={33} />
              <h1>
                APEX <small>LEGENDS</small>
              </h1>
            </div>
            {nav}
          </div>
          <main>
            <div className="exp-heading">
              <span>PC PERFORMANCE / {active} PROFILES ACTIVE</span>
              <h2>{menus.apex.find((m: any) => m[0] === tab)?.[1]}</h2>
            </div>
            <ProfileBar />
            <Notice />
            {content}
          </main>
        </>
      ) : (
        <>
          <div className="cod-masthead">
            <button className="cod-back" onClick={onBack}>
              <ArrowLeft size={15} />
              <span>Game library</span>
            </button>
            {nav}
            <div className="cod-masthead-status">
              <i className={status?.running ? "is-running" : ""} />
              {status?.running
                ? "GAME RUNNING"
                : status
                  ? "GAME CLOSED"
                  : "STATUS UNKNOWN"}
            </div>
          </div>
          <main className="cod-main">
            <div className="cod-page-heading">
              <div>
                <span>CALL OF DUTY · PC SETTINGS</span>
                <h1>{menus.cod.find((m: any) => m[0] === tab)?.[1]}</h1>
                <p>
                  {tab === "scripts"
                    ? `${items.length} optional optimization profiles`
                    : tab === "graphics"
                      ? "Supported settings from your selected game configuration"
                      : tab === "repair"
                        ? "Configuration recovery and official support resources"
                        : "Windows tools for your Call of Duty setup"}
                </p>
              </div>
            </div>
            <div className="cod-profile-strip">
              <ProfileBar />
            </div>
            <Notice />
            {content}
          </main>
        </>
      )}
      <footer className="exp-footer">
        <ShieldCheck size={13} />
        Back up. Apply. Compare. Restore when needed.
        <span>Community tool • Not affiliated with the game publisher.</span>
      </footer>
    </div>
  );
  function Notice() {
    return (
      <>
        {error && (
          <p role="alert" className="exp-error">
            {error}
          </p>
        )}
        {data?.error && <p className="exp-error">{data.error}</p>}
        {profiles?.error && (
          <p role="alert" className="exp-error">
            {profiles.error}
          </p>
        )}
        {status?.running && (
          <p className="exp-running">
            Game detected. File changes require it closed. Relaunch after
            persistent tweaks so settings load correctly.
          </p>
        )}
      </>
    );
  }
  function ProfileBar() {
    return (
      <div className="exp-profile">
        <FolderOpen size={17} />
        <div>
          <span>ACTIVE CONFIGURATION</span>
          <p title={data?.file}>{data?.file || "No profile selected"}</p>
        </div>
        <button disabled={busy} onClick={choose}>
          {game.id === "cod" ? "LOCATE CONFIG" : "Choose file"}
        </button>
        <button
          aria-label="Reload game profile"
          disabled={busy}
          onClick={() => window.dispatchEvent(new Event("nellqyy-state-changed"))}
        >
          <RefreshCw size={15} />
        </button>
      </div>
    );
  }
}
function NativeRow({
  item,
  busy,
  onApply,
}: {
  item: any;
  busy: boolean;
  onApply: (value: string) => void;
}) {
  const [value, setValue] = useState(item.default);
  return (
    <article className="exp-native-row">
      <div>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <small>
          {item.available
            ? `Saved: ${item.current} · ${item.tradeoff}`
            : item.reason}
        </small>
      </div>
      <select
        aria-label={item.title + " value"}
        value={value}
        disabled={busy || item.enabled || !item.available}
        onChange={(e) => setValue(e.target.value)}
      >
        {item.options?.map((o: any) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <button
        role="switch"
        aria-label={item.title}
        aria-checked={item.enabled}
        disabled={
          busy || (!item.enabled && !item.recoverable && !item.available)
        }
        onClick={() => onApply(value)}
      >
        {item.enabled ? "Restore" : item.recoverable ? "Recover" : "Apply"}
      </button>
    </article>
  );
}
function ExpansionRepair({
  game,
  busy,
  setBusy,
}: {
  game: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [repair, setRepair] = useState<any>(null),
    [error, setError] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [report, setReport] = useState("");
  const load = () =>
    desktop(game === "apex" ? "apex-file-status" : "newgame-repair-state", {
      game,
    })
      .then(setRepair)
      .catch((e) => setError(String(e)));
  useEffect(() => {
    load();
    const refresh = () => {
      setConfirmed(false);
      load();
    };
    window.addEventListener("nellqyy-state-changed", refresh);
    return () => window.removeEventListener("nellqyy-state-changed", refresh);
  }, [game]);
  async function run(channel: string, payload: any, title: string) {
    setBusy(true);
    setError("");
    try {
      const r = await runOperation(title, channel, payload);
      if (!r.success) setError(r.error);
      else setReport(r.output);
    } finally {
      setBusy(false);
    }
  }
  const link = (id: string) =>
    desktop("open-resource", { id }).catch((e) => setError(String(e)));
  return (
    <div className="exp-repair">
      <section className="exp-repair-primary">
        <span className="exp-kind">TARGETED REPAIR / NOT AN FPS PRESET</span>
        <h3>
          {game === "dbd"
            ? "Reset DBD graphics configuration"
            : game === "apex"
              ? "Unlock a read-only video config"
              : "Rebuild CoD player configuration"}
        </h3>
        <p>
          {game === "dbd"
            ? "Archive only the selected GameUserSettings.ini so DBD can regenerate its defaults. The original remains available for restore."
            : game === "apex"
              ? "Old config packs sometimes mark videoconfig.txt read-only, preventing Apex from saving your changes. This script removes that flag and can restore it later."
              : "For the documented CoD HQ login/configuration workaround: archive Documents/Call of Duty/players, then let the game rebuild it. This resets local settings and keybinds; use only for configuration problems."}
        </p>
        {repair && (
          <>
            <code>{repair.target || repair.file}</code>
            {game !== "apex" && repair.active && (
              <p>
                Saved archive: <code>{repair.archive}</code>
              </p>
            )}
            <label className="repair-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I understand{" "}
              {game === "apex"
                ? "this changes the selected file’s read-only flag."
                : "this may reset local settings; Restore preserves newly generated files in a separate archive."}
            </label>
            <button
              disabled={busy || !confirmed}
              onClick={() =>
                run(
                  game === "apex" ? "apex-unlock" : "newgame-repair",
                  {
                    game,
                    enabled: game === "apex" ? !repair.owned : !repair.active,
                    file: repair.file,
                    expectedHash: repair.hash,
                    confirmed: true,
                  },
                  "Configuration repair",
                )
              }
            >
              {repair.active || repair.owned
                ? "Restore originals"
                : "Run repair script"}
              <ChevronRight size={14} />
            </button>
          </>
        )}
        {!repair && <button onClick={load}>Refresh repair status</button>}
        {error && (
          <p role="alert" className="exp-error">
            {error}
          </p>
        )}
      </section>
      <section className="exp-diagnostic">
        <Activity size={24} />
        <h3>
          {game === "dbd"
            ? "Runtime & crash check"
            : game === "apex"
              ? "Display & connection check"
              : "Storage & boot check"}
        </h3>
        <p>
          {game === "dbd"
            ? "Check VC++ runtime registration, anti-cheat service status and recent DBD application errors."
            : game === "apex"
              ? "Read display refresh rate, driver versions, active adapter link speed and recent Apex application errors."
              : "Read free disk space, driver versions, Secure Boot availability and recent CoD application errors."}{" "}
          Results stay local.
        </p>
        <button
          disabled={busy}
          onClick={() =>
            run(
              "newgame-diagnostics",
              { game },
              "Local " + game + " diagnostics",
            )
          }
        >
          Run PowerShell check
        </button>
      </section>
      <section className="exp-resources">
        <h3>
          {game === "dbd"
            ? "Runtime & support"
            : game === "apex"
              ? "EA guidance"
              : "Shader preloading & repair"}
        </h3>
        <p>
          {game === "cod"
            ? "Let shader preloading finish in the main menu. For damaged installation files use your launcher’s Verify / Scan and Repair. Do not repeatedly clear working caches."
            : game === "dbd"
              ? "For missing VC++ runtime errors, use Microsoft’s official installer and select Repair. This does not promise higher FPS."
              : "EA documents frame caps and recommended video settings. Use Repair in the EA app for damaged installation files."}
        </p>
        <button
          onClick={() =>
            link(
              game === "dbd"
                ? "vc-runtime"
                : game === "apex"
                  ? "apex-repair"
                  : "cod-troubleshooting",
            )
          }
        >
          Open official guide / downloads <ExternalLink size={13} />
        </button>
        {game === "cod" && (
          <button onClick={() => link("cod-known")}>
            CoD HQ reset guidance <ExternalLink size={13} />
          </button>
        )}
        <div className="driver-links">
          {["nvidia", "amd", "intel"].map((v) => (
            <button key={v} onClick={() => link("gpu-" + v)}>
              {v.toUpperCase()} drivers ↗
            </button>
          ))}
        </div>
        <small>
          Downloads open in your browser. Choose your hardware and review the
          publisher’s installer.
        </small>
      </section>
      {report && (
        <section className="exp-report">
          <h3>Last action output</h3>
          <pre>{report}</pre>
          <button
            onClick={() =>
              desktop("copy-text", { text: report }).catch((e) =>
                setError(String(e)),
              )
            }
          >
            Copy output
          </button>
        </section>
      )}
    </div>
  );
}
