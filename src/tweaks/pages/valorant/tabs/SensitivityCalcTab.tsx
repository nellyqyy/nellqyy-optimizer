import React, { useState } from "react";
import {
  MousePointer,
  Calculator,
  ArrowRight,
  Sparkles,
  RotateCcw,
  Check,
  Crosshair,
  Gauge,
} from "lucide-react";

export const SensitivityCalcTab: React.FC = () => {
  const [dpi, setDpi] = useState<number>(800);
  const [sens, setSens] = useState<number>(0.35);

  // Conversion from other games
  const [sourceGame, setSourceGame] = useState<
    "cs2" | "apex" | "overwatch" | "r6" | "fortnite"
  >("cs2");
  const [sourceSens, setSourceSens] = useState<number>(1.11);

  // Calculations
  const edpi = Math.round(dpi * sens);
  // cm/360 formula for Valorant: (yaw = 0.07 deg/count)
  // cm = (360 / (dpi * sens * 0.07)) * 2.54 = 13062.85 / (dpi * sens)
  const cm360 = (13062.85 / (dpi * (sens || 0.01))).toFixed(1);
  const inches360 = (Number(cm360) / 2.54).toFixed(1);

  // Conversion multipliers to Valorant sens
  const getConvertedSens = (): string => {
    switch (sourceGame) {
      case "cs2":
      case "apex":
        return (sourceSens / 3.181818).toFixed(3);
      case "overwatch":
        return (sourceSens / 10.6).toFixed(3);
      case "r6":
        return (sourceSens * 0.03838).toFixed(3);
      case "fortnite":
        return (sourceSens * 0.0396).toFixed(3);
      default:
        return (sourceSens / 3.181818).toFixed(3);
    }
  };

  const handleApplyConverted = () => {
    const val = parseFloat(getConvertedSens());
    if (!isNaN(val)) {
      setSens(val);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/[0.08]">
        <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
          <MousePointer className="w-6 h-6 text-[#ff4655]" />
          <span>Sensitivity & eDPI Calculator</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Calculate effective DPI, 360° mousepad travel distance, and convert
          exact sensitivities between FPS games.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 sm:p-6 rounded-2xl bg-[#0c101a] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#ff4655]" />
              <h2 className="text-sm sm:text-base font-bold text-white">
                eDPI & Physical Travel
              </h2>
            </div>
            <span className="text-[10.5px] font-mono text-red-300 font-bold">
              Valorant 1:1 Scale
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                Mouse DPI (Hardware):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={dpi}
                  onChange={(e) =>
                    setDpi(Math.max(100, Number(e.target.value) || 800))
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[#080b12] border border-white/[0.09] text-sm font-mono font-bold text-white focus:outline-none focus:border-[#ff4655]/50"
                />
              </div>
              <div className="flex gap-1 mt-2">
                {[400, 800, 1600, 3200].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setDpi(v)}
                    className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-bold transition-colors cursor-pointer ${
                      dpi === v
                        ? "bg-red-500/20 text-red-300 border border-red-500/40"
                        : "bg-white/[0.04] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                In-Game Sensitivity:
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="5.0"
                value={sens}
                onChange={(e) => setSens(Number(e.target.value) || 0.1)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#080b12] border border-white/[0.09] text-sm font-mono font-bold text-white focus:outline-none focus:border-[#ff4655]/50"
              />
              <div className="flex gap-1 mt-2">
                {[0.25, 0.35, 0.45, 0.55].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSens(v)}
                    className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-bold transition-colors cursor-pointer ${
                      sens === v
                        ? "bg-red-500/20 text-red-300 border border-red-500/40"
                        : "bg-white/[0.04] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#080b12] border border-white/[0.06] grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Calculated eDPI
              </span>
              <span className="text-2xl font-black text-[#ff4655] font-mono mt-0.5 block">
                {edpi}
              </span>
              <span className="text-[10px] text-slate-400 font-semibold">
                {edpi < 200
                  ? "Arm Aim (Low)"
                  : edpi <= 320
                    ? "Pro Standard"
                    : "Wrist Aim (High)"}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                cm / 360° Turn
              </span>
              <span className="text-2xl font-black text-white font-mono mt-0.5 block">
                {cm360} cm
              </span>
              <span className="text-[10px] text-slate-400 font-semibold">
                Mousepad Travel
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Inches / 360°
              </span>
              <span className="text-2xl font-black text-slate-300 font-mono mt-0.5 block">
                {inches360} in
              </span>
              <span className="text-[10px] text-slate-400 font-semibold">
                Imperial Distance
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 rounded-2xl bg-[#0c101a] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Gauge className="w-5 h-5 text-[#ff4655]" />
              <h2 className="text-sm sm:text-base font-bold text-white">
                Cross-Game Sens Converter
              </h2>
            </div>
            <span className="text-[10.5px] font-mono text-slate-400">
              Direct FOV Match
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                Convert From:
              </label>
              <select
                value={sourceGame}
                onChange={(e) => setSourceGame(e.target.value as any)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#080b12] border border-white/[0.09] text-xs font-semibold text-white focus:outline-none focus:border-[#ff4655]/50"
              >
                <option value="cs2">Counter-Strike 2 / CS:GO (103° FOV)</option>
                <option value="apex">Apex Legends (Source Engine)</option>
                <option value="overwatch">Overwatch 2</option>
                <option value="r6">
                  Rainbow Six Siege (Default 50 Multiplier)
                </option>
                <option value="fortnite">Fortnite (Slider %)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                Source Game Sensitivity:
              </label>
              <input
                type="number"
                step="0.01"
                value={sourceSens}
                onChange={(e) => setSourceSens(Number(e.target.value) || 1)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#080b12] border border-white/[0.09] text-sm font-mono font-bold text-white focus:outline-none focus:border-[#ff4655]/50"
              />
            </div>

            <div className="p-4 rounded-xl bg-gradient-to-r from-red-950/40 to-[#0c101a] border border-[#ff4655]/30 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Exact Valorant Sensitivity:
                </span>
                <span className="text-3xl font-black text-[#ff4655] font-mono tracking-tight">
                  {getConvertedSens()}
                </span>
              </div>

              <button
                type="button"
                onClick={handleApplyConverted}
                className="px-4 py-2 rounded-xl bg-[#ff4655] hover:bg-[#e03847] text-xs font-bold text-white transition-all cursor-pointer shadow-[0_0_15px_rgba(255,70,85,0.4)] flex items-center gap-1.5"
              >
                <span>Use in Calc</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080b12] border border-white/[0.04] text-[11px] text-slate-400 leading-relaxed">
            Valorant enforces a locked horizontal FOV of 103° (equivalent to 71°
            vertical). Converting directly maintains 1:1 muscle memory flicks
            across monitors.
          </div>
        </div>
      </div>
    </div>
  );
};
