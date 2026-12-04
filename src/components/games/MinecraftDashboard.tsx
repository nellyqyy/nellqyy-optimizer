import { useState } from "react";
import { ArrowLeft, Box, ChevronRight, Cpu, Monitor } from "lucide-react";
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
import { MinecraftPacks } from "./MinecraftPacks";
import { SodiumControls } from "./SodiumControls";
import "./MinecraftDashboard.css";
export function MinecraftDashboard({ onBack }: { onBack: () => void }) {
  const file = useGameFile("minecraft"),
    [tab, setTab] = useState("performance");
  const tabs = [
    ["performance", "Video Settings...", "Simulation, chunks, and effects"],
    ["sodium", "Sodium Settings...", "Renderer-specific options"],
    ["packs", "Resource Packs...", "Textures, shaders, and loaders"],
    ["display", "Controls & Display...", "Input and display options"],
    ["system", "Windows & Java...", "Launch and system tools"],
  ] as const;
  const shown = file.items.filter((i: any) =>
    tab === "performance"
      ? !["Display", "Game utilities"].includes(i.category)
      : ["Display", "Game utilities"].includes(i.category),
  );
  const active = tabs.find((item) => item[0] === tab)!;
  return (
    <div className="mc-page distinct-game mc-options-screen">
      <header className="mc-menu-topbar">
        <button className="mc-game-back mc-game-button" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Game Library</span>
        </button>
        <GameProcessStatus game="minecraft" />
      </header>
      <main className="mc-options-main">
        <header className="mc-options-heading">
          <p>MINECRAFT: JAVA EDITION</p>
          <h1>Options</h1>
        </header>
        <nav className="mc-options-menu" aria-label="Minecraft options">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className="mc-game-button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <section className="mc-options-panel">
          <header className="mc-options-panel-heading">
            <div>
              <h2>{active[1].replace("...", "")}</h2>
              <p>{active[2]}</p>
            </div>
            {tab !== "packs" && tab !== "system" && (
              <span className="mc-applied-count">{file.applied} applied</span>
            )}
          </header>
          {tab === "packs" ? (
            <MinecraftPacks />
          ) : tab === "system" ? (
            <>
              <SharedSystem game="minecraft" />
              <LaunchBuilder initialGame="minecraft" />
            </>
          ) : (
            <>
              <ProfileBar file={file} />
              <FileNotices file={file} />
              {tab === "sodium" ? (
                <SodiumControls profile={file.data?.file} />
              ) : (
                <>
                  <div className="mc-section-heading">
                    <div className="mc-section-icon">
                      {tab === "performance" ? (
                        <Cpu size={17} />
                      ) : (
                        <Monitor size={17} />
                      )}
                    </div>
                    <div>
                      <h3>
                        {tab === "performance"
                          ? "Simulation & rendering"
                          : "Display & input"}
                      </h3>
                      <p>
                        {tab === "performance"
                          ? "Control world simulation, visible chunks, entities and animated effects."
                          : "Frame limits and input behavior for this Java instance."}
                      </p>
                    </div>
                  </div>
                  <div className="mc-options-grid">
                    {shown.map((item: any) => (
                      <SettingControl key={item.id} item={item} file={file} />
                    ))}
                  </div>
                  {tab === "performance" && (
                    <button
                      className="mc-sodium-shortcut"
                      onClick={() => setTab("sodium")}
                    >
                      <span className="mc-shortcut-icon">
                        <Box size={17} />
                      </span>
                      <span>
                        <strong>Running Sodium?</strong>
                        <small>Review its culling and animation options.</small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                  )}
                  <BackupFooter file={file} />
                </>
              )}
            </>
          )}
        </section>
        <footer className="mc-options-footer">
          <span>
            {file.loading
              ? "Reading options.txt..."
              : file.data?.file
                ? `${file.applied} settings changed in this session`
                : "No game profile selected"}
          </span>
          <button className="mc-game-button mc-done-button" onClick={onBack}>
            Done
          </button>
        </footer>
      </main>
    </div>
  );
}
