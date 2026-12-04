import { psQuote } from "./powershell.js";
// Select an exact executable in our Windows session. Keep start time as text
// (ticks exceed JS safe integers) so a recycled PID can never be restored.
export const normalClasses = [
  "Idle",
  "BelowNormal",
  "Normal",
  "AboveNormal",
  "High",
];
export function appSessionScan(file) {
  return `$ErrorActionPreference='Stop';$ownSession=[Diagnostics.Process]::GetCurrentProcess().SessionId
$items=@(foreach($p in @(Get-Process -Name ${psQuote(file.split("\\").at(-1).slice(0, -4))} -ErrorAction SilentlyContinue)){if($p.SessionId -eq $ownSession -and $p.Path -ieq ${psQuote(file)} -and @('Idle','BelowNormal','Normal','AboveNormal','High') -contains [string]$p.PriorityClass){[pscustomobject]@{pid=$p.Id;started=$p.StartTime.ToUniversalTime().Ticks.ToString();prior=[string]$p.PriorityClass}}})
ConvertTo-Json -InputObject $items -Compress`;
}
export function appSessionSet(file, rows, level, restore) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 128 ||
    !["BelowNormal", "AboveNormal"].includes(level) ||
    rows.some(
      (r) =>
        !Number.isInteger(r.pid) ||
        r.pid <= 0 ||
        !/^\d{12,20}$/.test(r.started) ||
        !normalClasses.includes(r.prior),
    )
  )
    throw Error("Invalid session snapshot.");
  const snapshot = Buffer.from(JSON.stringify(rows)).toString("base64");
  return `$ErrorActionPreference='Stop';$rows=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${snapshot}'))|ConvertFrom-Json
$count=0;foreach($r in $rows){$p=Get-Process -Id $r.pid -ErrorAction SilentlyContinue;if(!$p -or $p.SessionId -ne [Diagnostics.Process]::GetCurrentProcess().SessionId -or $p.Path -ine ${psQuote(file)} -or $p.StartTime.ToUniversalTime().Ticks.ToString() -ne $r.started){continue}
$prior=[string]$r.prior;$target=${psQuote(level)};${restore ? `if([string]$p.PriorityClass -eq $prior){continue};if([string]$p.PriorityClass -ne $target){throw 'Priority changed outside the optimizer; review before restoring.'};$to=$prior` : `if([string]$p.PriorityClass -ne $prior){throw 'Process priority changed; retry.'};$to=$target`};
$p.PriorityClass=$to;$p.Refresh();if([string]$p.PriorityClass -ne $to){throw 'Priority verification failed.'};$count++};Write-Output $count`;
}
