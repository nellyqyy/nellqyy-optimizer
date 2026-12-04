import additional from "../../../shared/game-library.json";
export interface GameItem {
  id: string;
  name: string;
  tagline: string;
  genre: string;
  defaultPath: string;
  processName: string;
  bannerType: string;
  accent?: string;
  theme?: string;
  steamId?: string | null;
  note?: string;
}

export const GAMES_DATA: GameItem[] = [
  {
    id: "roblox",
    name: "Roblox",
    tagline: "Optional quality and Windows settings",
    genre: "Sandbox / Physics Engine",
    defaultPath:
      "C:\\Users\\Player\\AppData\\Local\\Roblox\\Versions\\RobloxPlayerBeta.exe",
    processName: "RobloxPlayerBeta.exe",
    bannerType: "roblox",
  },
  {
    id: "valorant",
    name: "Valorant",
    tagline: "System settings and troubleshooting",
    genre: "Tactical Shooter / Unreal Engine",
    defaultPath: "C:\\Riot Games\\VALORANT\\live\\VALORANT.exe",
    processName: "VALORANT-Win64-Shipping.exe",
    bannerType: "valorant",
  },
  {
    id: "r6",
    name: "Rainbow Six Siege",
    tagline: "Optional display settings and reversible tweaks",
    genre: "Tactical FPS / AnvilNext",
    defaultPath:
      "C:\\Program Files (x86)\\Ubisoft\\Ubisoft Game Launcher\\games\\Tom Clancy's Rainbow Six Siege\\RainbowSix.exe",
    processName: "RainbowSix.exe",
    bannerType: "r6",
  },
  ...additional,
];
