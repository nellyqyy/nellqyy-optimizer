import desktopConfig from "../desktop-config.json";
import { StudioGame } from "./components/StudioGame";
import studioGames from "../shared/studio-games.json";
import studioApps from "../shared/apps.json";

import { SeasonGameDashboard } from "./components/SeasonGameDashboard";
import { seasonIds } from "../shared/season-config.js";
import { NextGameDashboard, nextGameIds } from "./components/NextGameDashboard";
import { PolicyContent } from "./components/PolicyContent";
import { GAMES_DATA } from "./components/data/games";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ShieldCheck,
  SlidersHorizontal,
  FolderClock,
  X,
  ShieldAlert,
} from "lucide-react";
import { desktop, subscribe } from "./lib/desktop";
import { ExpansionDashboard } from "./components/ExpansionDashboard";
import { ExtraGameDashboard } from "./components/ExtraGameDashboard";
import { GameSelector } from "./components/GameSelector";
import { ValorantDashboard } from "./tweaks/pages/valorant/ValorantDashboard";
import { SiegeDashboard } from "./tweaks/pages/siege/SiegeDashboard";
import { RobloxDashboard } from "./tweaks/pages/roblox/RobloxDashboard";
import { GameItem } from "./components/data/games";
import { LoadingScreen } from "./components/LoadingScreen";
import { AppSettings } from "./components/AppSettings";
import brand from "../shared/brand.json";
import logo from "../logo/icon.png";
export interface DiscordUser {
  id: string;
  username: string;
  avatar: string;
}
const { requireLicence, requireDiscordRole } = desktopConfig.access;
const localMode = !requireLicence && !requireDiscordRole;
export default function App() {
  const [view, setView] = useState("loading"),
    [user, setUser] = useState<DiscordUser | null>(null),
    [selected, setSelected] = useState<GameItem | null>(null);
  const [error, setError] = useState(""),
    [signing, setSigning] = useState(false),
    [retryAt, setRetryAt] = useState(0),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [licenceKey, setLicenceKey] = useState("");
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);
  const legalRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let live = true;
    const off = subscribe("discord-auth-success", (value: DiscordUser) => {
      setSigning(false);
      setError("");
      setRetryAt(0);
      setLicenceKey("");
      setUser(value);
      setView("dashboard");
    });
    const offError = subscribe("discord-auth-error", (message: string) => {
      setSigning(false);
      setError(message);
      desktop("auth-status")
        .then((s) => setRetryAt(s.retryAt || 0))
        .catch(() => {});
    });
    const offRequired = subscribe(
      "discord-auth-required",
      (message: string) => {
        setUser(null);
        setSigning(false);
        setError(message);
        setView("login");
      },
    );
    desktop("auth-restore", { startup: true })
      .then((r) => {
        if (live) {
          setUser(r.user);
          setError(r.error || "");
          setRetryAt(r.retryAt || 0);
          setView(r.user ? "dashboard" : "login");
        }
      })
      .catch(() => {
        if (live) setView("login");
      });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      off();
      offError();
      offRequired();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (legal) legalRef.current?.showModal();
    else legalRef.current?.close();
  }, [legal]);
  async function login(saved = false) {
    setSigning(true);
    setError("");
    try {
      if (saved) {
        const r = await desktop("auth-restore");
        if (r.user) {
          setUser(r.user);
          setView("dashboard");
        } else {
          setError(r.error || "No saved login. Continue with Discord.");
          setRetryAt(r.retryAt || 0);
        }
        setSigning(false);
      } else await desktop("auth-start", { licenceKey: licenceKey.trim() });
    } catch (e) {
      setError(String(e));
      setSigning(false);
      desktop("auth-status")
        .then((s) => setRetryAt(s.retryAt || 0))
        .catch(() => {});
    }
  }
  async function community() {
    try {
      await desktop("open-community-link", { id: "discord" });
    } catch (e) {
      setError(String(e));
    }
  }
  const back = () => setView("dashboard");
  if (
    view === "extra" &&
    selected &&
    studioGames.some((g) => g.id === selected.id)
  )
    return <StudioGame key={selected.id} id={selected.id} onBack={back} />;
  if (view === "extra" && selected && seasonIds.includes(selected.id))
    return <SeasonGameDashboard game={selected} onBack={back} />;
  if (view === "extra" && selected && nextGameIds.includes(selected.id))
    return <NextGameDashboard game={selected} onBack={back} />;
  if (
    view === "extra" &&
    selected &&
    ["dbd", "apex", "cod"].includes(selected.id)
  )
    return <ExpansionDashboard game={selected} onBack={back} />;
  if (view === "extra" && selected)
    return <ExtraGameDashboard game={selected} onBack={back} />;
  if (view === "loading") return <LoadingScreen />;
  if (view === "valorant")
    return (
      <ValorantDashboard game={selected || undefined} onBackToLibrary={back} />
    );
  if (view === "siege")
    return (
      <SiegeDashboard game={selected || undefined} onBackToLibrary={back} />
    );
  if (view === "roblox")
    return (
      <RobloxDashboard game={selected || undefined} onBackToLibrary={back} />
    );
  if (view === "dashboard")
    return (
      <GameSelector
        discordUser={user}
        localMode={localMode}
        onLogout={async () => {
          const result = await desktop("auth-logout");
          if (result?.error) setError(result.error);
          setUser(null);
          setView("login");
        }}
        onSelectGame={(game) => {
          setSelected(game);
          setView(
            game.id === "r6"
              ? "siege"
              : ["roblox", "valorant"].includes(game.id)
                ? game.id
                : "extra",
          );
        }}
      />
    );
  const cooldown = Math.max(0, Math.ceil((retryAt - now) / 1000));
  return (
    <div className="auth-screen">
      <header className="auth-header">
        <div>
          <img src={logo} alt="" />
          <strong>{brand.shortName}</strong>
          <span>WINDOWS DESKTOP</span>
        </div>
        <button onClick={() => setSettingsOpen(true)}>Settings</button>
      </header>
      <main className="auth-main">
        <section className="auth-product">
          <p className="auth-kicker">SILENT × QXCK / VERSION {brand.version}</p>
          <div className="auth-product-copy">
            <h1>
              Silent × Qxck’s
              <br />
              <span>Optimizer.</span>
            </h1>
            <p className="auth-description">
              Game settings, reversible scripts and Windows tools.
              <br />
              Choose a game. Review the changes. Keep what works.
            </p>
          </div>
          <div className="auth-contact">
            <p>IN THE LIBRARY</p>
            <div>
              {["terraria", "pubg", "ets2"].map((id) => (
                <img
                  key={id}
                  src={import.meta.env.BASE_URL + "studio/" + id + ".webp"}
                  alt={studioGames.find((g) => g.id === id)?.name}
                />
              ))}
            </div>
            <strong>
              {GAMES_DATA.length} games <i>/</i> {studioApps.length} apps
            </strong>
          </div>
        </section>
        <section className="auth-card">
          <div className="auth-card-top">
            <div className="auth-brand-lockup">
              <div className="auth-brand-mark">
                <img src={logo} alt="" />
              </div>
              <div className="auth-brand-copy">
                <strong>{brand.shortName}</strong>
                <span>OPTIMIZER</span>
              </div>
            </div>
          </div>
          <div className="auth-card-intro">
            <h2>Access your workspace.</h2>
            <p>
              {requireLicence
                ? "Continue with the Discord account linked to your licence."
                : "Continue with the Discord account that has the required role."}
            </p>
          </div>
          {requireLicence && (
            <details className="studio-key">
              <summary className="cursor-pointer">Redeem a licence key</summary>
              <label className="block mt-3">
                Licence key
                <input
                  type="password"
                  autoComplete="off"
                  maxLength={100}
                  value={licenceKey}
                  onChange={(e) => setLicenceKey(e.target.value)}
                  className="block w-full mt-2 rounded-lg border border-white/15 bg-black/20 p-3 text-white"
                  placeholder="SQ-…"
                />
              </label>
            </details>
          )}
          {requireLicence && (
            <p className="login-access-note">
              Already activated? Leave the key blank.
            </p>
          )}
          <button
            className="auth-discord"
            disabled={cooldown > 0 || signing}
            onClick={() => login()}
          >
            <span className="auth-discord-label">
              {cooldown
                ? `Retry in ${cooldown}s`
                : signing
                  ? "Waiting for Discord…"
                  : "Sign in with Discord"}
            </span>
            <span className="auth-discord-mark" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="currentColor">
                <path d="M13.545 2.907a13.227 13.227 0 0 0-3.257-1.011.05.05 0 0 0-.052.025c-.141.25-.297.577-.406.833a12.19 12.19 0 0 0-3.658 0 8.258 8.258 0 0 0-.412-.833.051.051 0 0 0-.052-.025c-1.125.194-2.22.534-3.257 1.011a.041.041 0 0 0-.021.018C.356 6.024-.213 9.047.066 12.032c.001.014.01.028.021.037a13.276 13.276 0 0 0 3.995 2.02.05.05 0 0 0 .056-.019c.308-.42.582-.863.818-1.329a.05.05 0 0 0-.01-.059.051.051 0 0 0-.018-.011 8.875 8.875 0 0 1-1.248-.595.05.05 0 0 1-.02-.066.051.051 0 0 1 .015-.019c.084-.063.168-.129.248-.195a.05.05 0 0 1 .051-.007c2.619 1.196 5.454 1.196 8.041 0a.052.052 0 0 1 .053.007c.08.066.164.132.248.195a.051.051 0 0 1-.004.085 8.254 8.254 0 0 1-1.249.594.05.05 0 0 0-.03.03.052.052 0 0 0 .003.041c.24.465.515.909.817 1.329a.05.05 0 0 0 .056.019 13.235 13.235 0 0 0 4.001-2.02.049.049 0 0 0 .021-.037c.334-3.451-.559-6.449-2.366-9.106a.034.034 0 0 0-.02-.019Zm-8.198 7.307c-.789 0-1.438-.724-1.438-1.612 0-.889.637-1.613 1.438-1.613.807 0 1.45.73 1.438 1.613 0 .888-.637 1.612-1.438 1.612Zm5.316 0c-.788 0-1.438-.724-1.438-1.612 0-.889.637-1.613 1.438-1.613.807 0 1.451.73 1.438 1.613 0 .888-.631 1.612-1.438 1.612Z" />
              </svg>
            </span>
          </button>
          {signing && (
            <div className="auth-pending">
              <span />
              Finish sign-in in your browser.
              <button disabled={cooldown > 0} onClick={() => login()}>
                Open again
              </button>
            </div>
          )}
          {error && (
            <div className="auth-error">
              <p role="alert">{error}</p>
              <button
                disabled={cooldown > 0 || signing}
                onClick={() => login(true)}
              >
                Retry saved login
              </button>
            </div>
          )}
          <div className="auth-facts">
            <p>
              <ShieldCheck size={15} />
              Your password stays with Discord.
            </p>
            <p>
              <SlidersHorizontal size={15} />
              Nothing applies until you choose it.
            </p>
            <p>
              <FolderClock size={15} />
              Supported changes include restore.
            </p>
            <p>
              <ShieldAlert size={15} />
              Tweaks may not provide a significant boost if your PC is already
              optimised.
            </p>
          </div>
          <div className="auth-access-panel">
            <div className="auth-access">
              <div>
                <small>MEMBERSHIP</small>
                <strong>
                  {brand.price} <span>{brand.currency}</span>
                </strong>
              </div>
              <button onClick={community}>
                Ask in Discord <ArrowUpRight size={14} />
              </button>
            </div>
            <p className="auth-requirements">
              Requires internet and Windows administrator access.
            </p>
          </div>
        </section>
      </main>
      <footer className="auth-footer">
        <span>{brand.name}</span>
        <div>
          <button onClick={() => setLegal("terms")}>Terms of use</button>
          <button onClick={() => setLegal("privacy")}>Privacy notice</button>
          <button onClick={community}>Support ↗</button>
        </div>
      </footer>
      <AppSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <dialog
        ref={legalRef}
        onClose={() => setLegal(null)}
        aria-labelledby="legal-title"
        className="app-dialog policy-dialog"
      >
        <header className="dialog-header">
          <h2 id="legal-title">
            {legal === "privacy" ? "Privacy notice" : "Terms of use"}
          </h2>
          <button
            autoFocus
            aria-label="Close information"
            onClick={() => setLegal(null)}
          >
            <X size={20} />
          </button>
        </header>
        <PolicyContent type={legal || "privacy"} />
      </dialog>
    </div>
  );
}
