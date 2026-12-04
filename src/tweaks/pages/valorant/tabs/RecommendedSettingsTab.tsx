import React, { useState } from "react";
import { SlidersHorizontal, Copy, Check, Download } from "lucide-react";

export const RecommendedSettingsTab: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const rawGuideText = `================================================================================
          VALORANT PRO ESPORTS RECOMMENDED CONFIGURATION & SETTINGS
================================================================================

[ 1. DISPLAY & RESOLUTION ]
--------------------------------------------------------------------------------
• Display Mode                  : Fullscreen Exclusive
  - Reason                      : Bypasses Windows Desktop Window Manager (DWM) composition layer for the absolute lowest input latency.

• Resolution                    : Native Monitor Resolution (e.g. 1920x1080 / 2560x1440 @ Max Hz)
  - Reason                      : True 1:1 pixel mapping. Avoids GPU/monitor scaler lag.

• Aspect Ratio Method           : Letterbox / Fill (16:9)
  - Reason                      : Valorant enforces horizontal FOV locked at 103 degrees regardless of 4:3 stretched resolutions.

• Limit FPS Always              : Off
• Limit FPS in Menus            : On (60 FPS)
• Limit FPS in Background       : On (30 FPS)
  - Reason                      : Prevents thermal build-up and coil whine in lobbies while delivering unlocked framerates in-match.


[ 2. GRAPHICS QUALITY ]
--------------------------------------------------------------------------------
• Multithreaded Rendering       : On
  - Reason                      : Distributes game logic, network interpolation, and render calls across all CPU performance threads. Essential.

• Material Quality              : Low
  - Reason                      : Removes distracting specular reflections and glossy map textures, improving agent outline visibility.

• Texture Quality               : Low
  - Reason                      : Reduces VRAM memory bandwidth pressure and speeds up texture paging during fast flicks.

• Detail Quality                : Low
  - Reason                      : Strips non-essential foliage, broken props, and ground trash for clearer crosshair placement.

• UI Quality                    : Low
  - Reason                      : Lowers CPU render overhead when killfeed, abilities, and scoreboards update in heavy rounds.

• Vignette                      : Off
  - Reason                      : Removes edge darkening gradient so corner vision and peripheral radar visibility remain bright.

• V-Sync                        : Off
  - Reason                      : V-Sync introduces 1-3 frames of buffer delay (~16ms-48ms input lag). Always leave off.

• Anti-Aliasing                 : None or MSAA 2x
  - Reason                      : MSAA 2x provides crisp edges without temporal blurring or ghosting. Avoid FXAA and TAA.

• Anisotropic Filtering         : 1x
  - Reason                      : Lowest GPU fillrate cost with negligible difference in tactical target identification.

• Improve Clarity               : Off
  - Reason                      : Adds a post-process sharpening filter that causes 1% low frametime spikes during smoke/molly executes.

• Experimental Sharpening       : Off
  - Reason                      : Post-processing overhead with no competitive gain.

• Bloom                         : Off
  - Reason                      : Disables muzzle flash glare and ability brightness flares that obstruct target tracking.

• Distortion                    : Off
  - Reason                      : Eliminates heat-wave visual warping around explosions, mollies, and orb smokes.

• Cast Shadows                  : Off
  - Reason                      : Weapon model shadows cost rendering cycles with zero gameplay information.


[ 3. INPUT & LATENCY OPTIMIZATIONS ]
--------------------------------------------------------------------------------
• NVIDIA Reflex Low Latency     : On + Boost
  - Reason                      : Pins GPU clocks at maximum boost state even in CPU-bound scenes, eliminating GPU render queue delay.

• Raw Input Buffer              : On
  - Reason                      : Bypasses Windows OS message queue, reading mouse hardware packets directly for 1000Hz - 8000Hz mice.

• Windows Pointer Precision     : Off (Enhance Pointer Precision Disabled in Control Panel)
  - Reason                      : Guarantees 1:1 linear mouse travel without dynamic acceleration curves.


[ 4. AUDIO & SPATIAL CUES ]
--------------------------------------------------------------------------------
• Speaker Configuration         : Stereo
  - Reason                      : Valorant audio engine is engineered and mixed natively for 2-channel stereo.

• Enable HRTF                   : On (when using stereo headphones)
  - Reason                      : Uses 3D binaural simulation to give accurate vertical (up/down) and distance sound localization.


[ 5. NETWORK BUFFERING ]
--------------------------------------------------------------------------------
• Network Buffering             : Minimum
  - Reason                      : Minimizes client-side interpolation delay on 128-tick servers for crisp instant hit confirmation.
================================================================================`;

  const handleCopy = () => {
    navigator.clipboard.writeText(rawGuideText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const blob = new Blob([rawGuideText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "valorant_esports_recommended_settings.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[#ff4655]" />
            <span>Recommended Esports Settings</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Clean text reference cheat-sheet used by Radiant & VCT Champions
            tournament players.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleDownload}
            className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-semibold text-slate-300 hover:text-white border border-white/[0.08] transition-all cursor-pointer flex items-center gap-1.5"
            title="Download settings text file"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export (.txt)</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-1.5 rounded-xl bg-[#ff4655] hover:bg-[#e03847] text-xs font-bold text-white transition-all cursor-pointer shadow-[0_0_15px_rgba(255,70,85,0.4)] flex items-center gap-1.5"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied to Clipboard" : "Copy All Text"}</span>
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 rounded-2xl bg-[#0c101a] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.4)] overflow-x-auto">
        <pre className="font-mono text-xs sm:text-[12.5px] leading-relaxed text-slate-300 whitespace-pre selection:bg-red-500/30 selection:text-white">
          {rawGuideText}
        </pre>
      </div>
    </div>
  );
};
