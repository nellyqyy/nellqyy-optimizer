import { psQuote } from "./powershell.js";
import { PROCESS_NAMES } from "./processes.js";
import { validateCompetitive } from "../../shared/competitive-profile.js";
export { validateCompetitive };
const native = `Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class SqScheduling {
 [DllImport("gdi32.dll")] static extern int D3DKMTGetProcessSchedulingPriorityClass(IntPtr h, out int value);
 [DllImport("gdi32.dll")] static extern int D3DKMTSetProcessSchedulingPriorityClass(IntPtr h, int value);
 [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h,int info,out int value,int size,out int returned);
 [DllImport("ntdll.dll")] static extern int NtSetInformationProcess(IntPtr h,int info,ref int value,int size);
 static void Check(int status){if(status<0)throw new InvalidOperationException("Windows denied this scheduling operation (0x"+status.ToString("X8")+").");}
 public static int Gpu(IntPtr h){int v;Check(D3DKMTGetProcessSchedulingPriorityClass(h,out v));return v;}
 public static void Gpu(IntPtr h,int v){Check(D3DKMTSetProcessSchedulingPriorityClass(h,v));if(Gpu(h)!=v)throw new InvalidOperationException("GPU priority verification failed.");}
 public static int Io(IntPtr h){int v,n;Check(NtQueryInformationProcess(h,33,out v,4,out n));return v;}
 public static void Io(IntPtr h,int v){Check(NtSetInformationProcess(h,33,ref v,4));if(Io(h)!=v)throw new InvalidOperationException("I/O priority verification failed.");}
}
'@
function Restore-Sq($saved) {
 foreach($r in $saved.rows){$p=Get-Process -Id $r.id -ErrorAction SilentlyContinue;if(!$p -or $p.StartTime.ToUniversalTime().Ticks.ToString() -ne $r.started){continue}
 if($null -ne $r.cpu){$p.PriorityClass=$r.cpu;$p.Refresh();if([string]$p.PriorityClass -ne $r.cpu){throw 'CPU restore verification failed.'}}
 if($null -ne $r.gpu){[SqScheduling]::Gpu($p.Handle,[int]$r.gpu)}
 if($null -ne $r.io){[SqScheduling]::Io($p.Handle,[int]$r.io)}
 }
 if($saved.power){$active=(& powercfg /getactivescheme)-join '';if($active -match '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'){& powercfg /setactive $saved.power;if($LASTEXITCODE -ne 0 -or ((& powercfg /getactivescheme)-join '') -notmatch [regex]::Escape($saved.power)){throw 'Power plan restore verification failed.'}}}
}
`;
export function competitiveScript(profile, backup, restore = false) {
  if (restore)
    return (
      native +
      `\n$s=Get-Content -LiteralPath ${psQuote(backup)} -Raw|ConvertFrom-Json\nRestore-Sq $s\nWrite-Output 'Session restored. Exited processes require no undo.'`
    );
  const p = validateCompetitive(profile),
    gpu = { normal: 2, above: 3 }[p.gpu],
    io = { normal: 2, low: 1, verylow: 0 }[p.io];
  // Java executables are intentionally excluded: Minecraft.Java is a synthetic detection marker.
  const names = PROCESS_NAMES[p.game].filter((n) => n !== "Minecraft.Java");
  return (
    native +
    `
$session=(Get-Process -Id $PID).SessionId
$names=@(${names.map(psQuote).join(",")})
$targets=@(Get-Process|Where-Object {$_.ProcessName -in $names -and $_.SessionId -eq $session})
if(!$targets.Count){throw 'Start the game first. Java clients need their existing Minecraft-specific priority control.'}
$saved=[pscustomobject]@{rows=@(foreach($p in $targets){[pscustomobject]@{id=$p.Id;started=$p.StartTime.ToUniversalTime().Ticks.ToString();cpu=${p.cpu === "unchanged" ? "$null" : "[string]$p.PriorityClass"};gpu=${gpu === undefined ? "$null" : "[SqScheduling]::Gpu($p.Handle)"};io=${io === undefined ? "$null" : "[SqScheduling]::Io($p.Handle)"}}});power=$null}
${p.power ? `$active=(& powercfg /getactivescheme)-join '';if($LASTEXITCODE -ne 0 -or $active -notmatch '[a-fA-F0-9-]{36}'){throw 'Cannot read the active power plan.'};$saved.power=$Matches[0]` : ""}
$saved|ConvertTo-Json -Depth 5|Set-Content -LiteralPath ${psQuote(backup)} -Encoding UTF8
try {
 foreach($r in $saved.rows){$p=Get-Process -Id $r.id -ErrorAction Stop;if($p.StartTime.ToUniversalTime().Ticks.ToString() -ne $r.started){throw 'Game restarted; retry the session.'}
 ${p.cpu === "unchanged" ? "" : `$p.PriorityClass=${psQuote(p.cpu)};$p.Refresh();if([string]$p.PriorityClass -ne ${psQuote(p.cpu)}){throw 'CPU priority verification failed.'}`}
 ${gpu === undefined ? "" : `[SqScheduling]::Gpu($p.Handle,${gpu})`}
 ${io === undefined ? "" : `[SqScheduling]::Io($p.Handle,${io})`}
 Write-Output ('Scheduling verified for '+$p.ProcessName+' / PID '+$p.Id)
 }
 ${p.power ? `& powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c;if($LASTEXITCODE -ne 0){throw 'High Performance plan is unavailable on this PC.'};if(((& powercfg /getactivescheme)-join '') -notmatch '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'){throw 'Power plan verification failed.'}` : ""}
}catch{ $reason=$_;Restore-Sq $saved;throw $reason }
`
  );
}
