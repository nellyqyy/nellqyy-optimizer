import { GameScripts } from "./GameScripts";
import { useEffect, useRef, useState } from "react";
import {
  FolderOpen,
  RotateCcw,
  ExternalLink,
  Check,
  ShieldCheck,
} from "lucide-react";
import { desktop, runOperation } from "../../lib/desktop";
import { WindowsToolbox } from "./WindowsToolbox";
import { OptimizationPanel } from "../OptimizationPanel";
export function useGameFile(game: string) {
  const [data, setData] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [values, setValues] = useState<Record<string, string>>({});
  const request = useRef(0);
  async function reload(select = false) {
    const seq = ++request.current;
    setLoading(true);
    try {
      const r = await desktop(
        select ? "game-config-select" : "game-config-read",
        { game },
      );
      if (seq === request.current && !r.canceled) {
        setData(r);
        setValues({});
      }
    } catch (e) {
      if (seq === request.current) setError(String(e));
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
    const refresh = () => void reload();
    window.addEventListener("nellqyy-state-changed", refresh);
    return () => {
      request.current++;
      window.removeEventListener("nellqyy-state-changed", refresh);
    };
  }, [game]);
  async function apply(item: any) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await runOperation(
        (item.enabled || item.recoverable ? "Restore " : "Apply ") + item.title,
        "game-config-toggle",
        {
          game,
          id: item.id,
          enabled: !(item.enabled || item.recoverable),
          value: values[item.id] ?? String(item.default),
          expectedHash: data.hash,
          file: data.file,
        },
      );
      if (!r.success) setError(r.error || "Could not apply this change.");
      await reload();
    } finally {
      setBusy(false);
    }
  }
  return {
    game,
    data,
    busy,
    loading,
    error,
    setError,
    values,
    setValues,
    reload,
    apply,
    items: data?.items || [],
    applied: (data?.items || []).filter((i: any) => i.enabled).length,
  };
}
export type GameFile = ReturnType<typeof useGameFile>;
export function ProfileBar({ file }: { file: GameFile }) {
  return (
    <section className="native-profile">
      <FolderOpen size={21} />
      <div>
        <strong>
          {file.loading
            ? "Reading your profile…"
            : file.data?.file
              ? "Game profile connected"
              : "Connect your game profile"}
        </strong>
        <p>
          {file.data?.file?.split(/[\\/]/).slice(-2).join(" / ") ||
            "Choose the file from the installation you actually play."}
        </p>
        {file.data?.file && (
          <details>
            <summary>File location</summary>
            <code>{file.data.file}</code>
          </details>
        )}
      </div>
      <button
        disabled={file.busy || file.loading}
        onClick={() => file.reload(true)}
      >
        Choose file
      </button>
      <button
        aria-label="Reload game profile"
        disabled={file.busy || file.loading}
        onClick={() => file.reload()}
      >
        <RotateCcw size={15} />
      </button>
    </section>
  );
}
export function FileNotices({ file }: { file: GameFile }) {
  return (
    <>
      {(file.error || file.data?.error) && (
        <p className="native-notice" role="alert">
          {file.error || file.data?.error}
        </p>
      )}
      {file.data?.legacyMinecraft && (
        <p className="native-notice">
          Restore the earlier Minecraft editor backup first.{" "}
          <button
            onClick={async () => {
              await runOperation(
                "Restore earlier Minecraft edit",
                "minecraft-restore",
                {},
              );
              await file.reload();
            }}
          >
            Restore earlier edit
          </button>
        </p>
      )}
    </>
  );
}
export function SettingControl({
  item,
  file,
  variant = "tile",
}: {
  item: any;
  file: GameFile;
  variant?: "tile" | "row" | "strip";
}) {
  const on = !!item.enabled,
    recover = !!item.recoverable,
    target = on
      ? String(item.current)
      : (file.values[item.id] ?? String(item.default));
  const prerequisite =
    file.game === "warthunder" &&
    item.section !== "launcher" &&
    !file.data?.custom &&
    item.id !== "custom-mode" &&
    !on &&
    !recover;
  const blocked =
    file.busy ||
    file.loading ||
    !item.available ||
    file.data?.legacyMinecraft ||
    item.status === "conflict" ||
    prerequisite;
  const label = (value: any) =>
    item.options?.find(
      (o: any) => String(o.value).toLowerCase() === String(value).toLowerCase(),
    )?.label || String(value ?? "—");
  return (
    <article
      className={`native-control control-${variant} ${on ? "applied" : ""}`}
      data-setting={item.id}
    >
      <div className="control-copy">
        <small>{item.category}</small>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <details>
          <summary>Effect & restore</summary>
          <p>{item.tradeoff}</p>
          <code>
            {item.section ? item.section + " / " : ""}
            {item.key}
          </code>
        </details>
        {!item.available && <p className="control-warning">{item.reason}</p>}
        {item.status === "conflict" && (
          <p className="control-warning">
            Changed outside the app. Review the backup before editing.
          </p>
        )}
      </div>
      <div className="control-current">
        <small>IN YOUR FILE</small>
        <strong>{label(item.current)}</strong>
      </div>
      <div className="control-target">
        <label htmlFor={"value-" + item.id}>Apply value</label>
        {item.kind === "range" ? (
          <div>
            <input
              id={"value-" + item.id}
              aria-label={item.title + " value"}
              disabled={blocked || on || recover}
              type="range"
              min={item.min}
              max={item.max}
              step="1"
              value={target}
              onChange={(e) =>
                file.setValues((v) => ({ ...v, [item.id]: e.target.value }))
              }
            />
            <output>{target}</output>
          </div>
        ) : (
          <select
            id={"value-" + item.id}
            aria-label={item.title + " value"}
            disabled={blocked || on || recover}
            value={target}
            onChange={(e) =>
              file.setValues((v) => ({ ...v, [item.id]: e.target.value }))
            }
          >
            {item.options.map((o: any) => (
              <option key={o.value} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <button
        className="native-toggle"
        role="switch"
        aria-label={item.title}
        aria-checked={on}
        disabled={blocked}
        onClick={() => file.apply(item)}
      >
        <span>{on ? <Check size={13} /> : null}</span>
        {recover
          ? "Recover"
          : on
            ? "Restore"
            : prerequisite
              ? "Set Custom first"
              : "Enable"}
      </button>
    </article>
  );
}
export function BackupFooter({ file }: { file: GameFile }) {
  return (
    <footer className="native-footer">
      <ShieldCheck size={15} />
      <p>
        Starts off. Enable writes and verifies your choice; Restore puts its
        original value back. Close the game before file changes.
      </p>
      <button
        onClick={() =>
          desktop("open-backups").catch((e) => file.setError(String(e)))
        }
      >
        Backups <ExternalLink size={13} />
      </button>
    </footer>
  );
}
export function SharedSystem({ game }: { game: string }) {
  return (
    <div className="shared-system">
      <h2>Windows & session tools</h2>
      <p>
        These affect Windows or currently running applications. They are shared
        across game pages.
      </p>
      <GameScripts game={game} />
      <WindowsToolbox />
      <OptimizationPanel game={game} title="Optional system actions" />
    </div>
  );
}
