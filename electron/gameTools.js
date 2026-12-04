import fs from "node:fs";
import path from "node:path";
import { shell } from "electron";
import { requireClosed } from "./core/processes.js";
import { runPowerShell, requireSuccess } from "./core/powershell.js";
import { createRobloxEditor } from "./core/roblox.js";
export function registerGameTools({
  handle,
  operation,
  root,
  loadState,
  saveState,
}) {
  const robloxHome = () => {
    if (!process.env.LOCALAPPDATA) throw Error("This feature needs Windows.");
    return path.join(process.env.LOCALAPPDATA, "Roblox");
  };
  const editor = () =>
    createRobloxEditor({
      file: path.join(robloxHome(), "GlobalBasicSettings_13.xml"),
      backupRoot: root(),
      loadState,
      saveState,
    });
  handle("roblox-settings-read", () => editor().read());
  operation("roblox-settings-save", async (payload, log) => {
    await requireClosed("roblox");
    return editor().save(payload, log);
  });
  operation("roblox-settings-restore", async (_payload, log) => {
    await requireClosed("roblox");
    return editor().restore(log);
  });
  handle("open-game-folder", async (_event, payload) => {
    const folders = {
      "roblox-settings": () => robloxHome(),
      "roblox-logs": () => path.join(robloxHome(), "logs"),
      "valorant-logs": () =>
        path.join(process.env.LOCALAPPDATA || "", "VALORANT", "Saved", "Logs"),
    };
    if (!Object.hasOwn(folders, payload?.id)) throw Error("Unknown folder.");
    const folder = folders[payload.id]();
    if (!fs.existsSync(folder))
      throw Error(
        "This game folder does not exist yet. Launch the desktop game once first.",
      );
    const error = await shell.openPath(folder);
    if (error) throw Error(error);
    return { success: true };
  });
  handle("open-windows-settings", async (_event, payload) => {
    const pages = {
      apps: "ms-settings:appsfeatures",
      graphics: "ms-settings:display-advancedgraphics",
      display: "ms-settings:display",
      network: "ms-settings:network-status",
      update: "ms-settings:windowsupdate",
    };
    if (!Object.hasOwn(pages, payload?.id))
      throw Error("Unknown Windows settings page.");
    if (process.platform !== "win32")
      throw Error("Open this feature on Windows.");
    await shell.openExternal(pages[payload.id]);
    return { success: true };
  });
  handle("valorant-diagnostics", async () => {
    if (process.platform !== "win32")
      throw Error("Diagnostics require Windows.");
    const result = requireSuccess(
      await runPowerShell(
        `$service=Get-Service -Name vgc -ErrorAction SilentlyContinue
$secureBoot='Unknown';$tpm='Unknown'
try {$secureBoot=if(Confirm-SecureBootUEFI){'Enabled'}else{'Disabled'}} catch {$secureBoot='Unavailable: '+$_.Exception.Message}
try {$t=Get-Tpm;$tpm=if(!$t.TpmPresent){'Not present'}elseif($t.TpmReady){'Ready'}else{'Present, not ready'}} catch {$tpm='Unavailable: '+$_.Exception.Message}
[pscustomobject]@{vanguard=if($service){[string]$service.Status}else{'Not installed'};secureBoot=$secureBoot;tpm=$tpm} | ConvertTo-Json -Compress`,
        () => {},
        20000,
      ),
    );
    return JSON.parse(result.trim());
  });
  operation("valorant-start-vanguard", async (_payload, log) => {
    await requireClosed("valorant");
    requireSuccess(
      await runPowerShell(
        `$service=Get-Service -Name vgc -ErrorAction SilentlyContinue
if(!$service){throw 'Vanguard is not installed. Install it through the Riot Client, then restart Windows.'}
if($service.StartType -eq 'Disabled'){throw 'Vanguard is disabled. Follow Riot’s reinstall guidance, then restart Windows.'}
if($service.Status -ne 'Running'){Start-Service -Name vgc -ErrorAction Stop}
$service=Get-Service -Name vgc;$service.WaitForStatus('Running',[TimeSpan]::FromSeconds(10))
Write-Output 'Vanguard service is running. Try launching Valorant. A Windows restart may still be required.'`,
        log,
        20000,
      ),
    );
    return "Vanguard service checked and started if needed. Launch Valorant to check whether the error is resolved.";
  });
}
