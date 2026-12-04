import { GameProcessStatus } from "../../../components/GameProcessStatus";
import React, { useState } from "react";
import { motion } from "motion/react";
import {
  RotateCcw,
  Wrench,
  Sliders,
  Trash2,
  Network,
  Gamepad2,
  AppWindow,
  Info,
  Bell,
  ArrowLeft,
  SlidersHorizontal,
  Crosshair,
  MousePointer,
  CheckCircle2,
  Activity,
  Flame,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { GameItem } from "../../../components/data/games";
import { GameBanner } from "../../../components/GameBanner";

// Subpage Tabs
import { ValorantFixesTab } from "./tabs/ValorantFixesTab";
import { CrosshairsTab } from "./tabs/CrosshairsTab";
import { SensitivityCalcTab } from "./tabs/SensitivityCalcTab";
import { RecommendedSettingsTab } from "./tabs/RecommendedSettingsTab";

import { SystemRestoreTab } from "./tabs/SystemRestoreTab";
import { GeneralTweaksTab } from "./tabs/GeneralTweaksTab";
import { DebloatingTab } from "./tabs/DebloatingTab";
import { NetworkHitregTab } from "./tabs/NetworkHitregTab";
import { AppOptimizerTab } from "./tabs/AppOptimizerTab";

interface ValorantDashboardProps {
  onBackToLibrary: () => void;
  game?: GameItem;
}

export const ValorantDashboard: React.FC<ValorantDashboardProps> = ({
  onBackToLibrary,
}) => {
  // Default tab starts on Valorant Fixes
  const [activeTab, setActiveTab] = useState("fixes");

  // Modals state

  // 1. Core Valorant Section
  const navCoreValorant = [
    {
      id: "fixes",
      label: "Valorant Fixes",
      icon: Wrench,
      badge: "Error Codes",
    },
    {
      id: "recommended",
      label: "Recommended Settings",
      icon: SlidersHorizontal,
      badge: "Esports Config",
    },
    {
      id: "restore",
      label: "System Restore",
      icon: RotateCcw,
      badge: "Backup",
    },
  ];

  // 2. System Optimization Modules
  const navOptimizationModules = [
    {
      id: "general-tweaks",
      label: "General Tweaks",
      icon: Sliders,
      count: "Optional",
    },
    {
      id: "debloating",
      label: "Windows Debloater",
      icon: Trash2,
      count: "Optional",
    },
    {
      id: "networking",
      label: "Network & Hitreg",
      icon: Network,
      count: "Tools",
    },
    {
      id: "app-optimizer",
      label: "App Optimizer",
      icon: AppWindow,
      count: "Background",
    },
  ];

  // 3. Tools & Utilities (Placed AT THE BOTTOM)
  const navTools = [
    {
      id: "crosshairs",
      label: "Valorant Crosshairs",
      icon: Crosshair,
      badge: "Code Preview",
    },
    {
      id: "sens-calc",
      label: "Sensitivity & Calc",
      icon: MousePointer,
      badge: "1:1 FOV",
    },
  ];

  // Render tab contents
  const renderTabContent = () => {
    switch (activeTab) {
      case "fixes":
        return <ValorantFixesTab />;
      case "recommended":
        return <RecommendedSettingsTab />;
      case "restore":
        return <SystemRestoreTab />;
      case "general-tweaks":
        return <GeneralTweaksTab />;
      case "debloating":
        return <DebloatingTab />;
      case "networking":
        return <NetworkHitregTab />;
      case "app-optimizer":
        return <AppOptimizerTab />;
      case "crosshairs":
        return <CrosshairsTab />;
      case "sens-calc":
        return <SensitivityCalcTab />;
      default:
        return <ValorantFixesTab />;
    }
  };

  const getActiveTabTitle = () => {
    switch (activeTab) {
      case "fixes":
        return "Valorant Troubleshooting";
      case "recommended":
        return "Recommended Esports Settings";
      case "game-profiles":
        return "Competitive Game Profiles";
      case "restore":
        return "System Restore & Checkpoints";
      case "general-tweaks":
        return "General System & Registry Matrix";
      case "debloating":
        return "Windows Telemetry & Service Debloater";
      case "networking":
        return "128-Tick Network & Hitreg Optimizer";
      case "app-optimizer":
        return "Background Application Optimizer";
      case "crosshairs":
        return "Crosshair Studio";
      case "sens-calc":
        return "Sensitivity & FOV Calculator";
      default:
        return "Valorant Suite";
    }
  };

  return (
    <div
      id="valorant-optimizer-app"
      className="min-h-screen w-full bg-[#080b12] text-slate-100 flex flex-col font-sans select-none overflow-x-hidden"
    >
      <div className="flex-1 flex flex-col lg:flex-row w-full max-w-[1800px] mx-auto min-h-screen">
        <aside
          id="valorant-sidebar"
          className="w-full lg:w-64 xl:w-72 bg-[#0c101a] border-r border-white/[0.08] flex flex-col justify-between relative overflow-hidden shrink-0"
        >
          <div className="absolute inset-0 pointer-events-none -z-0">
            <div className="w-full h-full scale-110 opacity-25">
              <GameBanner bannerType="valorant" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-b from-[#0c101a]/95 via-[#0c101a]/90 to-[#0c101a]/98 backdrop-blur-[4px]" />
          </div>

          <div className="relative z-10 p-4.5 flex flex-col h-full">
            <div className="pb-3 border-b border-white/[0.04]">
              <button
                type="button"
                onClick={onBackToLibrary}
                className="w-full py-2 px-3 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] active:scale-98 text-slate-300 hover:text-white text-[11px] font-bold flex items-center gap-2 border border-white/[0.05] transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Game Library</span>
              </button>
            </div>

            <div className="flex items-center gap-3 py-4 border-b border-white/[0.04]">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#ff4655] to-[#d62839] flex items-center justify-center text-white font-black text-lg border border-red-400/20">
                V
              </div>
              <div className="flex flex-col">
                <span className="text-[13px] font-black tracking-wider text-white uppercase leading-tight">
                  VALORANT ENGINE
                </span>
                <span className="text-[9px] font-mono font-bold tracking-[0.14em] text-[#ff4655] uppercase leading-tight">
                  TACTICAL OPTIMIZER
                </span>
              </div>
            </div>

            <div className="mt-3.5 space-y-4.5 flex-1 overflow-y-auto pr-1 custom-scrollbar">
              {/* 1. Core Valorant Section */}
              <div className="space-y-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-slate-400 px-3 block mb-1">
                  Valorant Direct Tools
                </span>
                {navCoreValorant.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full relative flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#ff4655]/10 text-white border border-[#ff4655]/20"
                          : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent"
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="active-nav-bar"
                          className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#ff4655] rounded-r shadow-[0_0_10px_#ff4655]"
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 35,
                          }}
                        />
                      )}
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            isActive ? "text-[#ff4655]" : "text-slate-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>

                      {item.badge && (
                        <span
                          className={`text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded border ${
                            isActive
                              ? "bg-red-500/20 text-red-300 border-red-500/30"
                              : "bg-white/[0.03] text-slate-500 border-white/[0.05]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 2. System Optimization Modules */}
              <div className="space-y-1 pt-1 border-t border-white/[0.05]">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-slate-400 px-3 block mb-1">
                  System Tuning Modules
                </span>
                {navOptimizationModules.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full relative flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#ff4655]/10 text-white border border-[#ff4655]/20"
                          : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent"
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="active-nav-bar"
                          className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#ff4655] rounded-r shadow-[0_0_10px_#ff4655]"
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 35,
                          }}
                        />
                      )}
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            isActive ? "text-[#ff4655]" : "text-slate-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {item.count && (
                        <span className="text-[9.5px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-slate-400 border border-white/[0.06]">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 3. Tools & Utilities (AT THE VERY BOTTOM) */}
              <div className="space-y-1 pt-1 border-t border-white/[0.05]">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-slate-400 px-3 block mb-1">
                  Tools & Utilities
                </span>
                {navTools.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full relative flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                        isActive
                          ? "bg-[#ff4655]/15 text-white border border-[#ff4655]/30 shadow-[0_0_15px_rgba(255,70,85,0.15)]"
                          : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]"
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="active-nav-bar"
                          className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#ff4655] rounded-r shadow-[0_0_10px_#ff4655]"
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 35,
                          }}
                        />
                      )}
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            isActive ? "text-[#ff4655]" : "text-slate-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span
                          className={`text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded border ${
                            isActive
                              ? "bg-red-500/20 text-red-300 border-red-500/30"
                              : "bg-white/[0.03] text-slate-500 border-white/[0.05]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        <main className="flex-1 flex flex-col bg-[#080b12] overflow-y-auto">
          <header className="w-full px-6 lg:px-8 py-3 flex items-center justify-between border-b border-white/[0.08] bg-[#0c101a]/80 backdrop-blur-md sticky top-0 z-20">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <span className="text-[#ff4655] font-extrabold uppercase tracking-wider text-[11px]">
                  VALORANT
                </span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-200 uppercase tracking-wider text-[11px] font-bold">
                  {getActiveTabTitle()}
                </span>
              </div>

              <GameProcessStatus game="valorant" />
            </div>
          </header>

          <div className="p-6 lg:p-8 max-w-[1500px]">{renderTabContent()}</div>
        </main>
      </div>
    </div>
  );
};
