import { useState } from "react";
import {
  ArrowLeft,
  Plane,
  ChevronRight,
  Monitor,
  Layers,
  Settings,
} from "lucide-react";
import { GameProcessStatus } from "../GameProcessStatus";
import { LaunchBuilder } from "../WorkspaceTools";
import {
  useGameFile,
  ProfileBar,
  FileNotices,
  SettingControl,
  BackupFooter,
  SharedSystem,
} from "./GameControls";
export function WarThunderDashboard({ onBack }: { onBack: () => void }) {
  const file = useGameFile("warthunder"),
    [tab, setTab] = useState("render"),
    [section, setSection] = useState("All");
  const tabs = [
    ["render", "Render pipeline"],
    ["display", "Display & profile"],
    ["launcher", "Launcher"],
    ["system", "Windows tools"],
  ];
  const items = file.items.filter((i: any) =>
    tab === "render"
      ? !["Display", "Profile", "Game utilities"].includes(i.category)
      : tab === "launcher"
        ? i.section === "launcher"
        : ["Display", "Profile"].includes(i.category),
  );
  const filtered = items.filter(
      (i: any) =>
        section === "All" || tab !== "render" || i.category === section,
    ),
    custom = file.items.find((i: any) => i.id === "custom-mode");
  return (
    <div className="wt-page distinct-game">
      <header className="wt-header">
        <button onClick={onBack}>
          <ArrowLeft size={17} />
          <span>LIBRARY</span>
        </button>
        <div className="wt-title">
          <Plane size={35} />
          <h1>
            WAR THUNDER<small>PERFORMANCE CONTROL</small>
          </h1>
        </div>
        <GameProcessStatus game="warthunder" />
      </header>
      <nav className="wt-tabs" aria-label="War Thunder tools">
        {tabs.map(([id, label], n) => (
          <button aria-pressed={tab === id} key={id} onClick={() => setTab(id)}>
            <small>0{n + 1}</small>
            {label}
            <ChevronRight size={15} />
          </button>
        ))}
      </nav>
      <main className="wt-workspace">
        {tab === "system" ? (
          <SharedSystem game="warthunder" />
        ) : (
          <>
            <div className="wt-overview">
              <div>
                <p className="wt-eyebrow">
                  CONFIGURATION / {tab.toUpperCase()}
                </p>
                <h2>
                  {tab === "render"
                    ? "Tune the rendering pipeline."
                    : tab === "launcher"
                      ? "Keep the launcher under control."
                      : "Display & graphics profile."}
                </h2>
                <p>
                  {tab === "render"
                    ? "Choose which rendering passes your GPU spends time on. Each change has its own restore."
                    : tab === "launcher"
                      ? "Background updating and automatic launch, without altering game content."
                      : "Custom mode enables individual graphics choices."}
                </p>
              </div>
              <div className="wt-readouts">
                <span>
                  <b>{file.applied.toString().padStart(2, "0")}</b>APPLIED
                </span>
                <span>
                  <b>{file.data?.custom ? "CUSTOM" : "PRESET"}</b>QUALITY MODE
                </span>
              </div>
            </div>
            <ProfileBar file={file} />
            <FileNotices file={file} />
            {tab === "render" && !file.data?.custom && custom && (
              <section className="wt-prerequisite">
                <h3>Enable Custom graphics before changing render passes</h3>
                <p>
                  Close War Thunder and its launcher. This preserves the
                  original quality preset for Restore.
                </p>
                <SettingControl item={custom} file={file} variant="row" />
              </section>
            )}
            <div className="wt-console">
              {tab === "render" && (
                <aside className="wt-pass-selector">
                  <h3>RENDER PASSES</h3>
                  {[
                    "All",
                    "Ray tracing",
                    "Rendering",
                    "Effects",
                    "Shadows",
                  ].map((cat) => (
                    <button
                      key={cat}
                      aria-pressed={section === cat}
                      onClick={() => setSection(cat)}
                    >
                      <Layers size={15} />
                      {cat}
                      <span>
                        {
                          items.filter(
                            (i: any) => cat === "All" || i.category === cat,
                          ).length
                        }
                      </span>
                    </button>
                  ))}
                  <p>
                    Ray-tracing options only affect load when enabled in your
                    renderer. Existing keys are required.
                  </p>
                </aside>
              )}
              <section className="wt-pass-table">
                <div className="wt-table-heading">
                  <span>OPTION / EFFECT</span>
                  <span>CURRENT</span>
                  <span>APPLY VALUE</span>
                  <span>ACTION</span>
                </div>
                {filtered.map((item: any) => (
                  <SettingControl
                    item={item}
                    file={file}
                    key={item.id}
                    variant="row"
                  />
                ))}
              </section>
            </div>
            {tab === "launcher" && <LaunchBuilder initialGame="warthunder" />}
            <BackupFooter file={file} />
          </>
        )}
      </main>
    </div>
  );
}
