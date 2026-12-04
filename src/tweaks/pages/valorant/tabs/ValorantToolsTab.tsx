import React, { useState } from "react";
import {
  Crosshair,
  Calculator,
  Copy,
  Check,
  Sparkles,
  ArrowRight,
  Shield,
  Layers,
  Terminal,
} from "lucide-react";

interface CrosshairPreset {
  player: string;
  team: string;
  color: string;
  code: string;
  description: string;
}

export const ValorantToolsTab: React.FC = () => {
  // Sensitivity state
  const [dpi, setDpi] = useState<number>(800);
  const [sens, setSens] = useState<number>(0.35);
  const [sourceGame, setSourceGame] = useState<"cs2" | "apex" | "overwatch">(
    "cs2",
  );
  const [sourceSens, setSourceSens] = useState<number>(1.11);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // eDPI calculation
  const edpi = Math.round(dpi * sens);
  const cm360 = (13854.55 / (dpi * sens * 3.1818)).toFixed(1);

  // Convert source game to Valorant
  // Valorant = CS2 / 3.181818
  // Valorant = Apex / 3.181818
  // Valorant = Overwatch / 10.60
  const convertedSens = (
    sourceGame === "overwatch" ? sourceSens / 10.6 : sourceSens / 3.181818
  ).toFixed(3);

  const crosshairs: CrosshairPreset[] = [
    {
      player: "TenZ",
      team: "Sentinels",
      color: "Cyan",
      code: "0;s;1;P;c;5;h;0;m;1;0l;4;0o;2;0a;1;0f;0;1b;0;S;c;4;o;1",
      description:
        "Classic Cyan 1-4-2-0 compact crosshair with high visibility.",
    },
    {
      player: "Aspas",
      team: "Leviatán",
      color: "White",
      code: "0;P;c;5;o;1;d;1;z;3;f;0;0b;0;1b;0",
      description:
        "Clean Center Dot with thin black outline for precise one-taps.",
    },
    {
      player: "Derke",
      team: "Fnatic",
      color: "White",
      code: "0;s;1;P;o;1;d;1;f;0;s;0;0t;0;0l;0;0v;0;0o;0;0a;0;0f;0;1t;0;1l;0;1v;0;1g;0;1o;0;1a;0;1m;0;1f;0;S;d;0",
      description: "Ultra-small white dot with outline.",
    },
    {
      player: "Demon1",
      team: "NRG",
      color: "White",
      code: "0;s;1;P;o;1;d;1;m;1;0b;0;1b;0",
      description: "Minimalist clean 1-2-1-0 dot style.",
    },
    {
      player: "Boaster",
      team: "Fnatic",
      color: "Green",
      code: "0;s;1;P;c;1;o;1;d;1;0b;0;1b;0;S;c;1;o;1",
      description: "High contrast neon green dot for holding angles.",
    },
  ];

  const handleCopyCrosshair = (code: string, player: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(player);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
          <Crosshair className="w-6 h-6 text-cyan-400" />
          <span>Valorant Pro Tools & Utilities</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Sensitivity and eDPI conversion, pro player crosshair codes, and
          resolution field-of-view benchmarks.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 sm:p-6 rounded-2xl bg-[#090d18] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.06]">
            <Calculator className="w-5 h-5 text-cyan-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              eDPI & 360° Distance Calculator
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Mouse DPI:
              </label>
              <input
                type="number"
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value) || 800)}
                className="w-full h-10 px-3 rounded-xl bg-[#0c101c] border border-white/[0.09] text-xs font-mono font-bold text-white focus:outline-none focus:border-cyan-500/50"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                In-Game Sens:
              </label>
              <input
                type="number"
                step="0.01"
                value={sens}
                onChange={(e) => setSens(Number(e.target.value) || 0.1)}
                className="w-full h-10 px-3 rounded-xl bg-[#0c101c] border border-white/[0.09] text-xs font-mono font-bold text-white focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0c101c] border border-white/[0.06] grid grid-cols-2 gap-3 text-center">
            <div>
              <span className="text-[10.5px] font-mono uppercase text-slate-400 block">
                Calculated eDPI
              </span>
              <span className="text-2xl font-black text-cyan-300 font-mono mt-0.5 block">
                {edpi}
              </span>
              <span className="text-[10px] text-slate-500">
                {edpi < 200
                  ? "Low Sens (Arm)"
                  : edpi <= 350
                    ? "Pro Standard (Hybrid)"
                    : "High Sens (Wrist)"}
              </span>
            </div>
            <div>
              <span className="text-[10.5px] font-mono uppercase text-slate-400 block">
                cm / 360° Turn
              </span>
              <span className="text-2xl font-black text-white font-mono mt-0.5 block">
                {cm360} cm
              </span>
              <span className="text-[10px] text-slate-500">
                Physical Mousepad Travel
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <span className="text-xs font-bold text-slate-300">
              Convert from other FPS:
            </span>
            <div className="flex items-center gap-2">
              <select
                value={sourceGame}
                onChange={(e) => setSourceGame(e.target.value as any)}
                className="h-9 px-2.5 rounded-lg bg-[#0c101c] border border-white/[0.09] text-xs text-slate-300 font-semibold focus:outline-none"
              >
                <option value="cs2">CS2 / CS:GO</option>
                <option value="apex">Apex Legends</option>
                <option value="overwatch">Overwatch 2</option>
              </select>

              <input
                type="number"
                step="0.05"
                value={sourceSens}
                onChange={(e) => setSourceSens(Number(e.target.value) || 1)}
                className="w-20 h-9 px-2.5 rounded-lg bg-[#0c101c] border border-white/[0.09] text-xs font-mono text-white text-center"
              />

              <ArrowRight className="w-4 h-4 text-slate-500" />

              <div className="flex-1 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-xs font-mono font-bold text-cyan-300 flex items-center justify-between">
                <span>VALORANT Sens:</span>
                <span className="text-sm">{convertedSens}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 rounded-2xl bg-[#090d18] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2.5">
              <Crosshair className="w-5 h-5 text-cyan-400" />
              <h2 className="text-sm sm:text-base font-bold text-white">
                Pro Player Crosshair Codes
              </h2>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              1-Click Import
            </span>
          </div>

          <div className="space-y-2 max-h-[290px] overflow-y-auto custom-scrollbar pr-1">
            {crosshairs.map((c, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-[#0c101c] border border-white/[0.06] flex items-center justify-between gap-3 hover:border-white/10 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {c.player}
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400 px-1.5 py-0.2 rounded bg-cyan-500/10 border border-cyan-500/20">
                      {c.team}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {c.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyCrosshair(c.code, c.player)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    copiedCode === c.player
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "bg-white/[0.05] hover:bg-[#0066ff] text-slate-300 hover:text-white border border-white/[0.08]"
                  }`}
                >
                  {copiedCode === c.player ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 italic">
            In Valorant: Settings &gt; Crosshair &gt; Import Profile Code (Down
            Arrow icon).
          </p>
        </div>
      </div>
    </div>
  );
};
