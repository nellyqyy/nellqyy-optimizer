import { registerStudio } from "./studio.js";
import { registerSeasonGames } from "./season-games.js";
import { registerCompetitive } from "./competitive.js";
import { registerAppSettings } from "./app-settings.js";
import { registerApps } from "./apps.js";
import { registerNextGames } from "./next-games.js";
import { registerSiegeBeta } from "./siege-beta.js";
import { registerGameWindows } from "./game-windows.js";
import { registerWindowsTools } from "./windowsTools.js";
import { priorityScript } from "./core/priority.js";
import { app, ipcMain, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileRecovery, selectIniSetting, fileError } from "./core/recovery.js";
import { registerGameConfig } from "./game-config.js";
import { registerMinecraft } from "./minecraft.js";
import { registerGameTools } from "./gameTools.js";
import catalog from "../shared/optimizations.json" with { type: "json" };
import {
  atomicWrite,
  decodeFile,
  iniEntries,
  patchIni,
  replaceXmlQuality,
  hash,
} from "./core/files.js";
import {
  runPowerShell,
  requireSuccess,
  psQuote,
  registryScript,
} from "./core/powershell.js";
import { processStatus, requireClosed } from "./core/processes.js";
let busy = false;
export const isOptimizerBusy = () => busy;
const root = () => path.join(app.getPath("userData"), "optimization-backups");
const statePath = () => path.join(root(), "state.json");
function loadState() {
  if (!fs.existsSync(statePath())) return {};
  return JSON.parse(fs.readFileSync(statePath(), "utf8"));
}
function saveState(s) {
  atomicWrite(statePath(), JSON.stringify(s, null, 2));
}
function walk(dir, depth = 3) {
  if (!fs.existsSync(dir) || depth < 0) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isSymbolicLink()
        ? []
        : e.isDirectory()
          ? walk(path.join(dir, e.name), depth - 1)
          : [path.join(dir, e.name)],
    );
}
export function siegeFiles() {
  const homes = [
    app.getPath("documents"),
    path.join(os.homedir(), "Documents"),
    process.env.OneDrive && path.join(process.env.OneDrive, "Documents"),
  ].filter(Boolean);
  return [
    ...new Set(
      homes.flatMap((d) =>
        ["Rainbow Six - Siege", "Rainbow Six Siege"].flatMap((n) =>
          walk(path.join(d, "My Games", n)).filter(
            (f) => path.basename(f).toLowerCase() === "gamesettings.ini",
          ),
        ),
      ),
    ),
  ];
}
function resolveProfile(file) {
  const files = siegeFiles();
  if (!files.length)
    throw new Error(
      "No Siege GameSettings.ini found. Launch Siege once and exit, then refresh.",
    );
  if (file) {
    if (!files.includes(file))
      throw new Error("Choose a detected Siege profile.");
    return file;
  }
  if (files.length !== 1)
    throw new Error("Multiple Siege profiles found. Select a profile first.");
  return files[0];
}
function snapshotFile(file, record) {
  const b = fs.readFileSync(file);
  atomicWrite(record.backup, b);
  record.file = file;
  record.beforeHash = hash(b);
  return decodeFile(b);
}
function writeVerified(file, data) {
  atomicWrite(file, data);
  if (!fs.readFileSync(file).equals(data))
    throw new Error("File verification failed.");
}
function restoreFile(record) {
  const current = fs.readFileSync(record.file);
  if (record.afterHash && hash(current) !== record.afterHash)
    throw new Error(
      "The file changed after this tweak. Open backups and restore manually to avoid overwriting newer settings.",
    );
  writeVerified(record.file, fs.readFileSync(record.backup));
}
function iniUndo(record) {
  const source = decodeFile(fs.readFileSync(record.file));
  const current = iniEntries(source.text);
  for (const e of record.edits) {
    const found = current.filter(
      (x) => x.section === e.section && x.key === e.key,
    );
    if (found.length !== 1 || found[0].value !== e.value)
      throw new Error(
        "This setting changed outside the optimizer. Restore it manually from the backup.",
      );
  }
  writeVerified(
    record.file,
    source.encode(patchIni(source.text, record.originals)),
  );
}
export function registerOptimizerIpc({ handle, assertAuthorized, presence }) {
  const emit = (event, id, line, type = "out") => {
    if (!event.sender.isDestroyed())
      event.sender.send("operation-progress", { id, line, type });
  };
  const operation = (channel, fn) =>
    handle(channel, async (event, payload) => {
      await assertAuthorized();
      if (process.platform !== "win32")
        return {
          success: false,
          error: "Optimizations require Windows.",
          output: "",
          code: 1,
        };
      if (busy)
        return {
          success: false,
          error: "Another operation is still running.",
          output: "",
          code: 1,
        };
      busy = true;
      presence.set("Applying system optimizations");
      const id = payload?.id || channel;
      const log = (s, t) => emit(event, id, s, t);
      try {
        log("Running script…");
        const result = await fn(payload || {}, log);
        const structured =
          result &&
          typeof result === "object" &&
          typeof result.message === "string";
        const output = structured ? result.message : result;
        const status = structured ? result.status : "success";
        if (status === "unchanged") log("No change needed.");
        else log("Script ran successfully.");
        return {
          success: true,
          status,
          output: output || "Tweaks applied and verified.",
          error: "",
          code: 0,
        };
      } catch (e) {
        log(e.message, "err");
        return { success: false, output: "", error: e.message, code: 1 };
      } finally {
        busy = false;
        presence.set("Optimizing systems");
      }
    });
  registerStudio({
    handle,
    operation,
    root,
    loadState,
    saveState,
    isBusy: () => busy,
  });
  registerSeasonGames({
    handle,
    operation,
    root,
    loadState,
    saveState,
    isBusy: () => busy,
  });
  registerCompetitive({
    handle,
    operation,
    assertAuthorized,
    acquire: () => {
      if (busy) return false;
      busy = true;
      return true;
    },
    release: () => {
      busy = false;
    },
  });
  registerApps({ handle, operation, root, loadState, saveState });
  registerAppSettings({
    handle,
    operation,
    loadState,
    saveState,
    isBusy: () => busy,
  });
  registerNextGames({
    handle,
    operation,
    root,
    loadState,
    saveState,
    isBusy: () => busy,
  });
  registerSiegeBeta({
    handle,
    operation,
    resolveProfile,
    requireClosed,
    root,
    loadState,
    saveState,
  });
  registerWindowsTools({ handle, operation, loadState, saveState });
  registerGameWindows({
    handle,
    operation,
    loadState,
    saveState,
    isBusy: () => busy,
  });
  registerGameTools({ handle, operation, root, loadState, saveState });
  registerMinecraft({ handle, operation, root, loadState, saveState });
  registerGameConfig({ handle, operation, root, loadState, saveState });
  handle("process-status", () => processStatus());
  handle("system-info", () => ({
    cpu: os.cpus()[0]?.model || "Unavailable",
    threads: os.cpus().length,
    memory: `${(os.totalmem() / 1024 ** 3).toFixed(1)} GB`,
    freeMemory: `${(os.freemem() / 1024 ** 3).toFixed(1)} GB`,
    platform: `${os.type()} ${os.release()}`,
    architecture: os.arch(),
  }));
  handle("optimization-state", async () => {
    const s = loadState();
    if (!busy && process.platform === "win32") {
      const active = catalog.filter(
        (i) => i.type === "priority" && s[i.id]?.enabled,
      );
      for (const i of active) {
        const r = await runPowerShell(
          `$rows=@(Get-Content -LiteralPath ${psQuote(s[i.id].backup)} -Raw | ConvertFrom-Json)
$alive=@(foreach($r in $rows){$p=Get-Process -Id $r.id -ErrorAction SilentlyContinue; if($p -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $r.started){$p.Id}})
Write-Output $alive.Count`,
          () => {},
          10000,
        );
        if (r.success && r.output.trim() === "0") {
          const latest = loadState();
          if (latest[i.id]?.backup === s[i.id].backup && !busy) {
            latest[i.id] = {
              ...latest[i.id],
              enabled: false,
              status: "expired",
            };
            saveState(latest);
            s[i.id] = latest[i.id];
          }
        }
      }
    }
    return { state: s, catalog: catalog.map(({ entries, ...x }) => x) };
  });
  handle("siege-profiles", () => siegeFiles());
  handle("siege-read", (_e, { file }) => {
    const p = resolveProfile(file);
    return {
      file: p,
      text: decodeFile(fs.readFileSync(p)).text,
      hash: hash(fs.readFileSync(p)),
    };
  });
  handle("open-backups", async () => {
    fs.mkdirSync(root(), { recursive: true });
    const error = await shell.openPath(root());
    if (error) throw new Error(error);
    return { success: true };
  });
  operation("optimization-toggle", async ({ id, enabled, profile }, log) => {
    if (typeof enabled !== "boolean") throw new Error("Invalid toggle state.");
    const item = catalog.find((x) => x.id === id);
    if (!item) throw new Error("Unknown optimization.");
    let state = loadState(),
      previous = state[id];
    if (
      id === "roblox-quality" &&
      enabled &&
      (state["roblox-editor"]?.enabled ||
        state["roblox-editor"]?.status === "pending")
    )
      throw new Error(
        "Undo the Roblox graphics-editor change before enabling the low-quality tweak.",
      );
    if (previous && ["pending", "failed"].includes(previous.status)) {
      if (previous.file) {
        const outcome = fileRecovery(previous);
        if (outcome === "unchanged") {
          previous.status = "failed";
          previous.retryAllowed = true;
          previous.enabled = false;
          saveState(state);
        } else if (outcome === "applied") {
          previous.status = "applied";
          previous.enabled = true;
          previous.error = "";
          saveState(state);
        } else
          throw new Error(
            "The settings file differs from both the backup and the last attempted change. Open backups to review it; nothing was overwritten.",
          );
      } else if (
        previous.moved?.length ||
        previous.status === "pending" ||
        (previous.backup &&
          fs.existsSync(previous.backup) &&
          !previous.retryAllowed)
      ) {
        throw new Error(
          "The previous attempt has a backup that needs recovery. Use Restore backup on this tweak before retrying.",
        );
      }
    }
    if (!enabled) {
      if (!previous?.enabled) return "Already off; no changes made.";
      if (item.type === "registry")
        requireSuccess(
          await runPowerShell(
            registryScript(item.entries, previous.backup, true),
            log,
          ),
        );
      else if (item.type === "priority")
        requireSuccess(
          await runPowerShell(priorityScript(item, previous.backup, true), log),
        );
      else {
        await requireClosed(item.games[0]);
        if (item.type === "ini") iniUndo(previous);
        else restoreFile(previous);
      }
      state[id] = { ...previous, enabled: false, status: "restored" };
      saveState(state);
      return "Previous settings restored and verified.";
    }
    if (previous?.enabled) return "Already enabled; script was not run twice.";
    // Validate file prerequisites before making a pending record or backup.
    let prepared = null;
    try {
      if (item.type === "ini") {
        await requireClosed("siege");
        const file = resolveProfile(profile);
        const bytes = fs.readFileSync(file),
          source = decodeFile(bytes);
        const originals = selectIniSetting(iniEntries(source.text), item);
        const edits = originals.map((e) => ({ ...e, value: item.value }));
        prepared = {
          file,
          bytes,
          source,
          originals,
          edits,
          output: source.encode(patchIni(source.text, edits)),
        };
      } else if (item.type === "roblox-quality") {
        await requireClosed("roblox");
        const file = path.join(
          process.env.LOCALAPPDATA,
          "Roblox",
          "GlobalBasicSettings_13.xml",
        );
        if (!fs.existsSync(file))
          throw Error(
            "Roblox settings XML not found. Launch the desktop client once first.",
          );
        const bytes = fs.readFileSync(file),
          source = decodeFile(bytes);
        prepared = {
          file,
          bytes,
          source,
          output: source.encode(replaceXmlQuality(source.text, 1)),
        };
      }
    } catch (error) {
      state[id] = {
        ...previous,
        enabled: false,
        status: "blocked",
        retryAllowed: true,
        error: fileError(error),
      };
      saveState(state);
      throw Error(state[id].error);
    }
    const record = {
      enabled: false,
      status: "pending",
      backup: path.join(root(), `${id}-${crypto.randomUUID()}.bak`),
      at: new Date().toISOString(),
    };
    fs.mkdirSync(root(), { recursive: true });
    // Keep a durable pending record before any system mutation.
    state[id] = record;
    saveState(state);
    try {
      if (item.type === "registry")
        requireSuccess(
          await runPowerShell(registryScript(item.entries, record.backup), log),
        );
      else if (item.type === "priority")
        requireSuccess(
          await runPowerShell(priorityScript(item, record.backup), log),
        );
      else if (item.type === "ini" || item.type === "roblox-quality") {
        const { file, bytes, output } = prepared;
        if (hash(fs.readFileSync(file)) !== hash(bytes))
          throw Error(
            "The settings file changed during preparation. Refresh and retry.",
          );
        atomicWrite(record.backup, bytes);
        record.file = file;
        record.beforeHash = hash(bytes);
        record.afterHash = hash(output);
        if (item.type === "ini") {
          record.originals = prepared.originals;
          record.edits = prepared.edits;
        }
        saveState(state);
        writeVerified(file, output);
        log(`Saved and verified ${file}`);
      } else if (item.type === "dns")
        requireSuccess(
          await runPowerShell(
            "ipconfig.exe /flushdns\nif($LASTEXITCODE -ne 0){throw ('ipconfig failed with exit code '+$LASTEXITCODE)}",
            log,
          ),
        );
      else if (item.type === "logs") {
        await requireClosed(item.games[0]);
        const dir =
          item.id === "roblox-logs"
            ? path.join(process.env.LOCALAPPDATA, "Roblox", "logs")
            : path.join(process.env.LOCALAPPDATA, "VALORANT", "Saved", "Logs");
        if (!fs.existsSync(dir)) throw new Error("Log directory not found.");
        const files = walk(dir).filter(
          (f) => fs.statSync(f).mtimeMs < Date.now() - 7 * 86400000,
        );
        record.moved = [];
        record.archive = record.backup + ".files";
        fs.mkdirSync(record.archive, { recursive: true });
        saveState(state);
        for (const f of files) {
          const to = path.join(record.archive, path.relative(dir, f));
          fs.mkdirSync(path.dirname(to), { recursive: true });
          record.moved.push({ from: f, to });
          saveState(state);
          fs.renameSync(f, to);
          log(`Archived ${path.basename(f)}`);
        }
        log(`${files.length} old logs archived.`);
      }
      record.enabled = !item.oneShot;
      record.status = "applied";
      saveState(state);
      return item.oneShot
        ? "Task completed. This is a one-time action; no optimization was switched on."
        : "Tweaks applied and verified. You can switch this off to restore the previous values.";
    } catch (e) {
      record.error = fileError(e);
      record.status = "failed";
      if (record.file) {
        const outcome = fileRecovery(record);
        record.retryAllowed = outcome === "unchanged";
        if (outcome === "applied") {
          record.enabled = true;
          record.status = "applied";
          log(
            "The intended file change is present; it can be restored with the switch.",
          );
        }
      } else
        record.retryAllowed =
          !fs.existsSync(record.backup) && !record.moved?.length;
      saveState(state);
      throw Error(record.error);
    }
  });
  operation("optimization-recover", async ({ id }, log) => {
    const item = catalog.find((x) => x.id === id),
      state = loadState(),
      record = state[id];
    if (!item || !record || !["pending", "failed"].includes(record.status))
      throw Error("No interrupted or failed operation to recover.");
    if (record.file) {
      await requireClosed(item.games[0]);
      const outcome = fileRecovery(record);
      if (outcome === "manual")
        throw Error(
          "The file changed outside this operation. Restore manually from backups to preserve newer settings.",
        );
      if (outcome === "applied") {
        if (item.type === "ini") iniUndo(record);
        else restoreFile(record);
      }
    } else if (record.backup && fs.existsSync(record.backup)) {
      if (item.type === "registry")
        requireSuccess(
          await runPowerShell(
            registryScript(item.entries, record.backup, true),
            log,
          ),
        );
      else if (item.type === "priority")
        requireSuccess(
          await runPowerShell(priorityScript(item, record.backup, true), log),
        );
      else throw Error("Open backups to review this one-time operation.");
    } else if (record.moved?.length)
      throw Error("Archived logs must be reviewed in the backup folder.");
    record.enabled = false;
    record.status = "restored";
    record.error = "";
    record.retryAllowed = true;
    saveState(state);
    return "Recovery completed. Original settings are restored, or the file was confirmed unchanged. You can retry.";
  });
  operation("siege-save", async ({ file, text, expectedHash }, log) => {
    await requireClosed("siege");
    const p = resolveProfile(file),
      b = fs.readFileSync(p);
    if (hash(b) !== expectedHash)
      throw new Error(
        "Siege settings changed since loading. Reload the profile before saving.",
      );
    if (typeof text !== "string" || text.length > 500000)
      throw new Error("Invalid INI content.");
    const edits = iniEntries(text).filter((e) => EDITABLE_KEYS.has(e.key));
    if (!edits.length) throw new Error("No supported settings found.");
    const source = decodeFile(b);
    const current = iniEntries(source.text);
    const changed = edits.filter((e) =>
      current.some(
        (x) =>
          x.section.toLowerCase() === e.section.toLowerCase() &&
          x.key === e.key &&
          x.value !== e.value,
      ),
    );
    if (!changed.length) return "No settings changed.";
    for (const e of changed) validateIniValue(e);
    const state = loadState();
    for (const v of Object.values(state))
      if (v.file === p && (v.enabled || v.status === "pending")) {
        const overlap =
          !v.edits ||
          changed.some((e) =>
            v.edits.some(
              (t) =>
                t.section.toLowerCase() === e.section.toLowerCase() &&
                t.key.toLowerCase() === e.key.toLowerCase(),
            ),
          );
        if (overlap)
          throw new Error(
            "A changed setting overlaps an active or interrupted file tweak. Restore that tweak first; unrelated display edits can be saved.",
          );
      }
    const output = source.encode(patchIni(source.text, changed)),
      backup = path.join(root(), `siege-editor-${crypto.randomUUID()}.ini`);
    atomicWrite(backup, b);
    writeVerified(p, output);
    log(`Backup: ${backup}`);
    log(`Updated ${changed.length} settings in ${p}`);
    return "GameSettings.ini saved and verified. Launch Siege to use it.";
  });
}
const EDITABLE_KEYS = new Set([
  "OverallQualityLevelName",
  "FPSLimit",
  "NVReflex",
  "VSync",
  "DefaultFOV",
  "ResolutionWidth",
  "ResolutionHeight",
  "RefreshRate",
  "WindowMode",
  "AspectRatio",
  "Brightness",
  "AntiAliasing",
  "Geometry",
  "Lighting",
  "Shadow",
  "Texture",
  "VFX",
  "TextureFiltering",
  "Reflection",
  "AO",
  "LensEffects",
  "DOF",
  "Sharpness",
  "RenderScalingFactor",
  "RawInputMouseKeyboard",
  "RawInputMousePreProcess",
  "DynamicRangeMode",
  "DynamicRange",
]);
function validateIniValue({ key, value }) {
  if (key === "OverallQualityLevelName") {
    if (value !== "Custom")
      throw Error("Only Custom quality mode can be selected by this editor.");
    return;
  }
  const ranges = {
    FPSLimit: [0, 1000],
    NVReflex: [0, 2],
    VSync: [0, 2],
    DefaultFOV: [60, 90],
    ResolutionWidth: [640, 16384],
    ResolutionHeight: [480, 8640],
    RefreshRate: [0, 1000],
    WindowMode: [0, 2],
    AspectRatio: [0, 10],
    Brightness: [0, 100],
    AntiAliasing: [0, 5],
    Geometry: [0, 5],
    Lighting: [0, 5],
    Shadow: [0, 5],
    Texture: [0, 5],
    VFX: [0, 5],
    TextureFiltering: [0, 5],
    Reflection: [0, 5],
    AO: [0, 3],
    LensEffects: [0, 2],
    DOF: [0, 1],
    Sharpness: [0, 10],
    RenderScalingFactor: [1, 10],
    RawInputMouseKeyboard: [0, 1],
    RawInputMousePreProcess: [0, 1],
    DynamicRangeMode: [0, 2],
    DynamicRange: [0, 2],
  };
  const n = Number(value),
    [min, max] = ranges[key];
  if (!value || !Number.isFinite(n) || n < min || n > max)
    throw new Error(`Invalid ${key}: expected ${min}–${max}.`);
}
