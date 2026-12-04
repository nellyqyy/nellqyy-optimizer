import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { atomicWrite } from "./core/files.js";
import { runPowerShell, requireSuccess, psQuote } from "./core/powershell.js";
import {
  DEFAULT_SETTINGS,
  validPreference,
  normalizeSettings,
} from "../shared/preferences.js";
export { DEFAULT_SETTINGS, normalizeSettings } from "../shared/preferences.js";
// Explicit opt-in only. An elevated app is blocked by Windows' normal Run key,
// so use an interactive task restricted to the current Windows account.
export function startupScript(enabled, exe) {
  return `$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$name='SilentQxckOptimizer-'+$identity.User.Value
${
  enabled
    ? `$action=New-ScheduledTaskAction -Execute ${psQuote(exe)} -Argument '--autostart'
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
$principal=New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Highest
$options=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $options -Description "Start Silent x Qxck's Optimizer when this user signs in" -Force | Out-Null
$task=Get-ScheduledTask -TaskName $name -ErrorAction Stop
if($task.Actions.Execute -ne ${psQuote(exe)}){throw 'Startup verification failed.'}`
    : `$task=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if($task){Unregister-ScheduledTask -TaskName $name -Confirm:$false}
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Could not remove startup task.'}`
}
Write-Output 'Startup preference applied and verified.'`;
}
export function createSettings({
  file = path.join(app.getPath("userData"), "app-settings.json"),
  applyStartup = async (enabled) => {
    if (process.platform !== "win32" || !app.isPackaged)
      throw Error(
        "Startup is available in the installed Windows app. Build and install it first.",
      );
    requireSuccess(
      await runPowerShell(
        startupScript(enabled, process.execPath),
        () => {},
        30000,
      ),
    );
  },
} = {}) {
  let current = { ...DEFAULT_SETTINGS };
  try {
    current = normalizeSettings(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {}
  let saving = false;
  return {
    get: () => ({ ...current }),
    async set(patch) {
      if (
        !patch ||
        typeof patch !== "object" ||
        Array.isArray(patch) ||
        !Object.keys(patch).length ||
        Object.entries(patch).some(([k, v]) => !validPreference(k, v))
      )
        throw Error("Invalid app preference.");
      if (saving) throw Error("A preference is already being saved.");
      saving = true;
      const next = normalizeSettings({ ...current, ...patch });
      let startupChanged = false;
      try {
        if (Object.hasOwn(patch, "startup")) {
          await applyStartup(next.startup);
          startupChanged = true;
        }
        atomicWrite(file, JSON.stringify(next, null, 2));
        current = next;
        return { ...current };
      } catch (error) {
        if (startupChanged) {
          try {
            await applyStartup(current.startup);
          } catch {
            throw Error(
              "Could not save preferences or restore the startup task. Check Windows Task Scheduler.",
            );
          }
        }
        throw error;
      } finally {
        saving = false;
      }
    },
  };
}
