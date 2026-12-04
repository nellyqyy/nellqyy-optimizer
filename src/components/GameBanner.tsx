import {
  Box,
  Plane,
  Axe,
  Flame,
  Triangle,
  Target,
  Crosshair,
  Trees,
  Shield,
  Video,
  Swords,
} from "lucide-react";
import React from "react";
import additional from "../../shared/game-library.json";
import type { GameItem } from "./data/games";

interface GameBannerProps {
  bannerType: GameItem["bannerType"];
  compact?: boolean;
}

export const GameBanner: React.FC<GameBannerProps> = ({
  bannerType,
  compact = false,
}) => {
  const extra = additional.find((g) => g.id === bannerType);
  const [pngUnavailable, setPngUnavailable] = React.useState(false);
  const pngName = bannerType === "r6" ? "siege" : bannerType;
  if (
    extra &&
    ["journal", "garage", "arena", "field"].includes(extra.theme || "")
  )
    return (
      <div className={"studio-cover " + (compact ? "small" : "")}>
        <img
          loading="lazy"
          src={import.meta.env.BASE_URL + "studio/" + bannerType + ".webp"}
          alt={extra.name}
        />
      </div>
    );
  if (
    ["fortnite", "cs2", "breakpoint", "dayz", "wardogs", "bodycam"].includes(
      bannerType,
    )
  ) {
    return (
      <div
        className={`w-full ${compact ? "h-full" : "h-[210px] sm:h-[230px]"} bg-black flex items-center justify-center overflow-hidden`}
      >
        <img
          src={`${import.meta.env.BASE_URL}game-art/${bannerType}.${bannerType === "fortnite" ? "svg" : "png"}`}
          alt={`${extra?.name || bannerType} logo`}
          className={`w-full h-full game-brand-logo game-brand-${bannerType}`}
          style={compact ? { padding: 4 } : undefined}
        />
      </div>
    );
  }
  if (!pngUnavailable && bannerType !== "roblox") {
    const alt =
      extra?.name ||
      (
        {
          roblox: "Roblox",
          valorant: "Valorant",
          r6: "Rainbow Six Siege",
        } as Record<string, string>
      )[bannerType] ||
      bannerType;
    return (
      <div
        className={`w-full ${compact ? "h-full" : "h-[210px] sm:h-[230px]"} bg-black flex items-center justify-center overflow-hidden`}
      >
        <img
          src={`${import.meta.env.BASE_URL}game-art/${pngName}.${["r6", "valorant"].includes(bannerType) ? "jpg" : "png"}`}
          alt={`${alt} logo`}
          onError={() => setPngUnavailable(true)}
          className={`w-full h-full object-contain transition-transform duration-300 group-hover:scale-105 ${["eldenring", "tsushima", "fc27", "mw4", "dota2", "tarkov"].includes(bannerType) ? "season-brand-logo" : ""}`}
        />
      </div>
    );
  }
  if (
    extra &&
    ["fortnite", "cs2", "breakpoint", "dayz", "wardogs", "bodycam"].includes(
      extra.id,
    )
  ) {
    const icons: Record<string, any> = {
      fortnite: Box,
      cs2: Crosshair,
      breakpoint: Shield,
      dayz: Trees,
      wardogs: Swords,
      bodycam: Video,
    };
    const Icon = icons[extra.id];
    return (
      <div
        className={`library-game-mark mark-${extra.id} ${compact ? "compact" : ""}`}
        style={{ color: extra.accent, background: "#151a21" }}
      >
        <Icon strokeWidth={1.3} />
        {!compact && (
          <>
            <strong>{extra.name}</strong>
            <span>GAME SCRIPTS & SETUP</span>
          </>
        )}
      </div>
    );
  }
  if (extra) {
    const Icon =
      extra.id === "minecraft"
        ? Box
        : extra.id === "rust"
          ? Axe
          : extra.id === "dbd"
            ? Flame
            : extra.id === "apex"
              ? Triangle
              : extra.id === "cod"
                ? Target
                : Plane;
    return (
      <div
        className={`library-game-mark mark-${extra.id} ${compact ? "compact" : ""}`}
      >
        <Icon strokeWidth={1.6} />
        {!compact && (
          <>
            <strong>{extra.name}</strong>
            <span>
              {extra.id === "minecraft"
                ? "JAVA SETTINGS"
                : extra.id === "rust"
                  ? "CLIENT CONFIG"
                  : "GRAPHICS CONTROL"}
            </span>
          </>
        )}
      </div>
    );
  }
  switch (bannerType) {
    case "roblox":
      return (
        <div
          className={`relative w-full ${compact ? "h-full" : "h-[210px] sm:h-[230px]"} bg-black flex flex-col items-center justify-center overflow-hidden`}
        >
          <div className="absolute inset-0 bg-radial from-neutral-800/20 via-transparent to-black" />

          {/* 3D Roblox Tilted Metallic Cube */}
          <div className="relative z-10 flex flex-col items-center mb-2">
            <div
              className={`${compact ? "w-8 h-8" : "w-24 h-24"} relative rotate-[-12deg] transition-transform duration-300 group-hover:scale-105`}
            >
              <svg
                viewBox="0 0 100 100"
                className="w-full h-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.8)]"
              >
                <defs>
                  <linearGradient
                    id="roblox-grad"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="45%" stopColor="#d1d5db" />
                    <stop offset="85%" stopColor="#9ca3af" />
                    <stop offset="100%" stopColor="#6b7280" />
                  </linearGradient>
                  <linearGradient
                    id="roblox-inner"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#111827" />
                    <stop offset="100%" stopColor="#030712" />
                  </linearGradient>
                </defs>
                <rect
                  x="12"
                  y="12"
                  width="76"
                  height="76"
                  rx="6"
                  fill="url(#roblox-grad)"
                />
                <rect
                  x="38"
                  y="38"
                  width="24"
                  height="24"
                  rx="2"
                  fill="url(#roblox-inner)"
                />
              </svg>
            </div>

            {!compact && (
              <span className="text-white font-black text-[28px] tracking-[0.16em] uppercase mt-4 drop-shadow-md">
                ROBLOX
              </span>
            )}
          </div>
        </div>
      );

    case "valorant":
    case "r6": {
      const name = bannerType === "r6" ? "siege" : "valorant";
      return (
        <div
          className={`w-full ${compact ? "h-full" : "h-[210px] sm:h-[230px]"} bg-black flex items-center justify-center overflow-hidden`}
        >
          <img
            src={`${import.meta.env.BASE_URL}game-art/${name}.jpg`}
            alt={
              bannerType === "r6" ? "Rainbow Six Siege logo" : "Valorant logo"
            }
            className={`w-full h-full object-contain transition-transform duration-300 group-hover:scale-105 ${["eldenring", "tsushima", "fc27", "mw4", "dota2", "tarkov"].includes(bannerType) ? "season-brand-logo" : ""}`}
          />
        </div>
      );
    }
  }
};
