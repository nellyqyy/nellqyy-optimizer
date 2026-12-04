import { SiegeSaveBar } from "../components/SiegeSaveBar";
import React, { useState } from "react";
import {
  Copy,
  Download,
  Check,
  AlertTriangle,
  AlertCircle,
  Info,
} from "lucide-react";
import { SiegeGraphicsSettings } from "../types";
import { useToast } from "../components/ToastContext";
import {
  useSiegeConfig,
  DEFAULT_SIEGE_GRAPHICS,
} from "../components/SiegeConfigContext";

export { DEFAULT_SIEGE_GRAPHICS };

export const SiegeGraphicsTab: React.FC = () => {
  const { showToast } = useToast();
  const {
    graphics: settings,
    setGraphics,
    updateGraphics,
    iniText,
    loaded,
    busy,
  } = useSiegeConfig();
  const [copied, setCopied] = useState<boolean>(false);

  const handleUpdate = <K extends keyof SiegeGraphicsSettings>(
    key: K,
    value: SiegeGraphicsSettings[K],
  ) => {
    updateGraphics(key, value);

    if (key === "shadowQuality" && value === "low") {
      showToast({
        type: "warning",
        title: "Caution: Player Shadows Disabled",
        message:
          "Setting Shadows to Low turns off enemy player shadows, giving opponents an advantage.",
        duration: 4000,
      });
    } else if (key === "lodQuality" && value === "low") {
      showToast({
        type: "warning",
        title: "Caution: Aggressive Mesh Pop-in",
        message:
          "Low LOD can make distant enemy heads and drones pop into view late.",
        duration: 3500,
      });
    }
  };

  const applyPreset = (
    presetType: "competitive" | "tournament-360" | "ultra-fidelity",
  ) => {
    if (presetType === "competitive") {
      setGraphics({
        ...DEFAULT_SIEGE_GRAPHICS,
        overallPreset: "competitive",
      });
      showToast({
        type: "success",
        title: "Competitive Draft Selected",
        message:
          "Low graphics settings selected. Click Save changes to write this choice to your profile.",
        duration: 3500,
      });
    } else if (presetType === "tournament-360") {
      setGraphics({
        ...DEFAULT_SIEGE_GRAPHICS,
        overallPreset: "tournament-360",
        antiAliasing: "off",
      });
      showToast({
        type: "info",
        title: "Max FPS Draft Selected",
        message:
          "Anti-Aliasing Off for raw raster clarity and minimum render latency. Click Save changes to write this choice to your profile.",
        duration: 3500,
      });
    } else {
      setGraphics({
        ...DEFAULT_SIEGE_GRAPHICS,
        overallPreset: "ultra-fidelity",
        textureQuality: "high",
        shadowQuality: "high",
      });
      showToast({
        type: "info",
        title: "High Quality Draft Selected",
        message:
          "Enhanced textures and high-resolution shadows for casual play. Click Save changes to write this choice to your profile.",
        duration: 3500,
      });
    }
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
      message: "Copied an optional settings draft.",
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#0c101b] border border-white/[0.08]">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Graphics Presets
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Quickly load optional graphics drafts.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              aria-label="Competitive"
              data-innertext="Competitive (Recommended)"
              data-ccm-m="buttonMaster"
              onClick={() => applyPreset("competitive")}
              className={`filter__side !py-1.5 !px-3 !text-xs ${
                settings.overallPreset === "competitive"
                  ? "is-active side-attacker"
                  : ""
              }`}
            >
              <span
                className="text"
                data-innertext="Competitive (Recommended)"
                data-ccm-l="button"
                data-ccf-l="buttonText"
              >
                Competitive (Recommended)
              </span>
            </button>
            <button
              type="button"
              aria-label="Max FPS"
              data-innertext="Max FPS (AA Off)"
              data-ccm-m="buttonMaster"
              onClick={() => applyPreset("tournament-360")}
              className={`filter__side !py-1.5 !px-3 !text-xs ${
                settings.overallPreset === "tournament-360"
                  ? "is-active side-attacker"
                  : ""
              }`}
            >
              <span
                className="text"
                data-innertext="Max FPS (AA Off)"
                data-ccm-l="button"
                data-ccf-l="buttonText"
              >
                Max FPS (AA Off)
              </span>
            </button>
            <button
              type="button"
              aria-label="High Quality"
              data-innertext="High Quality"
              data-ccm-m="buttonMaster"
              onClick={() => applyPreset("ultra-fidelity")}
              className={`filter__side !py-1.5 !px-3 !text-xs ${
                settings.overallPreset === "ultra-fidelity"
                  ? "is-active side-attacker"
                  : ""
              }`}
            >
              <span
                className="text"
                data-innertext="High Quality"
                data-ccm-l="button"
                data-ccf-l="buttonText"
              >
                High Quality
              </span>
            </button>
          </div>
        </div>

        {settings.shadowQuality === "low" && (
          <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 flex items-start gap-3 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-amber-300 block">
                Competitive Trap Detected: Low Shadows Disables Player Shadows
              </span>
              <p className="text-amber-200/90 text-[11.5px] leading-relaxed">
                In Rainbow Six Siege, setting Shadow Quality to{" "}
                <strong>Low</strong> completely turns off enemy player shadows.
                Enemies peeking around corners will see your shadow cast across
                the doorway before you see them, but you will not see theirs.
              </p>
              <button
                type="button"
                onClick={() => handleUpdate("shadowQuality", "medium")}
                className="mt-1 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold cursor-pointer border border-amber-500/30"
              >
                Fix: Switch to Medium Shadows
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#0c101b] border border-white/[0.08] space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Render Quality
            </h3>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">Shadow Quality</span>
                <span className="text-[11px] text-[#f59e0b]">
                  Medium casts player shadows
                </span>
              </div>
              <select
                value={settings.shadowQuality}
                onChange={(e) =>
                  handleUpdate("shadowQuality", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="medium">
                  Medium (Recommended - Enemy shadows visible)
                </option>
                <option value="low">
                  Low (Disables player shadows - Competitive Disadvantage)
                </option>
                <option value="high">High (Higher resolution shadows)</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">LOD Quality</span>
                <span className="text-[11px] text-[#f59e0b]">
                  Ultra stops distance pop-in
                </span>
              </div>
              <select
                value={settings.lodQuality}
                onChange={(e) =>
                  handleUpdate("lodQuality", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="ultra">Ultra</option>
                <option value="medium">Medium</option>
                <option value="low">
                  Low (Aggressive mesh simplification)
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">
                  Texture Filtering
                </span>
                <span className="text-[11px] text-slate-400">
                  Higher filtering improves angled texture detail; performance
                  cost varies
                </span>
              </div>
              <select
                value={settings.textureFiltering}
                onChange={(e) =>
                  handleUpdate("textureFiltering", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="aniso-16x">Anisotropic 16x (Recommended)</option>
                <option value="aniso-8x">Anisotropic 8x</option>
                <option value="aniso-4x">Anisotropic 4x</option>
                <option value="linear">Linear</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">Texture Quality</span>
                <span className="text-[11px] text-slate-400">
                  Low saves VRAM
                </span>
              </div>
              <select
                value={settings.textureQuality}
                onChange={(e) =>
                  handleUpdate("textureQuality", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="low">Low (Lower texture memory use)</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="very-high">Very High</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0c101b] border border-white/[0.08] space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Anti-Aliasing & Post-Processing
            </h3>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">
                  Anti-Aliasing Method
                </span>
                <span className="text-[11px] text-slate-400">T-AA or Off</span>
              </div>
              <select
                value={settings.antiAliasing}
                onChange={(e) =>
                  handleUpdate("antiAliasing", e.target.value as any)
                }
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-white text-xs focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="off">Off (No edge smoothing)</option>
                <option value="t-aa">T-AA</option>
                <option value="t-aa-2x">T-AA 2×</option>
                <option value="t-aa-4x">T-AA 4×</option>
              </select>
            </div>

            {settings.antiAliasing === "t-aa" && (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white font-medium">
                      Render Scaling
                    </span>
                    <span className="text-slate-400 font-mono">
                      {settings.renderScaling}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={5}
                    value={settings.renderScaling}
                    onChange={(e) =>
                      handleUpdate("renderScaling", Number(e.target.value))
                    }
                    className="w-full accent-[#f59e0b] cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white font-medium">
                      T-AA Sharpness
                    </span>
                    <span className="text-slate-400 font-mono">
                      {settings.taaSharpness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.taaSharpness}
                    onChange={(e) =>
                      handleUpdate("taaSharpness", Number(e.target.value))
                    }
                    className="w-full accent-[#f59e0b] cursor-pointer"
                  />
                </div>
              </>
            )}

            <div className="pt-2 border-t border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Ambient Occlusion</span>
                <span className="text-slate-500 font-mono">
                  {settings.ambientOcclusion}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Lens Effects & Bloom</span>
                <span className="text-slate-500 font-mono">
                  {settings.lensEffects}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Zoom-In Depth of Field</span>
                <span className="text-slate-500 font-mono">
                  {settings.zoomDof ? "On" : "Off"}
                </span>
              </div>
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
            <span>{copied ? "Copied" : "Copy INI Snippet"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadIni}
            className="px-4 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-black font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download settings draft</span>
          </button>
        </div>
      </fieldset>
    </div>
  );
};
