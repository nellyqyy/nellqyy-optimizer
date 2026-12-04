import { runPowerShell, requireSuccess, psQuote } from "./powershell.js";
import studioGames from "../../shared/studio-games.json" with { type: "json" };
export const PROCESS_NAMES = {
  ...Object.fromEntries(studioGames.map((s) => [s.id, s.exe])),
  eldenring: ["eldenring"],
  tsushima: ["GhostOfTsushima"],
  fc27: ["FC27"],
  mw4: ["cod26-cod", "sp26-cod", "cod"],
  dota2: ["dota2"],
  tarkov: ["EscapeFromTarkov"],
  fortnite: ["FortniteClient-Win64-Shipping"],
  cs2: ["cs2"],
  breakpoint: ["GRB", "GRB_vulkan"],
  dayz: ["DayZ_x64", "DayZ"],
  wardogs: [
    "Wardogs",
    "Wardogs-Win64-Shipping",
    "WardogsClient-Win64-Shipping",
  ],
  bodycam: ["Bodycam", "Bodycam-Win64-Shipping"],
  siege: [
    "RainbowSix",
    "RainbowSix_Vulkan",
    "RainbowSix_DX11",
    "RainbowSix_DX12",
  ],
  roblox: ["RobloxPlayerBeta", "Windows10Universal"],
  valorant: ["VALORANT", "VALORANT-Win64-Shipping"],
  minecraft: ["Minecraft.Windows", "Minecraft.Java"],
  warthunder: ["aces"],
  rust: ["RustClient"],
  dbd: ["DeadByDaylight-Win64-Shipping", "DeadByDaylight-EGS-Shipping"],
  apex: ["r5apex", "r5apex_dx12"],
  cod: [
    "cod",
    "cod22",
    "cod23",
    "cod24",
    "cod25",
    "BlackOpsColdWar",
    "ModernWarfare",
  ],
};
export function matchProcesses(rows) {
  const result = {};
  for (const [game, names] of Object.entries(PROCESS_NAMES))
    result[game] = {
      running: rows.some((p) =>
        names.some(
          (n) =>
            n.toLowerCase() ===
            String(p.name)
              .replace(/\.exe$/i, "")
              .toLowerCase(),
        ),
      ),
      processes: rows.filter((p) =>
        names.some(
          (n) =>
            n.toLowerCase() ===
            String(p.name)
              .replace(/\.exe$/i, "")
              .toLowerCase(),
        ),
      ),
    };
  return result;
}
let cached = null,
  at = 0,
  pending = null;
export async function processStatus(force = false) {
  if (!force && cached && Date.now() - at < 2000) return cached;
  if (pending) return pending;
  pending = (async () => {
    try {
      const output = requireSuccess(
        await runPowerShell(
          "@(Get-Process | Select-Object @{N='name';E={$_.ProcessName}},@{N='pid';E={$_.Id}}) | ConvertTo-Json -Compress",
          () => {},
          10000,
        ),
      );
      const rows = JSON.parse(output.replace(/^\uFEFF/, "")),
        list = Array.isArray(rows) ? rows : [rows];
      let javaUnknown = false;
      if (list.some((p) => /^javaw?$/i.test(p.name))) {
        try {
          const data = requireSuccess(
            await runPowerShell(
              "@(Get-CimInstance Win32_Process -Filter \"Name='javaw.exe' OR Name='java.exe'\" | Select-Object ProcessId,CommandLine) | ConvertTo-Json -Compress",
              () => {},
              10000,
            ),
          );
          const j = JSON.parse(data || "[]");
          for (const row of Array.isArray(j) ? j : [j]) {
            if (!row.CommandLine) {
              javaUnknown = true;
              continue;
            }
            if (
              /minecraft|fabricmc|quiltmc|net\.minecraft|forge/i.test(
                row.CommandLine,
              )
            )
              list.push({ name: "Minecraft.Java", pid: row.ProcessId });
          }
        } catch {
          javaUnknown = true;
        }
      }
      cached = { success: true, ...matchProcesses(list) };
      if (javaUnknown && !cached.minecraft.running)
        cached.minecraft.unknown = true;
    } catch (e) {
      cached = { success: false, error: e.message };
    }
    at = Date.now();
    return cached;
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
export async function requireClosed(game, directory) {
  const s = await processStatus(true);
  if (!s.success) throw new Error(s.error);
  if (!s[game] || s[game].unknown)
    throw new Error(
      `Cannot confirm whether ${game} is closed. Retry process detection before editing files.`,
    );
  if (s[game]?.running)
    throw new Error(`Close ${game} before changing its files.`);
  if (game === "warthunder" && directory) {
    const result = requireSuccess(
      await runPowerShell(
        `$folder=${psQuote(directory)}
foreach($p in @(Get-CimInstance Win32_Process -Filter "Name='launcher.exe'")){if(!$p.ExecutablePath){throw 'Close game launchers before changing War Thunder settings.'};if([IO.Path]::GetDirectoryName($p.ExecutablePath) -eq $folder){throw 'Close the War Thunder launcher before changing its settings.'}}
Write-Output 'Launcher closed'`,
        () => {},
        10000,
      ),
    );
  }
}
