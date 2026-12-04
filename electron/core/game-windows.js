import { psQuote } from "./powershell.js";
import studioGames from "../../shared/studio-games.json" with { type: "json" };
export const gameExecutables = {
  ...Object.fromEntries(
    studioGames.map((s) => [s.id, s.exe.map((n) => n.toLowerCase() + ".exe")]),
  ),
  eldenring: ["eldenring.exe"],
  tsushima: ["ghost of tsushima.exe", "ghostoftsushima.exe"],
  fc27: ["fc27.exe"],
  mw4: ["cod26-cod.exe", "sp26-cod.exe", "cod.exe"],
  dota2: ["dota2.exe"],
  tarkov: ["escapefromtarkov.exe"],
  siege: ["rainbowsix.exe", "rainbowsix_dx12.exe"],
  valorant: ["valorant-win64-shipping.exe"],
  roblox: ["robloxplayerbeta.exe"],
  minecraft: ["javaw.exe", "minecraft.windows.exe"],
  rust: ["rustclient.exe"],
  warthunder: ["aces.exe"],
  fortnite: ["fortniteclient-win64-shipping.exe"],
  cs2: ["cs2.exe"],
  breakpoint: ["grb.exe", "grb_vulkan.exe"],
  dayz: ["dayz_x64.exe", "dayz.exe"],
  wardogs: [
    "wardogs.exe",
    "wardogs-win64-shipping.exe",
    "wardogsclient-win64-shipping.exe",
  ],
  bodycam: ["bodycam.exe", "bodycam-win64-shipping.exe"],
  dbd: ["deadbydaylight-win64-shipping.exe", "deadbydaylight-egs-shipping.exe"],
  apex: ["r5apex.exe", "r5apex_dx12.exe"],
  cod: ["cod.exe", "cod24.exe", "cod25.exe"],
};
export const backgroundNames = [
  "chrome",
  "msedge",
  "firefox",
  "Discord",
  "Spotify",
];
export function validateGameExe(game, file) {
  if (
    !gameExecutables[game] ||
    typeof file !== "string" ||
    !/^[a-z]:\\/i.test(file) ||
    /[\r\n\0]/.test(file) ||
    !gameExecutables[game].includes(file.split("\\").at(-1).toLowerCase())
  )
    throw Error(
      "Choose the actual supported game executable, not its launcher.",
    );
  return file;
}
export function gpuPreference(value) {
  if (typeof value !== "string" || value.length > 8192)
    throw Error("Unrecognized graphics preference.");
  const parts = [
    ...value.matchAll(/(?:^|;)(\s*GpuPreference\s*=\s*)([^;]*)/gi),
  ];
  if (parts.length > 1)
    throw Error(
      "Duplicate GPU preferences. Review Windows Graphics settings first.",
    );
  if (parts.length) {
    const m = parts[0],
      start = m.index + (m[0].startsWith(";") ? 1 : 0) + m[1].length;
    return value.slice(0, start) + "2" + value.slice(start + m[2].length);
  }
  return (
    value + (value && !value.endsWith(";") ? ";" : "") + "GpuPreference=2;"
  );
}
export function gpuReadScript(file) {
  return `$prefName=${psQuote(file)}
$prefKey=Get-Item -LiteralPath 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences' -ErrorAction SilentlyContinue
$present=$null -ne $prefKey -and $prefKey.GetValueNames() -contains $prefName
if($present -and $prefKey.GetValueKind($prefName) -ne [Microsoft.Win32.RegistryValueKind]::String){throw 'Graphics preference is not a string. Review Windows settings.'}
[pscustomobject]@{exists=[bool]$present;value=$(if($present){[string]$prefKey.GetValue($prefName)}else{''})}|ConvertTo-Json -Compress`;
}
export function gpuWriteScript(file, expected, target) {
  return `$prefName=${psQuote(file)}
$prefPath='HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'
$prefKey=Get-Item -LiteralPath $prefPath -ErrorAction SilentlyContinue
$present=$null -ne $prefKey -and $prefKey.GetValueNames() -contains $prefName
if([bool]$present -ne $${expected.exists ? "true" : "false"}){throw 'Graphics preference changed. Refresh before retrying.'}
if($present -and ($prefKey.GetValueKind($prefName) -ne [Microsoft.Win32.RegistryValueKind]::String -or [string]$prefKey.GetValue($prefName) -cne ${psQuote(expected.value)})){throw 'Graphics preference changed. Refresh before retrying.'}
${
  target.exists
    ? `if(!$prefKey){New-Item -Path $prefPath -Force | Out-Null}
New-ItemProperty -LiteralPath $prefPath -Name $prefName -Value ${psQuote(target.value)} -PropertyType String -Force | Out-Null`
    : `if($present){Remove-ItemProperty -LiteralPath $prefPath -Name $prefName}`
}
Write-Output 'Graphics preference written. Checking saved value.'`;
}
const equal = (a, b) => a?.exists === b?.exists && a?.value === b?.value;
export function createGpuControl({ key, read, write, loadState, saveState }) {
  async function status() {
    const live = await read(),
      r = loadState()[key];
    return {
      live,
      enabled: !!r?.enabled && equal(live, r.after),
      recoverable:
        !!r && (r.status === "pending" || (r.enabled && !equal(live, r.after))),
      alreadyHigh: gpuPreference(live.value) === live.value,
    };
  }
  async function toggle(enabled) {
    if (typeof enabled !== "boolean") throw Error("Invalid GPU preference.");
    const live = await read(),
      state = loadState(),
      r = state[key];
    let record, target;
    if (enabled) {
      if (r?.enabled || r?.status === "pending")
        throw Error("Restore the saved GPU preference first.");
      target = { exists: true, value: gpuPreference(live.value) };
      if (equal(live, target))
        return "High-performance GPU preference is already set. No new change was made.";
      record = {
        before: live,
        after: target,
        enabled: false,
        status: "pending",
      };
    } else {
      if (!r?.enabled && r?.status !== "pending") return "Already off.";
      if (!equal(live, r.after) && !equal(live, r.before))
        throw Error(
          "Graphics preferences changed outside the app. Review the saved backup before restoring; nothing was overwritten.",
        );
      target = r.before;
      record = { ...r, status: "pending" };
    }
    state[key] = record;
    saveState(state);
    if (!equal(live, target)) await write(live, target);
    if (!equal(await read(), target))
      throw Error(
        "Graphics preference verification failed. Use Recover to restore the saved value.",
      );
    state[key] = {
      ...record,
      enabled,
      status: enabled ? "applied" : "restored",
    };
    saveState(state);
    return enabled
      ? "High-performance GPU preference saved and verified for this executable. Fully restart the game. Benefit depends on multiple GPUs and game support."
      : "Original graphics preference restored and verified.";
  }
  return { status, toggle };
}
export function backgroundListScript() {
  return `$session=(Get-Process -Id $PID).SessionId
$allowed=@(${backgroundNames.map(psQuote).join(",")})
$rows=@(Get-Process | Where-Object {$_.SessionId -eq $session -and $_.ProcessName -in $allowed -and $_.MainWindowHandle -ne 0} | ForEach-Object {try{[pscustomobject]@{pid=$_.Id;name=$_.ProcessName;started=$_.StartTime.ToUniversalTime().Ticks.ToString();memoryMB=[Math]::Round($_.WorkingSet64/1MB)}}catch{}})
ConvertTo-Json -InputObject $rows -Compress`;
}
export function backgroundCloseScript(items, confirmed) {
  if (
    confirmed !== true ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 20 ||
    new Set(items.map((i) => i?.pid)).size !== items.length ||
    items.some(
      (i) =>
        !Number.isSafeInteger(i?.pid) ||
        i.pid <= 0 ||
        typeof i.started !== "string" ||
        !/^\d{1,20}$/.test(i.started),
    )
  )
    throw Error("Review and select apps before requesting closure.");
  const data = Buffer.from(
    JSON.stringify(items.map(({ pid, started }) => ({ pid, started }))),
  ).toString("base64");
  return `$session=(Get-Process -Id $PID).SessionId
$allowed=@(${backgroundNames.map(psQuote).join(",")})
$items=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${data}'))|ConvertFrom-Json
foreach($item in $items){
 $target=Get-Process -Id $item.pid -ErrorAction SilentlyContinue
 if(!$target){Write-Output ('Already closed: PID '+$item.pid);continue}
 if($target.SessionId -ne $session -or $target.ProcessName -notin $allowed -or $target.StartTime.ToUniversalTime().Ticks.ToString() -ne $item.started){Write-Output ('Skipped changed or unsupported process: PID '+$item.pid);continue}
 if($target.MainWindowHandle -eq 0){Write-Output ('No closable window: '+$target.ProcessName);continue}
 $label=$target.ProcessName
 if($target.CloseMainWindow()){Write-Output ('Close requested: '+$label+'. Respond to any save prompts; it may remain running in the background.')}else{Write-Output ('App did not accept a close request: '+$label)}
}
Write-Output 'Only selected app windows received a close request. No process was forcibly terminated.'`;
}
