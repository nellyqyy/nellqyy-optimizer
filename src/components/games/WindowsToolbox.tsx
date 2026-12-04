import { useEffect, useState } from "react";
import {
  ExternalLink,
  Monitor,
  Cpu,
  Activity,
  RotateCcw,
  Zap,
} from "lucide-react";
import tools from "../../../shared/windows-tools.json";
import { desktop, runOperation } from "../../lib/desktop";
const high = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
const categories = ["All tools", ...new Set(tools.map((t) => t.category))];
type PowerState = {
  active: string;
  label: string;
  plans: string[];
  enabled: boolean;
  recoverable: boolean;
  original: string;
};
export function WindowsToolbox() {
  const [power, setPower] = useState<PowerState | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [category, setCategory] = useState("All tools"),
    [query, setQuery] = useState("");
  async function reload() {
    try {
      setPower(await desktop("windows-power-status"));
      setError("");
    } catch (e) {
      setPower(null);
      setError(String(e));
    }
  }
  useEffect(() => {
    void reload();
    const update = () => void reload();
    window.addEventListener("nellqyy-state-changed", update);
    return () => window.removeEventListener("nellqyy-state-changed", update);
  }, []);
  async function changePower() {
    if (busy || !power) return;
    setBusy(true);
    try {
      await runOperation(
        power.enabled || power.recoverable
          ? "Restore original power plan"
          : "Enable High Performance",
        "windows-power-toggle",
        { enabled: !(power.enabled || power.recoverable) },
      );
      await reload();
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    setNotice("");
    try {
      const result = await desktop("windows-tool-open", { id });
      setNotice(result.message);
    } catch (e) {
      setNotice(String(e));
    }
  }
  const available = power?.plans.includes(high),
    owned = power?.enabled || power?.recoverable;
  const visible = tools.filter(
    (t) =>
      (category === "All tools" || t.category === category) &&
      (t.title + " " + t.description)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="windows-toolbox" aria-label="Windows toolbox">
      <div className="windows-feature-grid">
        <article className="windows-feature">
          <Zap size={20} />
          <div>
            <small>OPTIONAL · SYSTEM-WIDE</small>
            <h3>High Performance power plan</h3>
            <p>
              Switch to an existing High Performance plan. Saves your current
              plan and verifies the change. May increase power use, heat and fan
              noise; FPS gains depend on your PC.
            </p>
            <details>
              <summary>Current Windows plan</summary>
              <p>{power?.label || "Unavailable"}</p>
            </details>
            {!power && <p role="alert">{error || "Reading power plans…"}</p>}
            {power && !available && !owned && (
              <p>
                This PC does not offer this plan. You can review alternatives in
                Power plan settings.
              </p>
            )}
            {power?.active === high && !owned && (
              <p>
                Already active in Windows. This app has made no power-plan
                change.
              </p>
            )}
            {power?.recoverable && (
              <p>
                There is an unfinished or externally changed power-plan action.
                Restore the saved plan before enabling again.
              </p>
            )}
          </div>
          <div className="windows-feature-actions">
            <button
              className="native-toggle"
              role="switch"
              aria-label="High Performance power plan"
              aria-checked={!!power?.enabled}
              disabled={
                busy ||
                !power ||
                (!owned && (!available || power.active === high))
              }
              onClick={changePower}
            >
              {power?.recoverable
                ? "Recover original"
                : power?.enabled
                  ? "Restore original"
                  : "Enable"}
            </button>
            <button
              className="windows-refresh"
              disabled={busy}
              onClick={reload}
            >
              <RotateCcw size={13} /> Refresh status
            </button>
          </div>
        </article>
        <article className="windows-feature windows-report">
          <Activity size={20} />
          <div>
            <small>READ-ONLY · LOCAL</small>
            <h3>System snapshot</h3>
            <p>
              See Windows build, CPU, memory, GPU driver and free disk space in
              the results popup. Nothing is changed or uploaded.
            </p>
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await runOperation(
                  "Windows system snapshot",
                  "windows-system-report",
                  {},
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Generate report
          </button>
        </article>
      </div>
      <div className="windows-tools-heading">
        <div>
          <Monitor size={18} />
          <h3>Windows toolbox</h3>
          <span>{tools.length} tools</span>
        </div>
        <input
          aria-label="Find Windows tool"
          placeholder="Find a Windows tool…"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <p className="windows-tools-intro">
        Open the right Windows panel, then choose your settings there. Opening a
        tool does not apply a tweak. Availability depends on your Windows
        version.
      </p>
      <div className="windows-categories" aria-label="Windows tool categories">
        {categories.map((c) => (
          <button
            key={c}
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="windows-tool-notice" role="status">
        {notice}
      </p>
      <div className="windows-tools-grid">
        {visible.map((t) => (
          <button
            className="windows-tool"
            key={t.id}
            onClick={() => open(t.id)}
            data-tool={t.id}
          >
            <Cpu size={17} />
            <span>
              <strong>{t.title}</strong>
              <span>{t.description}</span>
              <small>
                Open Windows <ExternalLink size={11} />
              </small>
            </span>
          </button>
        ))}
      </div>
      {!visible.length && (
        <p className="windows-tools-intro">
          No tools match. Try a different search or category.
        </p>
      )}
    </section>
  );
}
