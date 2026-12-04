import { RobloxTools } from "./RobloxTools";
import React from "react";
import { ArrowLeft } from "lucide-react";
import { GameItem } from "../../../components/data/games";
import { OptimizationPanel } from "../../../components/OptimizationPanel";
import { GameProcessStatus } from "../../../components/GameProcessStatus";
export const RobloxDashboard: React.FC<{
  onBackToLibrary: () => void;
  game?: GameItem;
}> = ({ onBackToLibrary }) => (
  <div className="min-h-screen bg-[#07080c] text-slate-200">
    <header className="border-b border-white/10 bg-[#101218] p-6">
      <div className="max-w-6xl mx-auto flex justify-between items-center">
        <div className="flex gap-5 items-center">
          <button
            onClick={onBackToLibrary}
            className="text-sm flex items-center gap-2"
          >
            <ArrowLeft size={16} />
            Library
          </button>
          <h1 className="font-bold text-xl">
            Roblox <span className="text-[#ff4d57]">Optimizer</span>
          </h1>
        </div>
        <GameProcessStatus game="roblox" />
      </div>
    </header>
    <main className="max-w-6xl mx-auto p-6">
      <OptimizationPanel game="roblox" />
      <RobloxTools />
      <p className="text-xs text-slate-500 mt-6">
        Use Roblox’s in-game Maximum Frame Rate setting for FPS control.
        Unsupported network and rendering FastFlags are not applied.
      </p>
    </main>
  </div>
);
