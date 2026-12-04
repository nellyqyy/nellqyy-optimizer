import { psQuote } from "./powershell.js";
export const MINECRAFT_CLIENT_PATTERN =
  '(?:^|[\\s"])(?:net\\.minecraft\\.client\\.main\\.Main|net\\.fabricmc\\.loader\\.(?:impl\\.)?launch\\.knot\\.KnotClient|org\\.quiltmc\\.loader\\.impl\\.launch\\.knot\\.KnotClient)(?:[\\s"]|$)|(?:^|[\\s"])(?:cpw\\.mods\\.bootstraplauncher\\.BootstrapLauncher|cpw\\.mods\\.modlauncher\\.Launcher)(?:[\\s"])[\\s\\S]*?--launchTarget(?:\\s+|=)(?:forgeclient|neoforgeclient)(?:\\s|$)';
export function priorityScript(item, backup, restore = false) {
  return `$backup=${psQuote(backup)}
${
  restore
    ? `$rows=@(Get-Content -LiteralPath $backup -Raw | ConvertFrom-Json)
foreach($r in $rows){$p=Get-Process -Id $r.id -ErrorAction SilentlyContinue; if($p -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $r.started){$p.PriorityClass=$r.priority;$p.Refresh();if([string]$p.PriorityClass -ne $r.priority){throw 'Priority restore verification failed.'}}}
Write-Output 'Original priorities restored; exited processes need no undo.'`
    : `$names=@(${item.processes.map(psQuote).join(",")})
$processes=@(Get-Process | Where-Object { $names -contains $_.ProcessName })
${
  item.selector === "minecraft-client"
    ? `$java=@(Get-CimInstance Win32_Process -Filter "Name='javaw.exe' OR Name='java.exe'" -ErrorAction Stop)
foreach($candidate in $java){
 if($candidate.CommandLine -and $candidate.CommandLine -match ${psQuote(MINECRAFT_CLIENT_PATTERN)}){
  $p=Get-Process -Id $candidate.ProcessId -ErrorAction SilentlyContinue
  if($p -and @('java','javaw') -contains $p.ProcessName -and [Math]::Abs(($p.StartTime.ToUniversalTime()-$candidate.CreationDate.ToUniversalTime()).TotalMilliseconds) -lt 10){$processes+=@($p)}
 }
}`
    : ""
}
if(!$processes.Count){throw ${psQuote(item.selector === "minecraft-client" ? "Start a supported Minecraft client first. Unknown Java launchers are left unchanged." : "Start the target application first.")}}
$rows=@(foreach($p in $processes){[pscustomobject]@{id=$p.Id;started=$p.StartTime.ToUniversalTime().Ticks.ToString();priority=[string]$p.PriorityClass}})
ConvertTo-Json -InputObject $rows | Set-Content -LiteralPath $backup -Encoding UTF8
try { foreach($p in $processes){$p.PriorityClass=${psQuote(item.priority)};$p.Refresh();if([string]$p.PriorityClass -ne ${psQuote(item.priority)}){throw 'Priority verification failed.'};Write-Output ('Verified priority for PID '+$p.Id)} }
catch { $reason=$_; foreach($r in $rows){$p=Get-Process -Id $r.id -ErrorAction SilentlyContinue; if($p -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $r.started){$p.PriorityClass=$r.priority}};throw $reason }`
}`;
}
