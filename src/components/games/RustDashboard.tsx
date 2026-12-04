import { useState } from "react";
import {
  ArrowLeft,
  Axe,
  Sun,
  Activity,
  Monitor,
  Settings,
  FolderOpen,
  SlidersHorizontal,
} from "lucide-react";
import { GameProcessStatus } from "../GameProcessStatus";
import { LaunchBuilder } from "../WorkspaceTools";
import { desktop } from "../../lib/desktop";
import {
  useGameFile,
  ProfileBar,
  FileNotices,
  SettingControl,
  BackupFooter,
  SharedSystem,
} from "./GameControls";
export function RustDashboard({ onBack }: { onBack: () => void }) {
  const file = useGameFile("rust"),
    [tab, setTab] = useState("performance"),
    [filter, setFilter] = useState("All"),
    [search, setSearch] = useState("");
  const tabs = [
    ["performance", "Performance", SlidersHorizontal],
    ["shadows", "Shadows & reflections", Sun],
    ["frames", "Frames & idle load", Monitor],
    ["system", "System & launch", Settings],
  ] as const;
  const items = file.items.filter((i: any) =>
    tab === "shadows"
      ? ["Shadows", "Rendering"].includes(i.category)
      : tab === "frames"
        ? ["Display", "Game utilities"].includes(i.category)
        : !["Display", "Game utilities"].includes(i.category),
  );
  const filtered = items.filter(
    (i: any) =>
      (filter === "All" || i.category === filter) &&
      (i.title + " " + i.description)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="rust-page distinct-game">
      <aside className="rust-rail">
        <button className="rust-back" onClick={onBack}>
          <ArrowLeft size={15} />
          GAME LIBRARY
        </button>
        <div className="rust-brand">
          <Axe size={41} />
          <h1>RUST</h1>
          <span>CLIENT WORKSHOP</span>
        </div>
        <nav aria-label="Rust tools">
          {tabs.map(([id, label, Icon], n) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                setTab(id);
                setFilter("All");
                setSearch("");
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              <small>0{n + 1}</small>
            </button>
          ))}
        </nav>
        <div className="rust-rail-bottom">
          <Activity size={17} />
          <span>
            Changes are yours to choose.
            <br />
            Everything starts off.
          </span>
        </div>
      </aside>
      <div className="rust-body">
        <header className="rust-top">
          <span>
            WORKSHOP <b>/</b> {tabs.find((t) => t[0] === tab)?.[1]}
          </span>
          <GameProcessStatus game="rust" />
        </header>
        <main className="rust-workspace">
          <section className="rust-intro">
            <div>
              <p>PREPARE FOR YOUR NEXT SESSION</p>
              <h2>
                {tab === "performance"
                  ? "Less rendering. More headroom."
                  : tab === "shadows"
                    ? "Control the expensive details."
                    : tab === "frames"
                      ? "Set a sustainable frame budget."
                      : "Your system. Your setup."}
              </h2>
              <span>
                Client settings with exact file writes and individual restores.
              </span>
            </div>
            <strong>
              {String(file.applied).padStart(2, "0")}
              <small>APPLIED</small>
            </strong>
          </section>
          {tab === "system" ? (
            <>
              <SharedSystem game="rust" />
              <LaunchBuilder initialGame="rust" />
            </>
          ) : (
            <>
              <ProfileBar file={file} />
              <FileNotices file={file} />
              <div className="rust-columns">
                <section>
                  <div className="rust-filterbar">
                    <input
                      aria-label="Find Rust tweak"
                      placeholder="Find a tweak…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select
                      aria-label="Rust tweak category"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      {[
                        "All",
                        ...new Set<string>(items.map((i: any) => i.category)),
                      ].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="rust-tweak-list">
                    {filtered.map((item: any) => (
                      <SettingControl
                        key={item.id}
                        item={item}
                        file={file}
                        variant="strip"
                      />
                    ))}
                  </div>
                  {!filtered.length && (
                    <p className="native-help">No tweaks match that filter.</p>
                  )}
                </section>
                <aside className="rust-notebook">
                  <span>FIELD NOTES / 01</span>
                  <h3>Change. Compare. Keep.</h3>
                  <ol>
                    <li>Close Rust before changing its client file.</li>
                    <li>Enable one setting and wait for verification.</li>
                    <li>Compare the same server and area.</li>
                    <li>Restore if the result is worse.</li>
                  </ol>
                  <p>
                    Busy servers and large bases can be CPU-bound. Lower effects
                    cannot fix server-side lag.
                  </p>
                  <button
                    onClick={() =>
                      desktop("open-backups").catch((e) =>
                        file.setError(String(e)),
                      )
                    }
                  >
                    <FolderOpen size={15} />
                    Open backups
                  </button>
                  <code>Rust / cfg / client.cfg</code>
                </aside>
              </div>
              <BackupFooter file={file} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
