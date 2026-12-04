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

          <span
            className={`relative z-10 text-white font-black uppercase drop-shadow-md ${compact ? "text-[10px] tracking-[0.08em]" : "text-[34px] tracking-[0.16em]"}`}
          >
            ROBLOX
          </span>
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
