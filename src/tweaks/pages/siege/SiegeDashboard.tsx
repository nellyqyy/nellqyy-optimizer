import React, { useState } from "react";
import {
  Sliders,
  Monitor,
  Trophy,
  FileCode,
  Wrench,
  ArrowLeft,
} from "lucide-react";
import { GameItem } from "../../../components/data/games";
import { SiegeGraphicsTab } from "./tabs/SiegeGraphicsTab";
import { SiegeDisplayTab } from "./tabs/SiegeDisplayTab";
import { GameProcessStatus } from "../../../components/GameProcessStatus";
import { SiegeToolsTab } from "./tabs/SiegeToolsTab";
import { SiegeGameSettingsTab } from "./tabs/SiegeGameSettingsTab";
import { SiegeProfileProvider } from "./components/SiegeProfileContext";
import { SiegeConfigProvider } from "./components/SiegeConfigContext";
import { ToastProvider } from "./components/ToastContext";

interface SiegeDashboardProps {
  onBackToLibrary: () => void;
  game?: GameItem;
}

export const SiegeDashboard: React.FC<SiegeDashboardProps> = ({
  onBackToLibrary,
}) => {
  const [activeTab, setActiveTab] = useState<
    "graphics" | "display" | "tools" | "ini"
  >("tools");

  const tabs = [
    { id: "graphics", label: "Graphics Settings", icon: Sliders },
    { id: "display", label: "Display & FOV", icon: Monitor },
    { id: "tools", label: "Tweaks & Fixes", icon: Wrench },
    { id: "ini", label: "GameSettings.ini · Recommended", icon: FileCode },
  ] as const;

  const renderContent = () => {
    switch (activeTab) {
      case "graphics":
        return <SiegeGraphicsTab />;
      case "display":
        return <SiegeDisplayTab />;
      case "tools":
        return <SiegeToolsTab />;
      case "ini":
        return <SiegeGameSettingsTab />;
      default:
        return <SiegeGraphicsTab />;
    }
  };

  return (
    <SiegeProfileProvider>
      <SiegeConfigProvider>
        <ToastProvider>
          <div className="min-h-screen w-full bg-[#0a0d14] text-slate-200 flex flex-col font-sans">
            <header className="border-b border-white/[0.08] bg-[#0c101b] px-6 py-4">
              <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    aria-label="Back"
                    data-innertext="Back"
                    data-ccm-m="buttonMaster"
                    onClick={onBackToLibrary}
                    className="filter__side !py-1.5 !px-3 text-xs"
                  >
                    <span
                      className="text"
                      data-innertext="Back"
                      data-ccm-l="button"
                      data-ccf-l="buttonText"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </span>
                  </button>
                  <div>
                    <h1 className="text-xl font-bold text-white tracking-tight uppercase flex items-center gap-2">
                      <span className="text-[#f59e0b]">Rainbow Six</span> Siege
                      Optimizer
                    </h1>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Optional graphics settings and reversible system tweaks.
                    </p>
                  </div>
                </div>

                <GameProcessStatus game="siege" />
              </div>
            </header>

            <div className="border-b border-white/[0.08] bg-[#0c101b]/80 sticky top-0 z-20 backdrop-blur-sm">
              <div className="max-w-6xl mx-auto px-6 flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-label={tab.label}
                      onClick={() => setActiveTab(tab.id)}
                      className={`siege-nav-tab ${isActive ? "is-active" : ""}`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <main className="flex-1 max-w-6xl w-full mx-auto p-6">
              {renderContent()}
            </main>
          </div>
        </ToastProvider>
      </SiegeConfigProvider>
    </SiegeProfileProvider>
  );
};
