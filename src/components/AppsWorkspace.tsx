import extra from "../../shared/studio-apps.json";
import { usePreferences } from "../lib/preferences";
import { useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  FolderOpen,
  ShieldCheck,
  ArrowUpRight,
  Monitor,
  HardDrive,
  ChevronRight,
} from "lucide-react";
import apps from "../../shared/apps.json";
import { desktop, runOperation } from "../lib/desktop";
import { WorkspaceBack } from "./WorkspaceBack";
export function AppsWorkspace({ onBack }: { onBack: () => void }) {
  const [selected, setSelected] = useState("aftereffects"),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState<any[]>([]),
    [controls, setControls] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const request = useRef(0),
    app = apps.find((a) => a.id === selected)!,
    state = status.find((a) => a.id === selected);
  async function refresh() {
    const n = ++request.current;
    setLoading(true);
    try {
      const [s, c] = await Promise.all([
        desktop("apps-status"),
        desktop("apps-controls", { id: selected }),
      ]);
      if (n !== request.current) return;
      setStatus(s.apps);
      setControls(c);
      setError("");
    } catch (e) {
      if (n === request.current) {
        setControls(null);
        setError(String(e));
      }
    } finally {
      if (n === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    setControls(null);
    void refresh();
    return () => {
      request.current++;
    };
  }, [selected]);
  async function run(title: string, channel: string, payload: any) {
    setBusy(true);
    try {
      await runOperation(app.name + " — " + title, channel, {
        id: app.id,
        ...payload,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  async function choose() {
    setBusy(true);
    try {
      const r = await desktop("apps-executable", { id: app.id });
      if (!r.canceled) setControls(r);
      setError("");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const prefs = usePreferences();
  const profile = extra.find((a) => a.id === app.id);
  const icon = (id: string) =>
    import.meta.env.BASE_URL +
    (extra.some((x) => x.id === id)
      ? "studio/" + id + ".webp"
      : "app-art/" + id + "." + (id === "capcut" ? "ico" : "svg"));
  const disabled = busy || loading,
    g = controls?.gpu;
  const cacheText =
    app.id === "aftereffects" || app.id === "premiere"
      ? "Rebuild Adobe’s shared conformed-audio and media-cache database. Close After Effects, Premiere and Media Encoder first. Existing projects and source footage stay in place; media is reconformed when next opened."
      : app.id === "capcut"
        ? "Reset detected GPU and code caches used by the desktop interface. Drafts, downloaded effects, source media and the media Cache folder are excluded."
        : app.id === "spotify"
          ? "Reset detected browser-interface caches. Your music Storage folder, offline downloads and account data are excluded."
          : "Reset renderer disk caches without removing cookies, passwords, account storage or browsing history.";
  return (
    <main className="apps-workspace apps-v151">
      <header>
        <WorkspaceBack onBack={onBack} />
        <span>APPS / OPTIMIZATION</span>
        <span className="apps-local">
          <ShieldCheck size={14} /> Local scripts
        </span>
      </header>
      <div className="apps-intro">
        <p>YOUR WORKSPACE</p>
        <h1>App optimizations</h1>
        <p>Choose an app. Apply a change. Restore it whenever you want.</p>
      </div>
      <div className="apps-shell">
        <aside>
          <label>
            <Search size={15} />
            <input
              aria-label="Find an app"
              placeholder="Find an app…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {!apps.some((a) =>
            a.name.toLowerCase().includes(search.toLowerCase()),
          ) && <p role="status">No matching apps.</p>}
          {["Create", "Develop", "Media", "Office", "Connect", "Browse"]
            .filter((cat) =>
              apps.some(
                (a) =>
                  a.category === cat &&
                  a.name.toLowerCase().includes(search.toLowerCase()),
              ),
            )
            .map((cat) => (
              <section key={cat}>
                <h2>{cat}</h2>
                {apps
                  .filter(
                    (a) =>
                      a.category === cat &&
                      a.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((a) => (
                    <button
                      key={a.id}
                      disabled={busy}
                      aria-pressed={a.id === selected}
                      onClick={() => setSelected(a.id)}
                    >
                      <img src={icon(a.id)} alt="" />
                      <span>{a.name}</span>
                      <ChevronRight size={13} />
                    </button>
                  ))}
              </section>
            ))}
        </aside>
        <div
          className={"apps-detail studio-app cat-" + app.category.toLowerCase()}
          style={{ "--accent": app.color } as any}
        >
          <div className="apps-title">
            <div className="app-icon-tile">
              <img src={icon(app.id)} alt={`${app.name} icon`} />
            </div>
            <div>
              <p>{app.category}</p>
              <h2>{app.name}</h2>
              <span>
                {profile
                  ? profile.title
                  : controls?.creator
                    ? "Graphics preference & cache repair"
                    : app.id === "chrome" || app.id === "brave"
                      ? "Memory, background activity & cache repair"
                      : "Startup & cache repair"}
              </span>
            </div>
            <button
              className="app-refresh"
              aria-label="Refresh app status"
              disabled={disabled}
              onClick={refresh}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          {loading && <p role="status">Checking saved settings…</p>}
          <div className="app-action-list">
            {controls?.creator && (
              <article className="app-action">
                <div className="app-action-heading">
                  <Monitor size={19} />
                  <h3>High-performance GPU</h3>
                  <span>
                    {g?.enabled
                      ? "APPLIED"
                      : g?.recoverable
                        ? "RECOVER"
                        : g?.alreadyHigh
                          ? "ALREADY SET"
                          : "OFF"}
                  </span>
                </div>
                <p>
                  Ask Windows to use the high-performance GPU for {app.name}.
                  Useful on PCs with integrated and dedicated graphics. Restart
                  the app after applying; this does not change its project
                  renderer or export settings.
                </p>
                <div className="app-exe">
                  <code>
                    {controls.file || "Choose the installed app once."}
                  </code>
                  <button
                    disabled={
                      disabled ||
                      !!controls?.session ||
                      g?.enabled ||
                      g?.recoverable
                    }
                    onClick={choose}
                  >
                    <FolderOpen size={14} />{" "}
                    {controls.file ? "Change" : "Select app"}
                  </button>
                </div>
                <div className="app-action-footer">
                  <small>Saved original graphics preference</small>
                  <button
                    disabled={
                      disabled ||
                      !controls.file ||
                      (g?.alreadyHigh && !g?.enabled && !g?.recoverable)
                    }
                    onClick={() =>
                      run(
                        g?.enabled || g?.recoverable
                          ? "Restore GPU preference"
                          : "Set GPU preference",
                        "apps-gpu",
                        {
                          file: controls.file,
                          enabled: !(g?.enabled || g?.recoverable),
                        },
                      )
                    }
                  >
                    {g?.enabled || g?.recoverable ? "Restore" : "Apply"}
                    <ChevronRight size={14} />
                  </button>
                </div>
              </article>
            )}
            {controls?.items?.map((item: any) => (
              <article className="app-action" key={item.id}>
                <div className="app-action-heading">
                  <Monitor size={19} />
                  <h3>{item.title}</h3>
                  <span>
                    {item.enabled
                      ? "APPLIED"
                      : item.recoverable
                        ? "RECOVER"
                        : item.alreadySet
                          ? "ALREADY SET"
                          : "OFF"}
                  </span>
                </div>
                <p>{item.detail}</p>
                {item.reason && (
                  <p className="app-unavailable">{item.reason}</p>
                )}
                <div className="app-action-footer">
                  <small>Original value saved · reversible</small>
                  <button
                    disabled={
                      disabled ||
                      !item.available ||
                      (item.alreadySet && !item.enabled && !item.recoverable)
                    }
                    onClick={() =>
                      run(item.title, "apps-setting", {
                        setting: item.id,
                        enabled: !(item.enabled || item.recoverable),
                      })
                    }
                  >
                    {item.enabled || item.recoverable ? "Restore" : "Apply"}
                    <ChevronRight size={14} />
                  </button>
                </div>
              </article>
            ))}
            {profile && (
              <>
                <article className="app-action">
                  <div className="app-action-heading">
                    <Monitor size={19} />
                    <h3>Running app priority</h3>
                    <span>{controls?.session || "OFF"}</span>
                  </div>
                  <p>
                    {["Create", "Media"].includes(profile.category)
                      ? "Give the running editor or player more CPU time during contention, or let other work take priority."
                      : "Let the app yield CPU time while gaming, or give the running app a larger share during contention."}{" "}
                    Restore returns each original process to its previous
                    priority.
                  </p>
                  <div className="studio-actions">
                    {controls?.session ? (
                      <button
                        disabled={disabled}
                        onClick={() =>
                          run("Restore app session", "studio-app-session", {
                            restore: true,
                          })
                        }
                      >
                        Restore session
                      </button>
                    ) : (
                      <>
                        {["BelowNormal", "AboveNormal"].map((level) => (
                          <button
                            disabled={disabled || !controls?.file}
                            key={level}
                            onClick={() =>
                              run(
                                "Set " + level + " CPU priority",
                                "studio-app-session",
                                { file: controls.file, level },
                              )
                            }
                          >
                            {level === "BelowNormal"
                              ? "Yield to other apps"
                              : "Prefer this app"}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </article>
                {!["gpu", "policy"].includes(profile.args) && (
                  <article className="app-action studio-preset">
                    <small className="eyebrow">OPTIONAL STARTUP SHORTCUT</small>
                    <h3>{profile.title}</h3>
                    <p>
                      {profile.detail} Quit existing instances before using the
                      shortcut.
                    </p>
                    {prefs.studioShowArgs && <code>{profile.args}</code>}
                    <div className="studio-actions">
                      <button
                        disabled={disabled || !controls?.file}
                        onClick={() =>
                          run("Create launch shortcut", "studio-app-shortcut", {
                            file: controls.file,
                          })
                        }
                      >
                        Create &amp; show shortcut
                      </button>
                      <button
                        disabled={disabled || !controls?.file}
                        onClick={() =>
                          run("Remove launch shortcut", "studio-app-shortcut", {
                            file: controls.file,
                            remove: true,
                          })
                        }
                      >
                        Remove shortcut
                      </button>
                    </div>
                  </article>
                )}
              </>
            )}
            {!profile && (
              <article className="app-action">
                <div className="app-action-heading">
                  <HardDrive size={19} />
                  <h3>
                    {["aftereffects", "premiere"].includes(app.id)
                      ? "Rebuild Adobe media caches"
                      : "Rebuild interface caches"}
                  </h3>
                  <span>
                    {state?.recoverable ? "BACKUP SAVED" : "ON DEMAND"}
                  </span>
                </div>
                <p>{cacheText}</p>
                <p className="app-cache-note">
                  Caches are moved to a recovery backup, not permanently
                  deleted. Rebuilding may make the next launch slower. Close the
                  app before running.
                </p>
                {state?.paths?.length > 0 ? (
                  <details>
                    <summary>
                      {state.paths.length} cache folders detected
                    </summary>
                    {state.paths.map((p: string) => (
                      <code key={p}>{p}</code>
                    ))}
                  </details>
                ) : (
                  <p className="app-unavailable">
                    No supported cache folders detected for this installation.
                  </p>
                )}
                <div className="app-action-footer">
                  <small>Projects and sign-in data excluded</small>
                  <div>
                    <button
                      disabled={disabled || !state?.recoverable}
                      onClick={() =>
                        run("Restore caches", "apps-cache", {
                          action: "restore",
                        })
                      }
                    >
                      Restore
                    </button>
                    <button
                      disabled={
                        disabled || !state?.canReset || state?.recoverable
                      }
                      onClick={() =>
                        run("Rebuild caches", "apps-cache", { action: "reset" })
                      }
                    >
                      Run script
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            )}
          </div>
          <footer className="apps-bottom">
            <button
              disabled={busy}
              onClick={() =>
                desktop("open-backups").catch((e) => setError(String(e)))
              }
            >
              <FolderOpen size={15} /> Backups
            </button>
            <button
              onClick={() =>
                desktop("apps-support", { id: app.id }).catch((e) =>
                  setError(String(e)),
                )
              }
            >
              Official support
              <ArrowUpRight size={14} />
            </button>
            <span>Nothing runs until you apply it.</span>
          </footer>
          {(error || state?.error) && (
            <p className="app-unavailable" role="alert">
              {error || state.error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
