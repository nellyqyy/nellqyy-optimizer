import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { hash } from "./files.js";
import { runPowerShell, requireSuccess, psQuote } from "./powershell.js";
export function treeFingerprint(target) {
  if (!fs.existsSync(target)) return "missing";
  let bytes = 0,
    count = 0;
  const entries = [];
  function walk(file, rel, depth) {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink())
      throw Error("Linked files or folders are not supported.");
    if (depth > 12 || ++count > 5000)
      throw Error("Configuration folder is too large.");
    if (st.isDirectory()) {
      entries.push([rel, "directory"]);
      for (const n of fs.readdirSync(file).sort())
        walk(path.join(file, n), path.posix.join(rel, n), depth + 1);
    } else if (st.isFile()) {
      bytes += st.size;
      if (bytes > 128 * 1024 * 1024)
        throw Error("Configuration backup exceeds 128 MB.");
      entries.push([rel, hash(fs.readFileSync(file))]);
    } else throw Error("Unsupported file type.");
  }
  for (let current = path.resolve(target); ; current = path.dirname(current)) {
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink())
      throw Error("Choose a real folder, not a linked folder.");
    if (path.dirname(current) === current) break;
  }
  walk(target, "", 0);
  return hash(JSON.stringify(entries));
}
export async function moveConfig(from, to, log) {
  requireSuccess(
    await runPowerShell(
      `$source=${psQuote(from)}
$destination=${psQuote(to)}
if(!(Test-Path -LiteralPath $source)){throw 'Source configuration is missing.'}
if(Test-Path -LiteralPath $destination){throw 'Archive destination already exists.'}
if((Get-Item -LiteralPath $source).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Linked folders are not supported.'}
Move-Item -LiteralPath $source -Destination $destination -ErrorAction Stop
if((Test-Path -LiteralPath $source) -or !(Test-Path -LiteralPath $destination)){throw 'Move verification failed.'}
Write-Output 'Configuration archived by PowerShell; no files deleted.'`,
      log,
      20000,
    ),
  );
}
export function createConfigRepair({
  key,
  target,
  loadState,
  saveState,
  requireClosed,
  move = moveConfig,
}) {
  function read() {
    const r = loadState()[key],
      file = r?.active ? r.target : target();
    return {
      target: file,
      hash: treeFingerprint(file),
      active: !!r?.active,
      recoverable: r?.status === "pending" || r?.status === "restoring",
      archive: r?.archive || "",
      backupValid: r?.active && treeFingerprint(r.archive) === r.originalHash,
    };
  }
  async function toggle({ enabled, expectedHash, confirmed }, log) {
    if (typeof enabled !== "boolean" || confirmed !== true)
      throw Error("Review and confirm this repair first.");
    await requireClosed();
    const state = loadState(),
      old = state[key],
      file = old?.active ? old.target : target();
    const current = treeFingerprint(file);
    if (current !== expectedHash)
      throw Error(
        "Configuration changed. Refresh and review the repair again.",
      );
    if (
      Object.values(state).some(
        (r) =>
          r !== old &&
          (r.enabled || r.status === "pending") &&
          r.file &&
          (r.file === file || r.file.startsWith(file + path.sep)),
      )
    )
      throw Error(
        "Restore active file tweaks before archiving or restoring this configuration.",
      );
    if (enabled) {
      if (old?.active) throw Error("Restore the existing archive first.");
      if (current === "missing") throw Error("No configuration to archive.");
      const record = {
        kind: "config-repair",
        active: true,
        status: "pending",
        target: file,
        archive: file + ".sxq-backup-" + crypto.randomUUID(),
        originalHash: current,
      };
      state[key] = record;
      saveState(state);
      await move(file, record.archive, log);
      if (
        treeFingerprint(record.archive) !== current ||
        treeFingerprint(file) !== "missing"
      )
        throw Error("Archive verification failed. Review the saved backup.");
      state[key] = { ...record, status: "applied" };
      saveState(state);
      return "Configuration archived. Launch the game to create fresh defaults. Your keybinds/display settings may reset. Use Restore to return to the original configuration.";
    }
    if (!old?.active) return "No active repair to restore.";
    // A crash before the archive move or after the final restore must also be recoverable.
    if (
      treeFingerprint(old.archive) === "missing" &&
      current === old.originalHash
    ) {
      state[key] = { ...old, active: false, status: "restored" };
      saveState(state);
      return "Original configuration is already in place. Recovery completed.";
    }
    if (treeFingerprint(old.archive) !== old.originalHash)
      throw Error(
        "Original backup changed or is missing. Restore manually after review.",
      );
    const record = {
      ...old,
      status: "restoring",
      displaced:
        current === "missing"
          ? old.displaced
          : file + ".sxq-generated-" + crypto.randomUUID(),
    };
    state[key] = record;
    saveState(state);
    if (current !== "missing") await move(file, record.displaced, log);
    await move(record.archive, file, log);
    if (treeFingerprint(file) !== record.originalHash)
      throw Error(
        "Restore verification failed. Keep the archives for recovery.",
      );
    state[key] = { ...record, active: false, status: "restored" };
    saveState(state);
    return "Original configuration restored. Any newly generated configuration was preserved in a separate .sxq-generated archive beside it.";
  }
  return { read, toggle };
}
