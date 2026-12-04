import { SiegeSaveBar } from "../components/SiegeSaveBar";
import React, { useState } from "react";
import { Copy, Download, Check, AlertTriangle, Info } from "lucide-react";
import { SiegeDisplaySettings } from "../types";
import { useToast } from "../components/ToastContext";
import {
  useSiegeConfig,
  DEFAULT_SIEGE_DISPLAY,
} from "../components/SiegeConfigContext";

export { DEFAULT_SIEGE_DISPLAY };

export const SiegeDisplayTab: React.FC = () => {
  const { showToast } = useToast();
  const { display, updateDisplay, iniText, loaded, busy } = useSiegeConfig();
  const [copied, setCopied] = useState<boolean>(false);

  const handleUpdate = <K extends keyof SiegeDisplaySettings>(
    key: K,
    value: SiegeDisplaySettings[K],
  ) => {
    updateDisplay(key, value);

    if (key === "vsync" && value !== "off") {
      showToast({
        type: "warning",
        title: "Caution: V-Sync Adds Input Lag",
        message:
          "V-Sync reduces tearing and may increase input latency; results depend on your display and frame rate.",
        duration: 4000,
      });
    } else if (key === "displayMode" && value !== "fullscreen") {
      showToast({
        type: "warning",
        title: "Caution: Windowed Mode Increases Latency",
        message:
          "Borderless and Windowed modes route frames through Windows DWM compositor. Use Exclusive Fullscreen for lowest input lag.",
        duration: 4000,
      });
    }
  };

  const setProAspect = (
    ratio: SiegeDisplaySettings["aspectRatio"],
    fovVal: number,
  ) => {
    updateDisplay("aspectRatio", ratio);
    updateDisplay("fov", fovVal);
  };

  const handleCopyIni = async () => {
    try {
      await navigator.clipboard.writeText(iniText);
    } catch {
      showToast({
        type: "danger",
        title: "Copy failed",
        message: "Could not access the clipboard.",
        duration: 3000,
      });
      return;
    }
    setCopied(true);
    showToast({
      type: "success",
      title: "Settings draft copied",
      message:
        "Draft copied. Use the GameSettings.ini tab to apply it to your profile.",
      duration: 3000,
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadIni = () => {
    const blob = new Blob([iniText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Nellqyy-settings-draft.ini";
    a.click();
    URL.revokeObjectURL(url);
    showToast({
      type: "success",
      title: "Settings draft downloaded",
      message: "Downloaded an optional settings draft.",
      duration: 3000,
    });
  };

  return (
    <div className="space-y-6">
      <SiegeSaveBar />
      <fieldset disabled={!loaded || busy} className="contents">
        <div className="p-4 rounded-xl bg-[#0c101b] border border-white/[0.08] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Aspect Ratio Presets
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Siege supports stretched aspect ratios directly in-game without
              changing Windows desktop resolution.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              aria-label="4:3 Stretched 84 FOV"
              onClick={() => setProAspect("4:3", 84)}
              className={`p-3 text-left border rounded-lg transition-all cursor-pointer relative ${
                display.aspectRatio === "4:3" && display.fov === 84
                  ? "border-[#ff3d2c] bg-red-950/20 text-white shadow-[0_0_12px_rgba(255,61,44,0.25)] border-b-2 border-b-[#ff3d2c]"
                  : "border-white/[0.08] bg-[#0c101b] text-slate-300 hover:border-white/[0.25] hover:bg-[#121725]"
              }`}
            >
              <div className="font-bold text-xs text-white uppercase tracking-wider">
                4:3 Stretched (84 FOV)
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Shaiiko / Most Pros
              </div>
            </button>

            <button
              type="button"
              aria-label="4:3 Stretched 83 FOV"
              onClick={() => setProAspect("4:3", 83)}
              className={`p-3 text-left border rounded-lg transition-all cursor-pointer relative ${
                display.aspectRatio === "4:3" && display.fov === 83
                  ? "border-[#ff3d2c] bg-red-950/20 text-white shadow-[0_0_12px_rgba(255,61,44,0.25)] border-b-2 border-b-[#ff3d2c]"
                  : "border-white/[0.08] bg-[#0c101b] text-slate-300 hover:border-white/[0.25] hover:bg-[#121725]"
              }`}
            >
              <div className="font-bold text-xs text-white uppercase tracking-wider">
                4:3 Stretched (83 FOV)
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Beaulo</div>
            </button>

            <button
              type="button"
              aria-label="16:10 Stretched 84 FOV"
              onClick={() => setProAspect("16:10", 84)}
              className={`p-3 text-left border rounded-lg transition-all cursor-pointer relative ${
                display.aspectRatio === "16:10"
                  ? "border-[#ff3d2c] bg-red-950/20 text-white shadow-[0_0_12px_rgba(255,61,44,0.25)] border-b-2 border-b-[#ff3d2c]"
                  : "border-white/[0.08] bg-[#0c101b] text-slate-300 hover:border-white/[0.25] hover:bg-[#121725]"
              }`}
            >
              <div className="font-bold text-xs text-white uppercase tracking-wider">
                16:10 Stretched (84 FOV)
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                CTZN / Mild Stretch
              </div>
            </button>

            <button
              type="button"
              aria-label="16:9 Native 90 FOV"
              onClick={() => setProAspect("16:9", 90)}
              className={`p-3 text-left border rounded-lg transition-all cursor-pointer relative ${
                display.aspectRatio === "16:9"
                  ? "border-[#ff3d2c] bg-red-950/20 text-white shadow-[0_0_12px_rgba(255,61,44,0.25)] border-b-2 border-b-[#ff3d2c]"
                  : "border-white/[0.08] bg-[#0c101b] text-slate-300 hover:border-white/[0.25] hover:bg-[#121725]"
              }`}
            >
              <div className="font-bold text-xs text-white uppercase tracking-wider">
                16:9 Native (90 FOV)
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Standard Unstretched
              </div>
            </button>
          </div>
        </div>

        {(display.vsync !== "off" || display.displayMode !== "fullscreen") && (
          <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 flex items-start gap-3 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-amber-300 block">
                Input Latency Warning
              </span>
              <p className="text-amber-200/90 text-[11.5px] leading-relaxed">
                {display.vsync !== "off" && (
                  <span className="block">
                    • <strong>V-Sync Enabled:</strong> May increase input
                    latency while reducing tearing. Compare both modes on your
                    display.
                  </span>
                )}
                {display.displayMode !== "fullscreen" && (
                  <span className="block mt-0.5">
                    • <strong>Non-Exclusive Display:</strong> Compare Fullscreen
                    and Borderless on your system; behavior depends on Windows,
                    the game and your display.
                  </span>
                )}
              </p>
              <div className="flex gap-2 pt-1">
                {display.vsync !== "off" && (
                  <button
                    type="button"
                    onClick={() => handleUpdate("vsync", "off")}
                    className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold cursor-pointer border border-amber-500/30"
                  >
                    Turn Off V-Sync
                  </button>
                )}
                {display.displayMode !== "fullscreen" && (
                  <button
                    type="button"
                    onClick={() => handleUpdate("displayMode", "fullscreen")}
                    className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold cursor-pointer border border-amber-500/30"
                  >
                    Switch to Fullscreen
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#0c101b] border border-white/[0.08] space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Screen & Aspect
            </h3>

            <div className="space-y-1">
              <span className="text-xs text-white font-medium block">
                Display Mode
              </span>
              <select
                value={display.displayMode}
                onChange={(e) =>
                  handleUpdate("displayMode", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="fullscreen">
                  Fullscreen (Exclusive - Lowest Latency)
                </option>
                <option value="borderless">Borderless Windowed</option>
                <option value="windowed">Windowed</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">Aspect Ratio</span>
                <span className="text-slate-400">In-engine stretch</span>
              </div>
              <select
                value={display.aspectRatio}
                onChange={(e) =>
                  handleUpdate("aspectRatio", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="auto">Display default</option>
                <option value="resolution">Resolution aspect</option>
                <option value="21:9">21:9</option>
                <option value="4:3">
                  4:3 (Most Popular - Wider Character Models)
                </option>
                <option value="16:10">16:10 (Moderate Stretch)</option>
                <option value="3:2">3:2 (Aggressive Stretch)</option>
                <option value="16:9">16:9 (Native Aspect)</option>
                <option value="5:4">5:4 (Max Stretch)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">
                  Field of View (FOV)
                </span>
                <span className="font-mono text-white font-bold">
                  {display.fov}
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={90}
                step={1}
                value={display.fov}
                onChange={(e) => handleUpdate("fov", Number(e.target.value))}
                className="w-full accent-[#f59e0b] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>60 (Zoomed)</span>
                <span>84 (Pro Standard)</span>
                <span>90 (Max Peripherals)</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0c101b] border border-white/[0.08] space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Refresh Rate & Latency
            </h3>

            <div className="space-y-1">
              <span className="text-xs text-white font-medium block">
                Refresh Rate
              </span>
              <select
                aria-label="Refresh rate"
                value={display.refreshRate}
                onChange={(e) =>
                  handleUpdate("refreshRate", Number(e.target.value))
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value={0}>Automatic (game chooses)</option>
                <option value={75}>75 Hz</option>
                <option value={120}>120 Hz</option>
                <option value={165}>165 Hz</option>
                <option value={180}>180 Hz</option>
                <option value={280}>280 Hz</option>
                <option value={540}>540 Hz</option>
                <option value={480}>480 Hz (OLED)</option>
                <option value={360}>360 Hz</option>
                <option value={240}>240 Hz</option>
                <option value={144}>144 Hz</option>
                <option value={60}>60 Hz</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">
                  NVIDIA Reflex Low Latency
                </span>
                <span className="text-[#f59e0b] text-[11px]">
                  On + Boost recommended
                </span>
              </div>
              <select
                value={display.nvidiaReflex}
                onChange={(e) =>
                  handleUpdate("nvidiaReflex", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="boost">
                  On + Boost (Prevents GPU down-clocking)
                </option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">V-Sync</span>
                <span className="text-[11px] text-slate-400">
                  Always keep off in shooters
                </span>
              </div>
              <select
                value={display.vsync}
                onChange={(e) => handleUpdate("vsync", e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="off">Off (Lowest Latency)</option>
                <option value="1-frame">1 Frame (Introduces Lag)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">
                  Brightness Calibration
                </span>
                <span className="font-mono text-white">
                  {display.brightness}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={2}
                value={display.brightness}
                onChange={(e) =>
                  handleUpdate("brightness", Number(e.target.value))
                }
                className="w-full accent-[#f59e0b] cursor-pointer"
              />
              <span className="text-[10px] text-slate-500 block">
                60% is standard for clear visibility in dark basement corners
                (Bank, Oregon, Clubhouse).
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleCopyIni}
            className="px-4 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-200 transition-colors cursor-pointer flex items-center gap-2 border border-white/[0.08]"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy Display Block"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadIni}
            className="px-4 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-black font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export settings preview</span>
          </button>
        </div>
      </fieldset>
    </div>
  );
};
