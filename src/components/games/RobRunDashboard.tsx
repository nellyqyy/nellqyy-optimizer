import { useState } from "react";
import { ArrowLeft, ChevronRight, Gauge } from "lucide-react";
import { GameProcessStatus } from "../GameProcessStatus";
import { LaunchBuilder } from "../WorkspaceTools";
import { SharedSystem } from "./GameControls";

// Rob Run gets its own branded workshop built from the game-agnostic Windows
// and launch tools (reversible, per-setting backups). It deliberately does not
// reuse another game's config file, so nothing Rust-specific appears here.
export function RobRunDashboard({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState("system");
  const tabs: [string, string][] = [
    ["system", "Windows & display"],
    ["launcher", "Launch options"],
  ];
  return (
    <div className="wt-page distinct-game">
      <header className="wt-header">
        <button onClick={onBack}>
          <ArrowLeft size={17} />
          <span>LIBRARY</span>
        </button>
        <div className="wt-title">
          <Gauge size={35} />
          <h1>
            ROB RUN<small>CRIME SANDBOX · PERFORMANCE</small>
          </h1>
        </div>
        <GameProcessStatus game="robrun" />
      </header>
      <nav className="wt-tabs" aria-label="Rob Run tools">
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
          <SharedSystem game="robrun" />
        ) : (
          <LaunchBuilder initialGame="robrun" />
        )}
      </main>
    </div>
  );
}
