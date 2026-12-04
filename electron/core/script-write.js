import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hash } from "./files.js";
import { psQuote, runPowerShell, requireSuccess } from "./powershell.js";
// Payload is validated and produced by the main process, never executable renderer text.
export function verifiedWriteScript(file, beforeHash, bytes, payloadFile) {
  if (!/^[a-f0-9]{64}$/.test(beforeHash))
    throw Error("Invalid file fingerprint.");
  return `$file=${psQuote(file)}
if((Get-Item -LiteralPath $file).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Choose the actual game file, not a linked file.'}
if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne '${beforeHash}'){throw 'Game file changed. Reload before applying.'}
${payloadFile ? `$bytes=[IO.File]::ReadAllBytes(${psQuote(payloadFile)})` : `$bytes=[Convert]::FromBase64String('${bytes.toString("base64")}')`}
$sha=[Security.Cryptography.SHA256]::Create()
try {$digest=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()} finally {$sha.Dispose()}
if($digest -ne '${hash(bytes)}'){throw 'Prepared payload integrity check failed.'}
$temp=$file+'.sxq-'+[guid]::NewGuid().ToString('N')+'.tmp'
$swapBackup=$file+'.sxq-original-'+[guid]::NewGuid().ToString('N')+'.tmp'
try {
 [IO.File]::WriteAllBytes($temp,$bytes)
 if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne '${beforeHash}'){throw 'Game file changed during preparation.'}
 [IO.File]::Replace($temp,$file,$swapBackup)
 $actual=[Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
 if($actual -ne [Convert]::ToBase64String($bytes)){throw 'Write verification failed. Restore the saved profile.'}
 try {[IO.File]::Delete($swapBackup)} catch {Write-Output ('Safety copy retained at '+$swapBackup)}
 Write-Output 'Game configuration written and verified by PowerShell.'
} finally {if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Force}}`;
}
export async function writeWithPowerShell(file, beforeHash, bytes, log) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-script-"));
  try {
    const payload = path.join(dir, "payload.bin");
    fs.writeFileSync(payload, bytes, { mode: 0o600 });
    return requireSuccess(
      await runPowerShell(
        verifiedWriteScript(file, beforeHash, bytes, payload),
        log,
        20000,
      ),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
