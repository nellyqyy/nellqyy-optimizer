import apps from "../../shared/apps.json";
import studio from "../../shared/studio-games.json";
import { LibraryBackground } from "./LibraryBackground";
import { AppsWorkspace } from "./AppsWorkspace";
import { WorkspaceTools } from "./WorkspaceTools";
import { usePreferences } from "../lib/preferences";
import React, { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Pin,
  Settings,
  ScrollText,
  BookOpen,
  MessageSquare,
  Share2,
  Terminal,
  Search,
  LayoutGrid,
  List as ListIcon,
  Zap,
  LogOut,
  X,
  ArrowRight,
  Link2,
  FolderOpen,
  ShieldCheck,
} from "lucide-react";
import { GAMES_DATA, GameItem } from "./data/games";
import { GameBanner } from "./GameBanner";
import { GamePreloadModal } from "./GamePreloadModal";
import { DiscordUser } from "../App";
import { AppSettings } from "./AppSettings";
import brand from "../../shared/brand.json";
import { Changelog } from "./Changelog";
import { CommunityLinks } from "./CommunityLinks";
import { desktop } from "../lib/desktop";
import logoImg from "../../logo/icon.png";

function readLocal(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function writeLocal(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
}
function readPins(): string[] {
  try {
    const ids = JSON.parse(readLocal("sxq-pinned-games", "[]"));
    return Array.isArray(ids)
      ? ids.filter((id) => GAMES_DATA.some((g) => g.id === id))
      : [];
  } catch {
    return [];
  }
}
const sessionStarted = Date.now();
interface GameSelectorProps {
  onLogout: () => void;
  localMode?: boolean;
  onSelectGame?: (game: GameItem) => void;
  discordUser?: DiscordUser | null;
}

export const GameSelector: React.FC<GameSelectorProps> = ({
  onLogout,
  onSelectGame,
  discordUser,
  localMode = false,
}) => {
  const prefs = usePreferences();
  const [appsOpen, setAppsOpen] = useState(false);
  const [toolPage, setToolPage] = useState("");
  const [pinned, setPinned] = useState<string[]>(readPins);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [sort, setSort] = useState(() =>
    readLocal("sxq-library-sort", "default"),
  );
  const logoutRef = useRef<HTMLDialogElement>(null);
  const [loggingOut, setLoggingOut] = useState(false),
    [logoutError, setLogoutError] = useState("");
  function togglePin(id: string) {
    setPinned((previous) => {
      const next = previous.includes(id)
        ? previous.filter((p) => p !== id)
        : [...previous, id];
      writeLocal("sxq-pinned-games", JSON.stringify(next));
      return next;
    });
  }
  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await onLogout();
    } catch (e) {
      setLogoutError(String(e));
    } finally {
      setLoggingOut(false);
    }
  }
  const rememberGame = (id: string) => {
    if (prefs.rememberLastGame) {
      writeLocal("nellqyy-last-game", id);
      setLastGameId(id);
    }
  };
  useEffect(() => {
    if (!prefs.rememberLastGame) {
      writeLocal("nellqyy-last-game", "");
      setLastGameId("");
    }
  }, [prefs.rememberLastGame]);
  useEffect(() => {
    writeLocal("sxq-library-sort", sort);
  }, [sort]);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">(() => {
    try {
      return localStorage.getItem("sxq-library-view") === "list"
        ? "list"
        : "grid";
    } catch {
      return "grid";
    }
  });
  const [selectedGameForPreload, setSelectedGameForPreload] =
    useState<GameItem | null>(null);
  const [isPreloadOpen, setIsPreloadOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [backupError, setBackupError] = useState("");
  const [lastGameId, setLastGameId] = useState(() => {
    try {
      return localStorage.getItem("nellqyy-last-game") || "";
    } catch {
      return "";
    }
  });
  const lastGame = prefs.rememberLastGame
    ? GAMES_DATA.find((game) => game.id === lastGameId)
    : undefined;
  const quickGames = GAMES_DATA.filter(
    (g) => pinned.includes(g.id) || g.id === lastGame?.id,
  );
  const openGame = (game: GameItem) => {
    if (prefs.skipGameIntro) {
      rememberGame(game.id);
      onSelectGame?.(game);
      return;
    }
    setSelectedGameForPreload(game);
    setIsPreloadOpen(true);
  };
  useEffect(() => {
    writeLocal("sxq-library-view", prefs.rememberView ? viewMode : "");
  }, [viewMode, prefs.rememberView]);
  const openBackups = async () => {
    setBackupError("");
    try {
      await desktop("open-backups");
    } catch {
      setBackupError(
        "Could not open backups. Please try again in the desktop app.",
      );
    }
  };
  const [uptime, setUptime] = useState(() =>
    Math.floor((Date.now() - sessionStarted) / 1000),
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Uptime tracker
  useEffect(() => {
    const interval = setInterval(() => {
      setUptime(Math.floor((Date.now() - sessionStarted) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const pad = (n: number) => n.toString().padStart(2, "0");
    if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(s)}`;
    if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  };

  // Global Keyboard Shortcuts:
  // 1. '/' focuses search
  // 2. 'Escape' blurs / clears search
  // 3. 'g' or 'G' switches to Grid view (when not in search input)
  // 4. 'l' or 'L' switches to List view (when not in search input)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        !prefs.enableShortcuts ||
        document.querySelector("dialog[open]") ||
        toolPage ||
        settingsOpen ||
        changelogOpen ||
        linksOpen ||
        isPreloadOpen ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return;
      const isInputActive = document.activeElement === searchInputRef.current;

      if (e.key === "/" && !isInputActive) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && isInputActive) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      } else if (!isInputActive) {
        if (e.key === "g" || e.key === "G") {
          setViewMode("grid");
        } else if (e.key === "l" || e.key === "L") {
          setViewMode("list");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    toolPage,
    searchQuery,
    linksOpen,
    changelogOpen,
    settingsOpen,
    isPreloadOpen,
    prefs.enableShortcuts,
  ]);

  const [newOnly, setNewOnly] = useState(false);
  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const games = GAMES_DATA.filter(
      (g) =>
        (!onlyPinned || pinned.includes(g.id)) &&
        (!newOnly || studio.some((x) => x.id === g.id)) &&
        (!q ||
          [g.name, g.tagline, g.genre].some((text) =>
            text.toLowerCase().includes(q),
          )),
    );
    if (sort === "default" && prefs.studioNewFirst)
      games.sort(
        (a, b) =>
          Number(studio.some((g) => g.id === b.id)) -
          Number(studio.some((g) => g.id === a.id)),
      );
    if (sort === "az") games.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "pinned")
      games.sort(
        (a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)),
      );
    return games;
  }, [searchQuery, onlyPinned, pinned, sort, newOnly, prefs.studioNewFirst]);

  if (appsOpen) return <AppsWorkspace onBack={() => setAppsOpen(false)} />;
  return (
    <div
      id="nellqyy-dashboard-container"
      className="min-h-screen w-full bg-[#06080e] text-slate-100 flex flex-col font-sans select-none pb-20 relative overflow-x-hidden"
    >
      <LibraryBackground />
      <div className="library-content-layer">
        <div className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[900px] h-[300px] bg-gradient-to-b from-[#111625]/20 to-transparent blur-[120px] -z-10" />

        <header
          id="dashboard-header"
          className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap gap-4 items-center justify-between border-b border-white/[0.07]"
        >
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-3"
          >
            <div
              id="dashboard-brand-icon"
              className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center shadow-[0_0_16px_rgba(0,102,255,0.4)] border border-blue-400/30 shrink-0"
            >
              <img
                src={logoImg}
                alt="Logo"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col">
              <span
                id="dashboard-brand-title"
                className="text-[12px] sm:text-[14px] font-extrabold tracking-wider text-white uppercase leading-tight"
              >
                {brand.name}
              </span>
              <span
                id="dashboard-brand-subtitle"
                className="text-[9.5px] sm:text-[10px] font-bold tracking-[0.14em] text-[#94A3B8] uppercase leading-tight"
              >
                DESKTOP GAME PERFORMANCE ENGINE
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-3"
          >
            <div
              id="dashboard-user-badge"
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#090d18]/90 border border-white/[0.08] shadow-sm backdrop-blur-md transition-all hover:border-white/[0.18]"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center text-[11px] font-bold text-white shadow-inner overflow-hidden ring-1 ring-white/10">
                {!prefs.hideAccountName && discordUser?.avatar ? (
                  <img
                    src={discordUser.avatar}
                    alt="Avatar"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : prefs.hideAccountName ? (
                  "M"
                ) : (
                  (discordUser?.username?.[0] || "Q").toUpperCase()
                )}
              </div>

              <div className="flex flex-col text-left">
                <span className="text-[12px] font-bold text-[#F1F5F9] leading-none">
                  {prefs.hideAccountName
                    ? "Member"
                    : discordUser?.username || "Player"}
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00ffaa] shadow-[0_0_6px_#00ffaa] animate-pulse" />
                  <span className="text-[9.5px] text-[#94A3B8] font-medium leading-none">
                    {prefs.showSessionTimer
                      ? formatUptime(uptime)
                      : localMode
                        ? "Standalone"
                        : "Signed in"}
                  </span>
                </div>
              </div>
            </div>

            {!localMode && (
              <button
                id="dashboard-logout-btn"
                type="button"
                onClick={() =>
                  prefs.confirmLogout
                    ? logoutRef.current?.showModal()
                    : void logout()
                }
                disabled={loggingOut}
                title="Log out"
                aria-label="Log out"
                className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] active:scale-95 text-slate-400 hover:text-white flex items-center justify-center transition-all border border-white/[0.07] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </motion.div>
        </header>

        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 flex-1">
          <section className="library-hero relative overflow-hidden rounded-3xl border border-blue-400/15 bg-gradient-to-br from-[#101d34] via-[#0c1424] to-[#0a101b] p-6 sm:p-8 mb-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl"
            />
            {prefs.studioArt && (
              <img
                className="library-edition-art"
                src={
                  import.meta.env.BASE_URL +
                  "studio/" +
                  (studio.some((s) => s.id === lastGame?.id)
                    ? lastGame!.id
                    : "valheim") +
                  "-scene.webp"
                }
                alt=""
              />
            )}
            <div className="relative grid gap-7 md:grid-cols-[1.5fr_1fr] md:items-center">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-cyan-300 mb-3">
                  NELLQYY / LIBRARY 02
                </p>
                <h1
                  id="dashboard-main-title"
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
                >
                  Performance library
                </h1>
                <p
                  id="dashboard-main-subtitle"
                  className="text-sm text-slate-400 mt-3 max-w-lg leading-relaxed"
                >
                  {GAMES_DATA.length} game workspaces. {apps.length} desktop
                  apps. Choose where to work.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 mt-5 text-[11px] text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-cyan-400" /> Tweaks
                    start off
                  </span>
                  <span>{GAMES_DATA.length} supported games</span>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-black/20 p-5">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500 font-bold">
                  {lastGame ? "Pick up where you left off" : "Start here"}
                </p>
                <h2 className="text-lg font-semibold text-white mt-2">
                  {lastGame?.name || "Build your own setup"}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed mt-2">
                  {lastGame
                    ? "Return to your settings. Opening a game applies no new tweaks."
                    : "Choose a game below. Each setting explains what it changes before you turn it on."}
                </p>
                {lastGame ? (
                  <button
                    id="resume-game-btn"
                    onClick={() => openGame(lastGame)}
                    className="flex items-center gap-2 mt-4 text-xs font-semibold text-cyan-300 hover:text-white"
                  >
                    Continue to settings <ArrowRight size={14} />
                  </button>
                ) : (
                  <button
                    onClick={() => searchInputRef.current?.focus()}
                    className="flex items-center gap-2 mt-4 text-xs font-semibold text-cyan-300 hover:text-white"
                  >
                    Find your game <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </section>
          <nav
            className="release-workspaces"
            aria-label="Performance workspaces"
          >
            <button onClick={() => setToolPage("competitive")}>
              <span>01</span>
              <strong>Competitive Mode</strong>
              <small>CPU · GPU · session controls</small>
            </button>
            <button onClick={() => setSettingsOpen(true)}>
              <span>02</span>
              <strong>Make it yours</strong>
              <small>Themes · backgrounds · layout</small>
            </button>
          </nav>
          <nav className="library-toolbelt" aria-label="Library tools">
            <button
              className="apps-library-button"
              onClick={() => setAppsOpen(true)}
            >
              <LayoutGrid /> Apps <span>{apps.length} apps</span>
            </button>
            <div>
              <button onClick={() => setToolPage("launch")}>
                <Terminal />
                Launch tools
              </button>
              <button onClick={() => setToolPage("tutorial")}>
                <BookOpen />
                Tutorial
              </button>
              <button onClick={() => setToolPage("feedback")}>
                <MessageSquare />
                Feedback
              </button>
            </div>
            <div className="secondary-tools">
              <button onClick={() => setSettingsOpen(true)}>
                <Settings />
                Settings
              </button>
              <button
                id="dashboard-changelog-btn"
                onClick={() => setChangelogOpen(true)}
              >
                <ScrollText />
                Changelogs
              </button>
              <button
                id="dashboard-links-btn"
                onClick={() => setLinksOpen(true)}
              >
                <Link2 />
                Our links
              </button>
            </div>
          </nav>
          {prefs.showQuickAccess && quickGames.length > 0 && (
            <section className="quick-access" aria-label="Quick access">
              <span>QUICK ACCESS</span>
              {quickGames.map((g) => (
                <button key={g.id} onClick={() => openGame(g)}>
                  {pinned.includes(g.id) ? (
                    <Pin size={12} />
                  ) : (
                    <ArrowRight size={12} />
                  )}
                  <strong>{g.name}</strong>
                  {g.id === lastGame?.id && <small>Recent</small>}
                </button>
              ))}
            </section>
          )}
          {logoutError && (
            <p role="alert" className="settings-error">
              {logoutError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-bold text-white">Your games</h2>
              <p className="mt-1 text-xs text-slate-500">
                {filteredGames.length} of {GAMES_DATA.length} games · Pin your
                favourites for quick access.
              </p>
            </div>
            <button
              onClick={openBackups}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              <FolderOpen size={15} /> Open backups
            </button>
          </div>
          {backupError && (
            <p role="alert" className="text-xs text-amber-300 mb-4">
              {backupError}
            </p>
          )}

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
            id="dashboard-controls-bar"
            className="flex flex-wrap items-center justify-between gap-3.5 mb-7"
          >
            <div className="library-control-group">
              {/* Search Bar with working keyboard shortcut '/' & clear button */}
              <div className="relative flex-1 min-w-0 group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-cyan-400 transition-colors pointer-events-none" />
                <input
                  ref={searchInputRef}
                  id="game-search-input"
                  aria-label="Filter games"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter games..."
                  className="w-full h-10 pl-9.5 pr-14 rounded-xl bg-[#090d18]/80 border border-white/[0.08] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 transition-all backdrop-blur-md shadow-inner"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                    title="Clear search (Esc)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => searchInputRef.current?.focus()}
                    className="absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] font-mono text-slate-400 cursor-pointer transition-colors"
                    title="Press / to search"
                  >
                    /
                  </button>
                )}
              </div>

              <button
                className="studio-filter"
                aria-pressed={newOnly}
                onClick={() => setNewOnly((v) => !v)}
              >
                New in 2.0
              </button>
              <div className="library-sort">
                <button
                  aria-pressed={onlyPinned}
                  onClick={() => setOnlyPinned(!onlyPinned)}
                >
                  <Pin size={13} />
                  Pinned{pinned.length > 0 ? ` (${pinned.length})` : ""}
                </button>
                <select
                  aria-label="Sort games"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="default">Default order</option>
                  <option value="az">Name A–Z</option>
                  <option value="pinned">Pinned first</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              <span className="text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider">
                VIEW MODE
              </span>
              <div className="relative flex items-center p-1 rounded-xl bg-[#090d18]/90 border border-white/[0.08] backdrop-blur-md">
                <button
                  id="view-mode-grid"
                  aria-label="Grid view"
                  aria-pressed={viewMode === "grid"}
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`relative z-10 p-1.5 rounded-lg transition-colors cursor-pointer ${
                    viewMode === "grid"
                      ? "text-[#00e5ff]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  title="Grid View (Press G)"
                >
                  {viewMode === "grid" && (
                    <motion.div
                      layoutId="active-view-pill"
                      className="absolute inset-0 rounded-lg bg-[#00e5ff]/15 border border-[#00e5ff]/30 shadow-[0_0_12px_rgba(0,229,255,0.2)] -z-10"
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 35,
                      }}
                    />
                  )}
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  id="view-mode-list"
                  aria-label="List view"
                  aria-pressed={viewMode === "list"}
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`relative z-10 p-1.5 rounded-lg transition-colors cursor-pointer ${
                    viewMode === "list"
                      ? "text-[#00e5ff]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  title="List View (Press L)"
                >
                  {viewMode === "list" && (
                    <motion.div
                      layoutId="active-view-pill"
                      className="absolute inset-0 rounded-lg bg-[#00e5ff]/15 border border-[#00e5ff]/30 shadow-[0_0_12px_rgba(0,229,255,0.2)] -z-10"
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 35,
                      }}
                    />
                  )}
                  <ListIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>

          <AnimatePresence mode="wait">
            {viewMode === "grid" ? (
              <motion.div
                key="grid-view"
                layout
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22 }}
                id="games-grid"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6"
              >
                {filteredGames.map((game, index) => (
                  <motion.div
                    layout
                    key={game.id}
                    id={`game-card-${game.id}`}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: Math.min(index * 0.035, 0.25),
                    }}
                    whileHover={{ y: -5 }}
                    className="group relative flex flex-col rounded-2xl bg-[#090d18] border border-white/[0.08] hover:border-cyan-500/40 transition-all duration-300 overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.65)] hover:shadow-[0_20px_45px_rgba(0,0,0,0.9),0_0_25px_rgba(6,182,212,0.12)]"
                  >
                    <button
                      className="pin-game"
                      aria-label={`${pinned.includes(game.id) ? "Unpin" : "Pin"} ${game.name}`}
                      aria-pressed={pinned.includes(game.id)}
                      onClick={() => togglePin(game.id)}
                    >
                      <Pin size={15} />
                    </button>
                    <div className="game-card-banner w-full relative overflow-hidden">
                      <GameBanner bannerType={game.bannerType} />
                      {game.genre && (
                        <span className="absolute top-2.5 left-2.5 z-30 max-w-[70%] truncate text-[10px] font-semibold uppercase tracking-[0.04em] text-slate-200 bg-black/50 backdrop-blur-md border border-white/10 px-2 py-1 rounded-full">
                          {game.genre}
                        </span>
                      )}
                      <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.04]" />
                    </div>

                    <div className="game-card-details p-4 sm:p-5 flex flex-col flex-1 justify-between bg-[#080c16]/95 border-t border-white/[0.05] relative z-10">
                      <div>
                        <h2 className="text-[16px] font-bold text-[#F1F5F9] tracking-tight group-hover:text-white transition-colors flex items-center gap-2">
                          {game.name}
                          {game.id === "robrun" && (
                            <span className="text-[9px] font-extrabold uppercase tracking-wide text-[#06202a] bg-gradient-to-r from-cyan-300 to-violet-400 px-1.5 py-0.5 rounded-full">
                              New
                            </span>
                          )}
                        </h2>
                        <p className="text-[12px] text-[#94A3B8] mt-1 leading-snug">
                          {game.tagline}
                        </p>
                      </div>

                      <motion.button
                        id={`btn-configure-${game.id}`}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        whileHover={{ scale: 1.01 }}
                        onClick={() => openGame(game)}
                        className="w-full mt-4 py-2.5 px-3 rounded-xl bg-[#0d1220] hover:bg-[#131a2e] text-white text-[13px] font-semibold flex items-center justify-center gap-2 border border-white/[0.09] hover:border-cyan-500/50 hover:shadow-[0_0_18px_rgba(6,182,212,0.2)] transition-all duration-150 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400/20 group-hover:scale-110 transition-transform" />
                        <span>Configure Optimizer</span>
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            ) : (
              /* List View */
              <motion.div
                key="list-view"
                layout
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22 }}
                id="games-list"
                className="flex flex-col gap-3"
              >
                {filteredGames.map((game, index) => (
                  <motion.div
                    layout
                    key={game.id}
                    id={`game-list-item-${game.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.25,
                      delay: Math.min(index * 0.03, 0.2),
                    }}
                    whileHover={{ x: 4 }}
                    className="flex items-center justify-between p-3.5 sm:p-4 rounded-xl bg-[#090d18] border border-white/[0.08] hover:border-cyan-500/40 hover:shadow-[0_0_20px_rgba(6,182,212,0.1)] transition-all duration-200"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10 relative">
                        <GameBanner bannerType={game.bannerType} compact />
                      </div>
                      <div>
                        <h2 className="text-[15px] font-bold text-[#F1F5F9]">
                          {game.name}
                        </h2>
                        <p className="hidden sm:block text-[12px] text-[#94A3B8] mt-0.5">
                          {game.tagline}
                        </p>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {game.genre}
                        </span>
                      </div>
                    </div>

                    <button
                      className="pin-game list-pin"
                      aria-label={`${pinned.includes(game.id) ? "Unpin" : "Pin"} ${game.name}`}
                      aria-pressed={pinned.includes(game.id)}
                      onClick={() => togglePin(game.id)}
                    >
                      <Pin size={15} />
                    </button>
                    <motion.button
                      id={`btn-configure-list-${game.id}`}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      whileHover={{ scale: 1.02 }}
                      onClick={() => openGame(game)}
                      className="py-2 px-4 rounded-xl bg-[#0d1220] hover:bg-[#131a2e] text-white text-[12.5px] font-semibold flex items-center gap-2 border border-white/[0.09] hover:border-cyan-500/40 transition-all cursor-pointer shrink-0 ml-3"
                    >
                      <Zap className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Configure Optimizer</span>
                    </motion.button>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {filteredGames.length === 0 && (
            <div className="w-full py-16 text-center text-slate-500">
              <p className="text-sm">
                {onlyPinned && !pinned.length
                  ? "No pinned games yet. Pin a game from the full library."
                  : `No games match ${searchQuery || "this filter"}.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setOnlyPinned(false);
                }}
                className="mt-2 text-xs text-cyan-400 underline cursor-pointer"
              >
                Clear filter
              </button>
            </div>
          )}
          <div className="mt-8 pt-5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Make one change at a time, then test it in game.</span>
            <button
              onClick={() => setLinksOpen(true)}
              className="flex items-center gap-1.5 hover:text-cyan-300 transition-colors"
            >
              Need a hand? Join our Discord <ArrowRight size={13} />
            </button>
          </div>
        </main>
        <dialog
          ref={logoutRef}
          className="app-dialog logout-dialog"
          aria-labelledby="logout-title"
        >
          <h2 id="logout-title">Sign out of this PC?</h2>
          <p>
            Your saved Discord login will be removed. Your preferences and
            backups stay here.
          </p>
          <div>
            {logoutError && <p role="alert">{logoutError}</p>}
            <button
              autoFocus
              className="ui-button"
              disabled={loggingOut}
              onClick={() => logoutRef.current?.close()}
            >
              Stay signed in
            </button>
            <button
              className="ui-button"
              disabled={loggingOut}
              onClick={logout}
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </dialog>
        <AppSettings
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
        />
        <Changelog
          open={changelogOpen}
          onClose={() => setChangelogOpen(false)}
        />
        <CommunityLinks open={linksOpen} onClose={() => setLinksOpen(false)} />

        {selectedGameForPreload && (
          <GamePreloadModal
            game={selectedGameForPreload}
            isOpen={isPreloadOpen}
            onClose={() => setIsPreloadOpen(false)}
            onContinue={() => {
              setIsPreloadOpen(false);
              rememberGame(selectedGameForPreload.id);
              if (onSelectGame) {
                onSelectGame(selectedGameForPreload);
              }
            }}
          />
        )}
      </div>
      <WorkspaceTools page={toolPage} onClose={() => setToolPage("")} />
    </div>
  );
};
