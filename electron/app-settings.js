import { appSessionScan, appSessionSet } from "./core/app-session.js";
import presets from "../shared/studio-apps.json" with { type: "json" };
import { app, dialog, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import apps from "../shared/apps.json" with { type: "json" };
import { atomicWrite, hash } from "./core/files.js";
import { noLinks } from "./core/app-cache.js";
import { runPowerShell, requireSuccess } from "./core/powershell.js";
import {
  gpuReadScript,
  gpuWriteScript,
  createGpuControl,
} from "./core/game-windows.js";
import {
  appSettingDefinitions,
  validateAppExe,
  creatorApps,
  registryReadManyScript,
  registryChangeScript,
  createAppSettingControl,
} from "./core/app-actions.js";
export function registerAppSettings({
  handle,
  operation,
  loadState,
  saveState,
  isBusy = () => false,
}) {
  const known = (id) => {
    if (!apps.some((a) => a.id === id)) throw Error("Unknown app.");
  };
  const file = () => path.join(app.getPath("userData"), "app-executables.json");
  const selections = () =>
    fs.existsSync(file()) ? JSON.parse(fs.readFileSync(file(), "utf8")) : {};
  const selected = (id) => {
    known(id);
    const f = selections()[id];
    return f ? validateAppExe(id, f) : "";
  };
  const exec = async (script, log = () => {}) =>
    requireSuccess(await runPowerShell(script, log, 15000));
  const read = async (items) =>
    JSON.parse(await exec(registryReadManyScript(items)));
  const control = (id, item, log = () => {}) =>
    createAppSettingControl({
      key: "app-setting-" + id + "-" + item.id,
      item,
      read: async () => (await read([item]))[0],
      write: (before, after) =>
        exec(registryChangeScript(item, before, after), log),
      loadState,
      saveState,
    });
  const gpu = (f, log = () => {}) =>
    createGpuControl({
      key: "app-gpu-" + hash(f.toLowerCase()).slice(0, 24),
      read: async () => JSON.parse(await exec(gpuReadScript(f))),
      write: (before, after) => exec(gpuWriteScript(f, before, after), log),
      loadState,
      saveState,
    });
  async function status(id) {
    known(id);
    const definitions = appSettingDefinitions(id),
      snap = definitions.length ? await read(definitions) : [],
      items = [];
    for (const item of definitions) {
      const c = createAppSettingControl({
        key: "app-setting-" + id + "-" + item.id,
        item,
        read: async () => snap.find((r) => r.id === item.id),
        write: () => {},
        loadState,
        saveState,
      });
      items.push({
        ...item,
        path: undefined,
        name: undefined,
        target: undefined,
        policy: undefined,
        startup: undefined,
        ...(await c.status()),
      });
    }
    const f = creatorApps.includes(id) ? selected(id) : "";
    return {
      items,
      file: f,
      session: loadState()["studio-session-" + id]?.level || null,
      creator: creatorApps.includes(id),
      gpu: f ? await gpu(f).status() : { enabled: false, recoverable: false },
    };
  }
  handle("apps-controls", (_e, p) => status(p?.id));
  handle("apps-executable", async (_e, p) => {
    known(p?.id);
    if (loadState()["studio-session-" + p.id])
      throw Error("Restore the app session first.");
    if (!creatorApps.includes(p.id))
      throw Error("Unsupported executable selection.");
    if (isBusy()) throw Error("Wait for the current operation.");
    const old = selected(p.id);
    if (old) {
      const s = await gpu(old).status();
      if (s.enabled || s.recoverable)
        throw Error("Restore the GPU change before changing the selected app.");
    }
    const r = await dialog.showOpenDialog({
      title: "Choose " + apps.find((a) => a.id === p.id).name + " executable",
      properties: ["openFile"],
      filters: [{ name: "Windows executable", extensions: ["exe"] }],
    });
    if (r.canceled) return { canceled: true };
    if (isBusy() || selected(p.id) !== old)
      throw Error("Selection changed; retry.");
    if (old) {
      const s = await gpu(old).status();
      if (s.enabled || s.recoverable)
        throw Error("Restore the current GPU preference first.");
    }
    if (isBusy()) throw Error("Wait for the current operation.");
    const f = validateAppExe(p.id, r.filePaths[0]);
    noLinks(f);
    if (!fs.statSync(f).isFile()) throw Error("Choose a regular executable.");
    const values = selections();
    values[p.id] = f;
    atomicWrite(file(), JSON.stringify(values, null, 2));
    return status(p.id);
  });
  operation("studio-app-session", async (p, log) => {
    const a = presets.find((x) => x.id === p?.id);
    if (!a) throw Error("Unknown application.");
    const k = "studio-session-" + a.id,
      state = loadState(),
      prev = state[k];
    if (p.restore === true) {
      if (!prev) return "No session to restore.";
      await exec(appSessionSet(prev.file, prev.rows, prev.level, true), log);
      delete state[k];
      saveState(state);
      return "Restored surviving original processes. Closed processes need no restore.";
    }
    if (prev) throw Error("Restore the previous app session first.");
    const f = selected(a.id);
    if (!f || f !== p.file || !["AboveNormal", "BelowNormal"].includes(p.level))
      throw Error("Choose your app and an available session priority.");
    const rows = JSON.parse(await exec(appSessionScan(f)));
    if (!rows.length)
      throw Error("Open the selected app on this Windows session first.");
    const changed = rows.filter((r) => r.prior !== p.level);
    if (!changed.length)
      return {
        status: "unchanged",
        message: "The running app already uses that priority.",
      };
    const script = appSessionSet(f, changed, p.level, false);
    state[k] = { file: f, rows: changed, level: p.level };
    saveState(state);
    log("Original process priorities saved.");
    const count = Number(await exec(script, log));
    if (!count) {
      delete state[k];
      saveState(state);
      throw Error("The app exited before priorities could be changed.");
    }
    return (
      "Changed and verified priority on " + count + " running app process(es)."
    );
  });
  operation("studio-app-shortcut", async (p, log) => {
    const def = presets.find((a) => a.id === p?.id);
    if (!def || ["gpu", "policy"].includes(def.args))
      throw Error("No launch preset for this app.");
    const f = selected(def.id);
    if (!f || f !== p.file)
      throw Error("Choose and review the installed app first.");
    noLinks(f);
    if (!fs.statSync(f).isFile()) throw Error("Executable unavailable.");
    const dir = path.join(app.getPath("userData"), "launch-shortcuts");
    noLinks(dir);
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, def.id + ".lnk");
    noLinks(target);
    const matches = () => {
      const a = shell.readShortcutLink(target);
      return (
        path.normalize(a.target).toLowerCase() ===
          path.normalize(f).toLowerCase() && a.args === def.args
      );
    };
    if (fs.existsSync(target) && !matches())
      throw Error(
        "A different shortcut already occupies this path. Review it in the shortcuts folder.",
      );
    if (p.remove === true) {
      if (fs.existsSync(target)) fs.unlinkSync(target);
      return "Optional launch shortcut removed. Your original shortcut is unchanged.";
    }
    if (
      !fs.existsSync(target) &&
      !shell.writeShortcutLink(target, "create", {
        target: f,
        args: def.args,
        cwd: path.dirname(f),
        description: def.title + " — " + def.name,
      })
    )
      throw Error("Windows could not create this shortcut.");
    if (!matches()) throw Error("Shortcut verification failed.");
    log("Verified executable and launch options.");
    shell.showItemInFolder(target);
    return "Shortcut ready. Close the app, then open the selected shortcut. Use the normal shortcut for normal startup.";
  });
  operation("apps-setting", async (p, log) => {
    known(p?.id);
    const item = appSettingDefinitions(p.id).find((i) => i.id === p.setting);
    if (!item) throw Error("Unsupported app setting.");
    log("Backing up " + item.title + " before changing it…");
    return control(p.id, item, log).toggle(p.enabled);
  });
  operation("apps-gpu", async (p, log) => {
    const f = selected(p?.id);
    if (!f || p.file !== f)
      throw Error("Choose the app executable and refresh.");
    if (p.enabled) {
      noLinks(f);
      if (!fs.existsSync(f))
        throw Error("Selected executable no longer exists.");
    }
    const result = await gpu(f, log).toggle(p.enabled);
    return result.replaceAll("game", "app");
  });
}
