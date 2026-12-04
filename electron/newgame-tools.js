import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { createConfigRepair } from "./core/config-repair.js";
import { requireClosed } from "./core/processes.js";
import { runPowerShell, requireSuccess, psQuote } from "./core/powershell.js";
import { hash } from "./core/files.js";
export function diagnosticScript(game) {
  const patterns = {
    dbd: "DeadByDaylight",
    apex: "r5apex",
    cod: "cod.exe|cod24|cod25|ModernWarfare",
  };
  if (!Object.hasOwn(patterns, game)) throw Error("Unknown game.");
  const common = `$ErrorActionPreference='Stop'
Write-Output 'Local report. Nothing is uploaded.'
Get-CimInstance Win32_VideoController | ForEach-Object {Write-Output ('GPU: '+$_.Name+' | driver '+$_.DriverVersion)}
`;
  const extra = {
    dbd: `Write-Output 'DBD runtime/service check (read-only):'
$runtime=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\VisualStudio\\14.0\\VC\\Runtimes\\x64' -ErrorAction SilentlyContinue
Write-Output ('VC++ x64 installed: '+[bool]$runtime.Installed)
Get-Service -Name '*EasyAntiCheat*' -ErrorAction SilentlyContinue | ForEach-Object {Write-Output ($_.Name+': '+$_.Status)}
Write-Output 'A stopped on-demand anti-cheat service alone does not establish a problem.'`,
    apex: `Write-Output 'Apex display/connection check (read-only):'
Get-CimInstance Win32_VideoController | ForEach-Object {Write-Output ('Display: '+$_.CurrentHorizontalResolution+'x'+$_.CurrentVerticalResolution+' @ '+$_.CurrentRefreshRate+' Hz')}
Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object {Write-Output ('Active adapter: '+$_.InterfaceDescription+' | '+$_.LinkSpeed)}
Write-Output 'Use Apex Performance Display for actual FPS, ping and packet loss. This is not a game-server latency test.'`,
    cod: `Write-Output 'CoD storage and boot check (read-only):'
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {Write-Output ($_.DeviceID+' free: '+[math]::Round($_.FreeSpace/1GB,1)+' GB')}
try {Write-Output ('Secure Boot: '+(Confirm-SecureBootUEFI))} catch {Write-Output 'Secure Boot: not available through this Windows API'}
Write-Output 'Keep the main menu open until shader preloading completes. This report does not delete shader caches or change firmware.'`,
  };
  return (
    common +
    extra[game] +
    `\nWrite-Output 'Recent matching application errors (last 7 days):'
$events=Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000,1001;StartTime=(Get-Date).AddDays(-7)} -MaxEvents 100 -ErrorAction SilentlyContinue
$hits=@($events | Where-Object {$_.Message -match ${psQuote(patterns[game])}} | Select-Object -First 5)
if(!$hits.Count){Write-Output 'No matching entries found in the sampled Windows events.'}
$hits | ForEach-Object {Write-Output ($_.TimeCreated.ToString('u')+' | event '+$_.Id+' | '+$_.ProviderName)}
`
  );
}
export function registerNewGameTools({
  handle,
  operation,
  loadState,
  saveState,
  getFile,
}) {
  const repairs = {
    dbd: createConfigRepair({
      key: "repair-dbd",
      target: () => {
        const f = getFile("dbd");
        if (!f) throw Error("Select the DBD settings file first.");
        return f;
      },
      loadState,
      saveState,
      requireClosed: () => requireClosed("dbd"),
    }),
    cod: createConfigRepair({
      key: "repair-cod",
      target: () =>
        path.join(app.getPath("documents"), "Call of Duty", "players"),
      loadState,
      saveState,
      requireClosed: () => requireClosed("cod"),
    }),
  };
  handle("newgame-repair-state", (_e, p) => {
    if (!repairs[p?.game]) throw Error("Unknown repair.");
    return repairs[p.game].read();
  });
  operation("newgame-repair", async (p, log) => {
    if (!repairs[p?.game]) throw Error("Unknown repair.");
    return repairs[p.game].toggle(p, log);
  });
  operation("newgame-diagnostics", async (p, log) =>
    requireSuccess(await runPowerShell(diagnosticScript(p?.game), log, 25000)),
  );
  // Apex's video configuration can be left read-only by old config packs. Preserve all other attributes.
  handle("apex-file-status", () => {
    const file = getFile("apex");
    if (!file || !fs.existsSync(file))
      throw Error("Choose videoconfig.txt first.");
    return {
      file,
      hash: hash(fs.readFileSync(file)),
      owned: !!loadState()["apex-unlock"]?.enabled,
    };
  });
  operation(
    "apex-unlock",
    async ({ enabled, file, expectedHash, confirmed }, log) => {
      if (confirmed !== true)
        throw Error("Review and confirm this repair first.");
      if (typeof enabled !== "boolean" || file !== getFile("apex"))
        throw Error("Reload the selected Apex profile.");
      await requireClosed("apex");
      if (hash(fs.readFileSync(file)) !== expectedHash)
        throw Error("File changed. Reload first.");
      const state = loadState(),
        r = state["apex-unlock"];
      if (enabled) {
        if (r?.enabled)
          throw Error("Restore the previous attribute change first.");
        const old = requireSuccess(
          await runPowerShell(
            `$f=Get-Item -LiteralPath ${psQuote(file)}\nif($f.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Linked files are not supported.'}\nWrite-Output ([int]$f.IsReadOnly)`,
            () => {},
            10000,
          ),
        ).trim();
        if (!["0", "1"].includes(old))
          throw Error("Could not read the file attribute. Nothing changed.");
        if (old !== "1")
          return "This file is already writable. No change needed.";
        state["apex-unlock"] = {
          file,
          enabled: true,
          status: "pending",
          readOnly: true,
        };
        saveState(state);
      } else if (!r?.enabled) return "Already restored.";
      else if (r.file !== file)
        throw Error(
          "Select the originally modified Apex profile before restoring.",
        );
      requireSuccess(
        await runPowerShell(
          `$f=Get-Item -LiteralPath ${psQuote(file)}\nif($f.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Linked files are not supported.'}\n$f.IsReadOnly=$${enabled ? "false" : "true"}\nif((Get-Item -LiteralPath ${psQuote(file)}).IsReadOnly -ne $${enabled ? "false" : "true"}){throw 'Attribute verification failed.'}\nWrite-Output 'Apex read-only attribute changed and verified.'`,
          log,
          10000,
        ),
      );
      state["apex-unlock"] = {
        ...state["apex-unlock"],
        enabled,
        status: enabled ? "applied" : "restored",
      };
      saveState(state);
      return enabled
        ? "Apex video settings are writable again. The game can now save graphics changes. This repair is not an FPS boost."
        : "Original read-only flag restored.";
    },
  );
}
