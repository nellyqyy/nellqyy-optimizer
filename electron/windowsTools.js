import { shell } from "electron";
import catalog from "../shared/windows-tools.json" with { type: "json" };
import { runPowerShell, requireSuccess, psQuote } from "./core/powershell.js";
import { createPowerPlan, GUID } from "./core/power-plan.js";
const POWER_READ = `$exe=Join-Path $env:WINDIR 'System32\\powercfg.exe'
$active=(& $exe /getactivescheme | Out-String).Trim();if($LASTEXITCODE -ne 0){throw 'Cannot read active power plan.'}
$plans=(& $exe /list | Out-String);if($LASTEXITCODE -ne 0){throw 'Cannot read available power plans.'}
$pattern='[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'
$match=[regex]::Match($active,$pattern);if(!$match.Success){throw 'Unrecognized power-plan response.'}
[pscustomobject]@{active=$match.Value.ToLowerInvariant();label=$active;plans=@([regex]::Matches($plans,$pattern)|ForEach-Object {$_.Value.ToLowerInvariant()})}|ConvertTo-Json -Compress`;
export function nativeToolScript(id) {
  const tool = catalog.find((t) => t.id === id);
  if (!tool?.exe) throw Error("Unknown Windows utility.");
  return `Start-Process -FilePath (Join-Path $env:WINDIR ${psQuote("System32\\" + tool.exe)})${tool.args?.length ? " -ArgumentList @(" + tool.args.map(psQuote).join(",") + ")" : ""} -ErrorAction Stop\nWrite-Output 'Windows utility launch requested.'`;
}
export function registerWindowsTools({
  handle,
  operation,
  loadState,
  saveState,
}) {
  const read = async () =>
    JSON.parse(
      requireSuccess(await runPowerShell(POWER_READ, () => {}, 15000)),
    );
  const power = createPowerPlan({
    read,
    loadState,
    saveState,
    activate: async (target, expected) => {
      if (!GUID.test(target) || !GUID.test(expected))
        throw Error("Invalid saved power plan.");
      requireSuccess(
        await runPowerShell(
          `$exe=Join-Path $env:WINDIR 'System32\\powercfg.exe'
$current=(& $exe /getactivescheme | Out-String);if($LASTEXITCODE -ne 0 -or $current -notmatch ${psQuote(expected)}){throw 'Power plan changed. Reload before applying.'}
& $exe /setactive ${psQuote(target)}
if($LASTEXITCODE -ne 0){throw 'Windows refused the power-plan change.'}`,
          () => {},
          15000,
        ),
      );
    },
  });
  handle("windows-power-status", () => power.status());
  operation("windows-power-toggle", (p) => power.toggle(p.enabled));
  handle("windows-tool-open", async (_e, p) => {
    if (process.platform !== "win32")
      throw Error("Windows desktop is required.");
    const tool = catalog.find((t) => t.id === p?.id);
    if (!tool) throw Error("Unknown Windows tool.");
    if (tool.uri) await shell.openExternal(tool.uri);
    else
      requireSuccess(
        await runPowerShell(nativeToolScript(tool.id), () => {}, 15000),
      );
    return {
      success: true,
      message:
        "Opened " + tool.title + ". Make any changes in the Windows window.",
    };
  });
  operation("windows-system-report", async (_p, log) =>
    requireSuccess(
      await runPowerShell(
        `$os=Get-CimInstance Win32_OperatingSystem
Write-Output ('Windows: '+$os.Caption+' | version '+$os.Version+' | build '+$os.BuildNumber)
Get-CimInstance Win32_Processor | ForEach-Object {Write-Output ('CPU: '+$_.Name)}
Write-Output ('Memory: '+[Math]::Round($os.FreePhysicalMemory/1MB,1)+' GB free / '+[Math]::Round($os.TotalVisibleMemorySize/1MB,1)+' GB total')
Get-CimInstance Win32_VideoController | ForEach-Object {Write-Output ('GPU: '+$_.Name+' | driver '+$_.DriverVersion)}
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {Write-Output ($_.DeviceID+' disk: '+[Math]::Round($_.FreeSpace/1GB,1)+' GB free / '+[Math]::Round($_.Size/1GB,1)+' GB total')}
Write-Output 'Read-only report complete. No settings changed; no report uploaded.'`,
        log,
        30000,
      ),
    ),
  );
}
