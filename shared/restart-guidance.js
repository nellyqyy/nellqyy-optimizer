import catalog from "./optimizations.json" with { type: "json" };
const channels = new Set([
  "next-game-toggle",
  "game-gpu-toggle",
  "newgame-repair",
  "siege-beta-toggle",
  "optimization-toggle",
  "optimization-recover",
  "windows-power-toggle",
  "game-script-toggle",
  "game-config-toggle",
  "sodium-toggle",
  "siege-save",
  "minecraft-save",
  "minecraft-restore",
  "roblox-settings-save",
  "roblox-settings-restore",
]);
export const needsProcessCheck = (channel) => channels.has(channel);
export function restartGuidance(channel, payload, status) {
  if (!needsProcessCheck(channel) || !status?.success) return "";
  const item = catalog.find((i) => i.id === payload?.id);
  const game =
    payload?.game ||
    (channel.startsWith("siege")
      ? "siege"
      : channel.startsWith("minecraft") || channel.startsWith("sodium")
        ? "minecraft"
        : channel.startsWith("roblox")
          ? "roblox"
          : null);
  const games = game
    ? [game]
    : item?.games || [
        "siege",
        "roblox",
        "valorant",
        "minecraft",
        "warthunder",
        "rust",
        "dbd",
        "apex",
        "cod",
      ];
  const names = {
    eldenring: "Elden Ring",
    tsushima: "Ghost of Tsushima",
    fc27: "EA Sports FC 27",
    mw4: "Modern Warfare 4",
    dota2: "Dota 2",
    tarkov: "Escape from Tarkov",
    fortnite: "Fortnite",
    cs2: "Counter-Strike 2",
    breakpoint: "Ghost Recon Breakpoint",
    dayz: "DayZ",
    wardogs: "WARDOGS",
    bodycam: "Bodycam",
    siege: "Siege",
    roblox: "Roblox",
    valorant: "Valorant",
    minecraft: "Minecraft",
    warthunder: "War Thunder",
    rust: "Rust",
    dbd: "Dead by Daylight",
    apex: "Apex Legends",
    cod: "Call of Duty",
  };
  const running = games.filter((g) => status[g]?.running).map((g) => names[g]);
  if (!running.length) return "";
  if (item?.type === "priority")
    return "Priority changes take effect immediately for this running session. Restarting the game clears its session priority; reapply it afterward if wanted.";
  if (item?.oneShot) return "";
  return `Game running: ${running.join(", ")}. We recommend fully closing and reopening the game after persistent tweaks so it loads the new settings properly. The optimizer will not close it for you.`;
}
