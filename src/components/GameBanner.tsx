import React from "react";
import additional from "../../shared/game-library.json";
import type { GameItem } from "./data/games";

interface GameBannerProps {
  bannerType: GameItem["bannerType"];
  compact?: boolean;
}

// Core games that live in GAMES_DATA (not the JSON library) need accent + names here.
const CORE: Record<string, { name: string; accent: string }> = {
  roblox: { name: "Roblox", accent: "#9aa3ad" },
  valorant: { name: "Valorant", accent: "#ff4655" },
  r6: { name: "Rainbow Six Siege", accent: "#ff7a1a" },
};

// Studio themes keep their dedicated artwork covers (unchanged behaviour).
const STUDIO_THEMES = ["journal", "garage", "arena", "field"];

// Logo files that are stored as .jpg (black-backed) — everything else is .png,
// fortnite is .svg, roblox/robrun are handled specially.
const JPG_LOGOS = ["valorant", "r6"];

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h,
    16,
  );
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export const GameBanner: React.FC<GameBannerProps> = ({
  bannerType,
  compact = false,
}) => {
  const extra = additional.find((g) => g.id === bannerType);
  const [logoFailed, setLogoFailed] = React.useState(false);

  const name = extra?.name || CORE[bannerType]?.name || bannerType;
  const accent = extra?.accent || CORE[bannerType]?.accent || "#4b8bff";

  // Dedicated studio artwork covers — keep exactly as before.
  if (extra && STUDIO_THEMES.includes(extra.theme || "")) {
    return (
      <div className={"studio-cover " + (compact ? "small" : "")}>
        <img
          loading="lazy"
          src={import.meta.env.BASE_URL + "studio/" + bannerType + ".webp"}
          alt={extra.name}
        />
      </div>
    );
  }

  const heightClass = compact ? "h-full" : "h-[210px] sm:h-[230px]";

  // Modern colour-graded backdrop derived from each game's accent colour.
  const backdrop: React.CSSProperties = {
    backgroundColor: "#0a0d13",
    backgroundImage: [
      `radial-gradient(130% 125% at 28% 18%, ${hexToRgba(accent, 0.42)}, rgba(10,13,19,0) 62%)`,
      `radial-gradient(120% 120% at 82% 95%, ${hexToRgba(accent, 0.18)}, rgba(10,13,19,0) 60%)`,
      `linear-gradient(180deg, rgba(10,13,19,0) 48%, rgba(8,11,17,0.78) 88%, #080b11 100%)`,
    ].join(", "),
  };

  // Rob Run and any future full-art cover: object-cover background image.
  const isFullCover = bannerType === "robrun";

  // Work out the logo source for logo-style games.
  const pngName = bannerType === "r6" ? "siege" : bannerType;
  const ext =
    bannerType === "fortnite"
      ? "svg"
      : JPG_LOGOS.includes(bannerType)
        ? "jpg"
        : "png";
  const logoSrc = `${import.meta.env.BASE_URL}game-art/${pngName}.${ext}`;

  const showTextFallback = bannerType === "roblox" || logoFailed;

  return (
    <div
      className={`relative w-full ${heightClass} flex items-center justify-center overflow-hidden`}
      style={isFullCover ? undefined : backdrop}
    >
      {isFullCover ? (
        <img
          src={`${import.meta.env.BASE_URL}game-art/robrun.png`}
          alt={`${name} cover`}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : showTextFallback ? (
        <span
          className={`relative z-10 text-white font-black uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] text-center px-3 ${
            compact
              ? "text-[10px] tracking-[0.08em]"
              : "text-[30px] sm:text-[34px] tracking-[0.14em]"
          }`}
        >
          {name}
        </span>
      ) : (
        <img
          src={logoSrc}
          alt={`${name} logo`}
          loading="lazy"
          onError={() => setLogoFailed(true)}
          className="relative z-10 w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.06] [mix-blend-mode:screen] drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          style={compact ? { padding: 8 } : { padding: 26 }}
        />
      )}

      {/* bottom scrim so the card text underneath always reads cleanly */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(8,11,17,0.55) 82%, #080b11 100%)",
        }}
      />
    </div>
  );
};
