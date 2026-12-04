import { psQuote } from "./powershell.js";
import added from "../../shared/studio-apps.json" with { type: "json" };
export const creatorApps = [
  ...added.map((a) => a.id),
  "aftereffects",
  "premiere",
  "capcut",
];
export const appExecutables = {
  ...Object.fromEntries(
    added.map((a) => [a.id, a.exe.map((n) => n.toLowerCase() + ".exe")]),
  ),
  aftereffects: ["afterfx.exe"],
  premiere: ["adobe premiere pro.exe"],
  capcut: ["capcut.exe"],
};
export function validateAppExe(id, file) {
  if (
    !appExecutables[id] ||
    typeof file !== "string" ||
    !/^[a-z]:\\/i.test(file) ||
    /[\r\n\0]/.test(file) ||
    !(
      appExecutables[id].includes(file.split("\\").at(-1).toLowerCase()) ||
      (id === "godot" &&
        /^Godot_v[0-9.]+-stable_(?:win64|win32)\.exe$/i.test(
          file.split("\\").at(-1),
        ))
    )
  )
    throw Error("Choose this app’s main executable.");
  return file;
}
const runPath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
export function appSettingDefinitions(id) {
  if (id === "edge")
    return [
      {
        id: "sleeping-tabs",
        title: "Sleeping tabs",
        detail:
          "Let Edge suspend inactive tabs. Uses the per-user Edge policy. Restore removes the override if the preference was previously unset.",
        path: "HKCU:\\Software\\Policies\\Microsoft\\Edge",
        name: "SleepingTabsEnabled",
        target: { exists: true, kind: "DWord", value: 1 },
        policy: true,
      },
    ];
  if (["chrome", "brave"].includes(id)) {
    const path =
      "HKCU:\\Software\\Policies\\" +
      (id === "chrome" ? "Google\\Chrome" : "BraveSoftware\\Brave");
    return [
      {
        id: "memory",
        title: "Memory Saver",
        detail:
          "Reclaim memory from inactive tabs. Tabs reload when revisited. This sets a local browser policy; the browser may show “Managed by your organization” until restored.",
        path,
        name: "HighEfficiencyModeEnabled",
        target: { exists: true, kind: "DWord", value: 1 },
        policy: true,
      },
      {
        id: "background",
        title: "Stop browser background apps",
        detail:
          "Stop browser apps staying active after the last window closes. Background notifications may stop. Restart the browser after applying.",
        path,
        name: "BackgroundModeEnabled",
        target: { exists: true, kind: "DWord", value: 0 },
        policy: true,
      },
    ];
  }
  if (["discord", "spotify", "capcut"].includes(id))
    return [
      {
        id: "startup",
        title: "Disable automatic startup",
        detail:
          "Remove this app’s existing per-user Windows Run entry. You can still open it normally. Restore puts the original startup command back. Store apps and scheduled tasks are not changed.",
        path: runPath,
        name: { discord: "Discord", spotify: "Spotify", capcut: "CapCut" }[id],
        target: { exists: false, kind: null, value: null },
        startup: id,
      },
    ];
  return [];
}
export const sameRegistryValue = (a, b) =>
  !!a &&
  !!b &&
  a.exists === b.exists &&
  (!a.exists || (a.kind === b.kind && a.value === b.value));
export function startupMatches(id, live) {
  if (!live.exists) return false;
  if (!["String", "ExpandString"].includes(live.kind)) return false;
  const s = String(live.value).toLowerCase();
  return id === "discord"
    ? /\\discord\\(?:app-[^\\]+\\discord\.exe|update\.exe)/.test(s)
    : id === "spotify"
      ? /\\spotify(?:\\[^"\r\n]*)?\\spotify\.exe/.test(s)
      : /\\capcut\\[^"\r\n]*capcut\.exe/.test(s);
}
export function registryReadManyScript(items) {
  const data = Buffer.from(
    JSON.stringify(
      items.map(({ id, path, name, policy }) => ({ id, path, name, policy })),
    ),
  ).toString("base64");
  return `$items=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${data}'))|ConvertFrom-Json
$rows=@(foreach($i in $items){$k=Get-Item -LiteralPath $i.path -ErrorAction SilentlyContinue;$exists=$null -ne $k -and $k.GetValueNames() -contains $i.name;$managed=$false;if($i.policy){$mk=Get-Item -LiteralPath ($i.path -replace '^HKCU:','HKLM:') -ErrorAction SilentlyContinue;$managed=$null -ne $mk -and $mk.GetValueNames() -contains $i.name};[pscustomobject]@{id=$i.id;exists=[bool]$exists;kind=$(if($exists){[string]$k.GetValueKind($i.name)}else{$null});value=$(if($exists){$k.GetValue($i.name)}else{$null});managed=[bool]$managed}})
ConvertTo-Json -InputObject $rows -Compress -Depth 5`;
}
export function registryChangeScript(item, before, target) {
  return `$keyPath=${psQuote(item.path)};$valueName=${psQuote(item.name)}
${item.policy ? `$mk=Get-Item -LiteralPath ($keyPath -replace '^HKCU:','HKLM:') -ErrorAction SilentlyContinue;if($mk -and $mk.GetValueNames() -contains $valueName){throw 'A machine policy now controls this setting. No changes made.'}` : ""}
$k=Get-Item -LiteralPath $keyPath -ErrorAction SilentlyContinue;$present=$null -ne $k -and $k.GetValueNames() -contains $valueName
if([bool]$present -ne $${before.exists ? "true" : "false"}){throw 'Setting changed. Refresh and retry.'}
${before.exists ? `if([string]$k.GetValueKind($valueName) -cne ${psQuote(before.kind)} -or [string]$k.GetValue($valueName) -cne ${psQuote(before.value)}){throw 'Setting changed outside the optimizer.'}` : ""}
${target.exists ? `if(!$k){New-Item -Path $keyPath -Force|Out-Null};New-ItemProperty -LiteralPath $keyPath -Name $valueName -Value ${psQuote(target.value)} -PropertyType ${psQuote(target.kind)} -Force|Out-Null` : `if($present){Remove-ItemProperty -LiteralPath $keyPath -Name $valueName}`}
Write-Output 'Setting written. Verifying…'`;
}
export function createAppSettingControl({
  key,
  item,
  read,
  write,
  loadState,
  saveState,
}) {
  async function status() {
    const live = await read(),
      r = loadState()[key],
      owned = r && (r.enabled || r.status === "pending");
    let reason = "";
    if (live.managed) reason = "A machine policy controls this setting.";
    else if (
      !owned &&
      item.policy &&
      live.exists &&
      !sameRegistryValue(live, item.target)
    )
      reason = "An existing browser policy controls this setting.";
    else if (!owned && item.startup && !startupMatches(item.startup, live))
      reason = "No supported Windows Run startup entry found.";
    return {
      enabled: !!r?.enabled && sameRegistryValue(live, r.after),
      recoverable: !!owned && (!r.enabled || !sameRegistryValue(live, r.after)),
      alreadySet: !owned && sameRegistryValue(live, item.target),
      available: !reason,
      reason,
    };
  }
  async function toggle(enabled) {
    if (typeof enabled !== "boolean") throw Error("Invalid action.");
    const live = await read(),
      s = loadState(),
      r = s[key],
      owned = r && (r.enabled || r.status === "pending");
    if (live.managed) throw Error("A machine policy controls this setting.");
    let record, target;
    if (enabled) {
      if (owned) throw Error("Restore the previous change first.");
      if (item.policy && live.exists) {
        if (sameRegistryValue(live, item.target))
          return "This policy is already set. No new change was made.";
        throw Error("An existing browser policy controls this setting.");
      }
      if (item.startup && !startupMatches(item.startup, live))
        throw Error("No supported startup entry found.");
      target = item.target;
      record = {
        kind: "app-setting",
        before: live,
        after: target,
        enabled: false,
        status: "pending",
      };
    } else {
      if (!owned) return "Already off.";
      if (
        !sameRegistryValue(live, r.after) &&
        !sameRegistryValue(live, r.before)
      )
        throw Error(
          "Setting changed outside the optimizer. Review the backup before restoring.",
        );
      target = r.before;
      record = { ...r, status: "pending" };
    }
    s[key] = record;
    saveState(s);
    if (!sameRegistryValue(live, target)) await write(live, target);
    if (!sameRegistryValue(await read(), target))
      throw Error(
        "Readback verification failed. Use Restore to recover the saved setting.",
      );
    s[key] = { ...record, enabled, status: enabled ? "applied" : "restored" };
    saveState(s);
    return enabled
      ? "Applied and verified. Restart the app to use the change."
      : "Previous setting restored and verified. Restart the app.";
  }
  return { status, toggle };
}
