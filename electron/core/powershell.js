import { spawn } from "node:child_process";
export const psQuote = (s) => "'" + String(s).replace(/'/g, "''") + "'";
export function runPowerShell(script, onLine = () => {}, timeout = 45000) {
  if (process.platform !== "win32")
    return Promise.resolve({
      success: false,
      output: "",
      error: "Windows desktop is required.",
      code: -1,
    });
  const body = `$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\n[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()\ntry {\n${script}\n} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }`;
  return new Promise((resolve) => {
    const child = spawn(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(body, "utf16le").toString("base64"),
      ],
      { windowsHide: true },
    );
    let output = "",
      error = "",
      timedOut = false,
      finished = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeout);
    child.stdout.on("data", (b) => {
      const s = b.toString("utf8");
      output = (output + s).slice(-100000);
      onLine(s, "out");
    });
    child.stderr.on("data", (b) => {
      const s = b.toString("utf8");
      error = (error + s).slice(-100000);
      onLine(s, "err");
    });
    const done = (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        success: code === 0 && !timedOut,
        output,
        error: timedOut
          ? "Script timed out; inspect the backup before retrying."
          : error,
        code: code ?? -1,
      });
    };
    child.on("error", (e) => {
      error = e.message;
      done(-1);
    });
    child.on("close", done);
  });
}
export const requireSuccess = (r) => {
  if (!r.success) throw new Error(r.error || r.output || "Script failed.");
  return r.output;
};
export function registryScript(entries, backup, restore = false) {
  const data = Buffer.from(JSON.stringify(entries)).toString("base64");
  return `$backup = ${psQuote(backup)}
$items = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${data}')) | ConvertFrom-Json
function Restore-Values($values) {
 foreach($v in $values) {
  if($v.exists) { if(!(Test-Path -LiteralPath $v.path)){New-Item -Path $v.path -Force | Out-Null}; New-ItemProperty -LiteralPath $v.path -Name $v.name -Value $v.value -PropertyType $v.kind -Force | Out-Null }
  elseif(Test-Path -LiteralPath $v.path) { $k=Get-Item -LiteralPath $v.path; if($k.GetValueNames() -contains $v.name){Remove-ItemProperty -LiteralPath $v.path -Name $v.name} }
 }
}
${
  restore
    ? `if(!(Test-Path -LiteralPath $backup)){throw 'Original registry backup is missing.'}
$values=@(Get-Content -LiteralPath $backup -Raw | ConvertFrom-Json)
Restore-Values $values
foreach($v in $values){$k=Get-Item -LiteralPath $v.path -ErrorAction SilentlyContinue; if($v.exists){if($null -eq $k -or [string]$k.GetValue($v.name) -ne [string]$v.value -or [string]$k.GetValueKind($v.name) -ne [string]$v.kind){throw 'Registry restore verification failed.'}}elseif($k -and $k.GetValueNames() -contains $v.name){throw 'Registry value was not removed.'}}
Write-Output 'Previous registry values restored and verified.'`
    : `$values=@(foreach($i in $items){$k=Get-Item -LiteralPath $i.path -ErrorAction SilentlyContinue; $exists=$k -and ($k.GetValueNames() -contains $i.name); [pscustomobject]@{path=$i.path; name=$i.name; exists=[bool]$exists; value=$(if($exists){$k.GetValue($i.name)}else{$null});kind=$(if($exists){[string]$k.GetValueKind($i.name)}else{$i.kind})}})
ConvertTo-Json -InputObject $values -Depth 8 | Set-Content -LiteralPath $backup -Encoding UTF8
Write-Output 'Saved previous registry values.'
try {
 foreach($i in $items){if(!(Test-Path -LiteralPath $i.path)){New-Item -Path $i.path -Force | Out-Null};New-ItemProperty -LiteralPath $i.path -Name $i.name -Value $i.value -PropertyType $i.kind -Force | Out-Null; $k=Get-Item -LiteralPath $i.path; if([string]$k.GetValue($i.name) -ne [string]$i.value -or [string]$k.GetValueKind($i.name) -ne $i.kind){throw 'Registry verification failed.'}; Write-Output ('Verified '+$i.name)}
} catch { $reason=$_; Restore-Values $values; throw $reason }`
}`;
}
