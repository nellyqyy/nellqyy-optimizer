import { BackgroundSettings } from "./LibraryBackground";
import { AccountSettings, BackupSettings } from "./AccountSettings";
import { PolicyContent } from "./PolicyContent";
import { useEffect, useRef, useState } from "react";
import {
  Settings,
  X,
  Power,
  UserRound,
  Palette,
  Download,
  LayoutTemplate,
  Check,
  RotateCcw,
  Search,
  Shield,
} from "lucide-react";
import { desktop, subscribe } from "../lib/desktop";
import { applyPreferences } from "../lib/preferences";
import {
  APPEARANCE_DEFAULTS,
  normalizeSettings,
  themeStyle,
} from "../../shared/preferences.js";
import appearance from "../../shared/appearance.json";
import brand from "../../shared/brand.json";
const fields: Record<string, string[][]> = {
  Workspace: [
    [
      "studioNotes",
      "FPS comparison notebook",
      "Show your before/after measurements on the new game pages.",
    ],
    [
      "studioArt",
      "Game scene banners",
      "Use a scene from the game as the workspace masthead.",
    ],
    [
      "studioShowArgs",
      "Show launch arguments",
      "Display the exact startup switches for app shortcuts and game launch modes.",
    ],
    [
      "studioNewFirst",
      "New games first",
      "Show this release\u2019s additions first when using the default library order.",
    ],
    [
      "studioSticky",
      "Keep workspace tabs visible",
      "Keep game workspace tabs at the top while scrolling.",
    ],
    [
      "studioStrongFocus",
      "Clear keyboard focus",
      "Draw a high-contrast outline around the active keyboard control.",
    ],
    [
      "studioLargeLabels",
      "Larger workspace text",
      "Increase description and control text size in the new workspaces and app pages.",
    ],
    [
      "studioDenseApps",
      "Compact app directory",
      "Show shorter rows in the app selector.",
    ],
    [
      "studioShowShortcuts",
      "Show library shortcuts",
      "Show the Competitive Mode, Community and Settings shortcut strip.",
    ],
    [
      "studioShowSceneText",
      "Show comparison scenes",
      "Show the suggested test scene in the game header.",
    ],
  ],
  Privacy: [
    [
      "hideAccountName",
      "Hide account details",
      "Replace your name and avatar with Member in the library.",
    ],
    [
      "rememberFeedbackDraft",
      "Keep feedback drafts",
      "Save unfinished reports on this PC. Off by default. Turning this off clears saved drafts.",
    ],
  ],
  Session: [
    [
      "enableShortcuts",
      "Library keyboard shortcuts",
      "Use / to search, G for grid and L for list.",
    ],
    [
      "autoLogin",
      "Auto log in",
      "Restore your saved login on launch, after checking Discord.",
    ],
    [
      "startup",
      "Start with Windows",
      "Launch the installed app with administrator access.",
    ],
    [
      "minimizeToTray",
      "Minimize to system tray",
      "Minimize or close to hide beside the Windows clock.",
    ],
    [
      "startInTray",
      "Start in the tray",
      "Only Windows startup launches begin in the tray; manual launches show the window. Requires system tray above.",
    ],
    [
      "confirmLogout",
      "Confirm sign out",
      "Ask before removing your saved Discord login.",
    ],
    [
      "showSessionTimer",
      "Show session timer",
      "Display time spent in this app session beside your account.",
    ],
    [
      "rememberLastGame",
      "Remember last game",
      "Keep a shortcut to the last game you opened. Turning this off clears it.",
    ],
    [
      "skipGameIntro",
      "Skip game introduction",
      "Go straight from the library to your game dashboard.",
    ],
    [
      "richPresence",
      "Discord activity",
      "Share optimizer activity with Discord desktop.",
    ],
  ],
  Layout: [
    [
      "showGameDescriptions",
      "Game descriptions",
      "Show each game’s short description below its title.",
    ],
    [
      "showWelcome",
      "Welcome panel",
      "Show the welcome and continue-playing panel. Hidden in Focus layout.",
    ],
    [
      "showQuickAccess",
      "Quick access row",
      "Show pinned games and your most recent game above the library.",
    ],
    [
      "compactCards",
      "Compact artwork",
      "Shorten card artwork to fit more games on screen.",
    ],
    [
      "rememberView",
      "Remember grid/list choice",
      "Restore your library view between sessions.",
    ],
  ],
  Appearance: [
    [
      "reducedMotion",
      "Reduce animations",
      "Turn off decorative movement and smooth scrolling.",
    ],
  ],
  Updates: [
    [
      "autoDownloadUpdates",
      "Download updates automatically",
      "Download available releases after a check. Turning off waits for your Download button; an in-progress download continues.",
    ],
    [
      "autoCheckUpdates",
      "Automatic update checks",
      "Check at startup and every four hours. Restart to install only when you choose.",
    ],
    [
      "confirmChanges",
      "Confirm before changes",
      "Review an extra confirmation before running an optimization.",
    ],
  ],
};
const tabs = [
  { id: "Workspace", icon: LayoutTemplate, detail: "Library & workspaces" },
  { id: "Account", icon: UserRound, detail: "Identity & access" },
  { id: "Backups", icon: RotateCcw, detail: "Restore & recovery" },
  { id: "Privacy", icon: Shield, detail: "Your data & choices" },
  { id: "Session", icon: UserRound, detail: "Login & behaviour" },
  { id: "Appearance", icon: Palette, detail: "Colour & typography" },
  { id: "Layout", icon: LayoutTemplate, detail: "Your library" },
  { id: "Updates", icon: Download, detail: "Updates & changes" },
];
export function AppSettings({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDialogElement>(null),
    [tab, setTab] = useState("Workspace"),
    [query, setQuery] = useState(""),
    [prefs, setPrefs] = useState<any>(null),
    [draft, setDraft] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(""),
    [startupAvailable, setStartupAvailable] = useState(false),
    [rpc, setRpc] = useState<any>(null);
  useEffect(() => {
    if (!open) {
      ref.current?.close();
      return;
    }
    ref.current?.showModal();
    let live = true;
    setError("");
    setSaved("");
    desktop("settings-get")
      .then((r) => {
        if (live) {
          const p = normalizeSettings(r.settings);
          setPrefs(p);
          setDraft(p);
          setStartupAvailable(r.startupAvailable);
        }
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    const refresh = () =>
      desktop("presence-status")
        .then((r) => {
          if (live) setRpc(r);
        })
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [open]);
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [tab, open]);
  async function save(patch: Record<string, unknown>, message = "Saved") {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const value = normalizeSettings(await desktop("settings-set", patch));
      setPrefs(value);
      applyPreferences(value);
      setSaved(message);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const draftStyle = draft ? themeStyle({ ...draft, fullTheme: "custom" }) : {};
  const customPatch = draft
    ? {
        fullTheme: "custom",
        customMode: draft.customMode,
        customColor: draft.customColor,
        customColorEnd: draft.customColorEnd,
        gradientAngle: draft.gradientAngle,
      }
    : {};
  const customDirty =
    prefs &&
    draft &&
    Object.entries(customPatch).some(([k, v]) => prefs[k] !== v);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="settings-title"
      className="app-dialog settings-dialog settings-v150"
    >
      <header className="dialog-header">
        <div>
          <p className="eyebrow">YOUR WORKSPACE · v{brand.version}</p>
          <h2 id="settings-title">
            <Settings size={21} />
            Settings
          </h2>
        </div>
        <button autoFocus onClick={onClose} aria-label="Close settings">
          <X size={20} />
        </button>
      </header>
      <div className="settings-search">
        <Search size={16} />
        <input
          aria-label="Find a setting"
          placeholder="Find a setting: tray, updates, privacy…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            aria-label="Clear settings search"
            onClick={() => setQuery("")}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="settings-shell">
        <nav aria-label="Settings sections" className="settings-nav">
          {tabs.map(({ id, icon: Icon, detail }) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              <Icon size={18} />
              <span>
                {id}
                <small>{detail}</small>
              </span>
            </button>
          ))}
          <p>Preferences stay on this Windows account.</p>
        </nav>
        <div className="settings-content" ref={contentRef}>
          <div className="settings-section-heading">
            <div>
              <p className="eyebrow">
                {tabs.find((t) => t.id === tab)?.detail}
              </p>
              <h3>{tab}</h3>
            </div>
            <span role="status" className="save-status">
              {busy
                ? "Saving…"
                : saved && (
                    <>
                      <Check size={13} />
                      {saved}
                    </>
                  )}
            </span>
          </div>
          {error && (
            <p role="alert" className="settings-error">
              {error}
            </p>
          )}
          {!prefs ? (
            <p>Loading preferences…</p>
          ) : (
            <>
              {query.trim() && (
                <div className="setting-search-results">
                  <h4>Matching settings</h4>
                  {Object.entries(fields)
                    .flatMap(([section, items]) =>
                      items.map((item) => ({ section, item })),
                    )
                    .filter(({ item }) =>
                      item
                        .join(" ")
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                    )
                    .map(({ section, item: [key, title, description] }) => (
                      <div className="preference-row" key={key}>
                        <div>
                          <small>{section}</small>
                          <h4>{title}</h4>
                          <p>{description}</p>
                        </div>
                        <button
                          role="switch"
                          aria-label={title}
                          aria-checked={!!prefs[key]}
                          disabled={
                            busy ||
                            (key === "startup" && !startupAvailable) ||
                            (key === "startInTray" && !prefs.minimizeToTray)
                          }
                          onClick={() => save({ [key]: !prefs[key] })}
                          className="preference-toggle"
                        >
                          <span />
                        </button>
                      </div>
                    ))}
                  <p className="search-hint">
                    Colour, font and style presets are in Appearance. Clear
                    search to browse all controls.
                  </p>
                </div>
              )}
              <div hidden={!!query.trim()}>
                {tab === "Account" && <AccountSettings />}
                {tab === "Backups" && <BackupSettings />}
                {tab === "Privacy" && <PolicyContent type="privacy" compact />}

                {tab === "Appearance" && (
                  <>
                    <BackgroundSettings prefs={prefs} save={save} busy={busy} />
                    <section className="preference-group">
                      <h4>Main-menu accent</h4>
                      <p>Buttons, icons and selection highlights.</p>
                      <div className="theme-swatches">
                        {appearance.themes.map((t) => (
                          <button
                            key={t.id}
                            aria-label={t.name + " accent"}
                            aria-pressed={prefs.menuTheme === t.id}
                            disabled={busy}
                            onClick={() => save({ menuTheme: t.id })}
                          >
                            <i style={{ background: t.color }} />
                            {t.name}
                          </button>
                        ))}
                      </div>
                    </section>
                    <section className="preference-group">
                      <h4>Full colour</h4>
                      <p>
                        Change the whole library: background, panels and game
                        cards.
                      </p>
                      <div className="background-swatches">
                        {appearance.backgrounds.map((t) => (
                          <button
                            key={t.id}
                            aria-label={t.name + " full colour"}
                            aria-pressed={prefs.fullTheme === t.id}
                            disabled={busy}
                            onClick={() => save({ fullTheme: t.id })}
                          >
                            <i
                              style={{
                                background: `linear-gradient(${t.angle}deg,${t.from},${t.to})`,
                              }}
                            >
                              <span />
                              <span />
                              <span />
                            </i>
                            <span>
                              {t.name}
                              {prefs.fullTheme === t.id && <Check size={13} />}
                            </span>
                          </button>
                        ))}
                      </div>
                      <details
                        className="custom-theme-editor"
                        open={prefs.fullTheme === "custom" || undefined}
                      >
                        <summary>
                          Create your own <span>Solid or gradient</span>
                        </summary>
                        <div className="custom-theme-body">
                          <div
                            className="theme-preview"
                            style={{
                              background: draftStyle["--library-background"],
                              fontFamily: appearance.fonts.find(
                                (f) => f.id === prefs.menuFont,
                              )?.family,
                            }}
                          >
                            <div>
                              <small>LIBRARY PREVIEW</small>
                              <strong>Your games. Your colours.</strong>
                              <div className="preview-cards">
                                <span />
                                <span />
                                <span />
                              </div>
                            </div>
                          </div>
                          <div className="custom-controls">
                            <label>
                              Fill
                              <select
                                aria-label="Theme fill"
                                disabled={busy}
                                value={draft.customMode}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    customMode: e.target.value,
                                  })
                                }
                              >
                                <option value="solid">Solid colour</option>
                                <option value="gradient">Gradient</option>
                              </select>
                            </label>
                            <label>
                              First colour
                              <div className="colour-input">
                                <input
                                  aria-label="First colour"
                                  disabled={busy}
                                  type="color"
                                  value={draft.customColor}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      customColor: e.target.value,
                                    })
                                  }
                                />
                                <span>{draft.customColor}</span>
                              </div>
                            </label>
                            {draft.customMode === "gradient" && (
                              <>
                                <label>
                                  Second colour
                                  <div className="colour-input">
                                    <input
                                      aria-label="Second colour"
                                      disabled={busy}
                                      type="color"
                                      value={draft.customColorEnd}
                                      onChange={(e) =>
                                        setDraft({
                                          ...draft,
                                          customColorEnd: e.target.value,
                                        })
                                      }
                                    />
                                    <span>{draft.customColorEnd}</span>
                                  </div>
                                </label>
                                <label>
                                  Direction · {draft.gradientAngle}°
                                  <input
                                    aria-label="Gradient direction"
                                    type="range"
                                    min="0"
                                    max="360"
                                    step="15"
                                    disabled={busy}
                                    value={draft.gradientAngle}
                                    onChange={(e) =>
                                      setDraft({
                                        ...draft,
                                        gradientAngle: Number(e.target.value),
                                      })
                                    }
                                  />
                                </label>
                              </>
                            )}
                          </div>
                          <div className="custom-theme-actions">
                            <p>
                              Preview first, then apply. Dark card surfaces keep
                              text readable.
                            </p>
                            <button
                              className="ui-button"
                              disabled={busy || !customDirty}
                              onClick={() =>
                                save(customPatch, "Custom theme saved")
                              }
                            >
                              Apply custom theme
                            </button>
                          </div>
                        </div>
                      </details>
                    </section>
                    <section className="preference-group">
                      <h4>Interface design</h4>
                      <p>
                        Style the library without changing individual game
                        dashboards.
                      </p>
                      <div className="design-options">
                        {[
                          [
                            "menuDesign",
                            "Surface style",
                            ["soft", "flat", "outline", "glass"],
                          ],
                          [
                            "menuTexture",
                            "Background texture",
                            ["none", "grid", "dots", "lines"],
                          ],
                          [
                            "cardCorners",
                            "Card corners",
                            ["rounded", "square"],
                          ],
                          [
                            "menuWidth",
                            "Content width",
                            ["wide", "balanced", "narrow"],
                          ],
                        ].map(([key, label, options]: any) => (
                          <label key={key}>
                            {label}
                            <select
                              aria-label={label}
                              value={prefs[key]}
                              disabled={busy}
                              onChange={(e) => save({ [key]: e.target.value })}
                            >
                              {options.map((v: string) => (
                                <option key={v}>{v}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </div>
                    </section>
                    <section className="preference-group">
                      <h4>Library font</h4>
                      <p>
                        Uses fonts installed on your PC. Each game keeps its own
                        interface style.
                      </p>
                      <div className="font-choices">
                        {appearance.fonts.map((f) => (
                          <button
                            key={f.id}
                            style={{ fontFamily: f.family }}
                            aria-label={f.name + " font"}
                            aria-pressed={prefs.menuFont === f.id}
                            disabled={busy}
                            onClick={() => save({ menuFont: f.id })}
                          >
                            <strong>Aa</strong>
                            {f.name}
                          </button>
                        ))}
                      </div>
                    </section>
                  </>
                )}
                {tab === "Layout" && (
                  <section className="preference-group">
                    <h4>Main-menu layout</h4>
                    <p>
                      Seven ways to arrange your library. List view is available
                      in every layout.
                    </p>
                    <div className="layout-choices">
                      {appearance.layouts.map((l) => (
                        <button
                          key={l.id}
                          aria-label={l.name + " layout"}
                          aria-pressed={prefs.menuLayout === l.id}
                          disabled={busy}
                          onClick={() => save({ menuLayout: l.id })}
                        >
                          <span
                            className={"layout-mini layout-mini-" + l.id}
                            aria-hidden="true"
                          >
                            <i />
                            <b />
                            <b />
                            <b />
                          </span>
                          <strong>{l.name}</strong>
                          <small>{l.description}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <div className="preference-rows">
                  {(fields[tab] || []).map(([key, title, description]) => (
                    <div key={key} className="preference-row">
                      <div>
                        <h4>{title}</h4>
                        <p>{description}</p>
                        {key === "startup" && !startupAvailable && (
                          <p className="text-amber-300">
                            Available in the installed Windows app.
                          </p>
                        )}
                      </div>
                      <button
                        role="switch"
                        aria-label={title}
                        aria-checked={!!prefs[key]}
                        disabled={
                          busy ||
                          (key === "startup" && !startupAvailable) ||
                          (key === "startInTray" && !prefs.minimizeToTray)
                        }
                        onClick={() => save({ [key]: !prefs[key] })}
                        className="preference-toggle"
                      >
                        <span />
                      </button>
                    </div>
                  ))}
                </div>
                {tab === "Session" && (
                  <section className="rpc-panel">
                    <div>
                      <h4>Discord activity</h4>
                      <button
                        disabled={!prefs.richPresence || busy}
                        onClick={() =>
                          desktop("presence-reconnect")
                            .then(setRpc)
                            .catch((e) => setError(String(e)))
                        }
                      >
                        Reconnect
                      </button>
                    </div>
                    <p role="status">{rpc?.status || "Checking…"}</p>
                    <small>{rpc?.detail}</small>
                    <p className="session-note">
                      Auto login still checks your Discord access. Signing out
                      removes the saved login from this PC.
                    </p>
                  </section>
                )}
                {tab === "Updates" && (
                  <div className="mt-5">
                    <UpdatePanel />
                  </div>
                )}
                {["Appearance", "Layout"].includes(tab) && (
                  <button
                    className="reset-appearance"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await save(
                          { ...APPEARANCE_DEFAULTS },
                          "Appearance reset",
                        )
                      )
                        setDraft({ ...prefs, ...APPEARANCE_DEFAULTS });
                    }}
                  >
                    <RotateCcw size={14} />
                    Restore default appearance
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <footer className="settings-footer">
        <span>
          Changes save automatically • Custom colours save when applied
        </span>
        <button
          onClick={() => desktop("app-quit").catch((e) => setError(String(e)))}
          className="ui-button flex gap-2 items-center"
        >
          <Power size={14} />
          Exit app
        </button>
      </footer>
    </dialog>
  );
}
export function UpdatePanel() {
  const [state, setState] = useState<any>({
      state: "loading",
      message: "Checking updater configuration…",
    }),
    [error, setError] = useState("");
  useEffect(() => {
    desktop("update-status")
      .then(setState)
      .catch((e) => setError(String(e)));
    return subscribe("update-status", setState);
  }, []);
  async function act(c: string) {
    setError("");
    try {
      const r = await desktop(c);
      if (r?.state) setState(r);
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <section className="rounded-2xl border border-white/10 bg-white/2 p-5 space-y-3">
      <h3 className="font-semibold text-sm">App updates · v{brand.version}</h3>
      <p role="status" className="text-sm text-slate-400">
        {state.message}
        {state.percent !== undefined ? ` ${state.percent}%` : ""}
      </p>
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          onClick={() => act("update-check")}
          disabled={["checking", "downloading", "unconfigured"].includes(
            state.state,
          )}
          className="ui-button disabled:opacity-40"
        >
          Check for updates
        </button>
        {state.state === "available" && (
          <button className="ui-button" onClick={() => act("update-download")}>
            Download update
          </button>
        )}
        {state.state === "ready" && (
          <button className="ui-button" onClick={() => act("update-install")}>
            Restart & install
          </button>
        )}
      </div>
    </section>
  );
}
