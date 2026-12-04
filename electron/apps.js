import { app, shell } from "electron";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import apps from "../shared/apps.json" with { type: "json" };
import { appProcesses, cacheInventory, noLinks } from "./core/app-cache.js";
import { runPowerShell, requireSuccess } from "./core/powershell.js";
export function registerApps({
  handle,
  operation,
  root,
  loadState,
  saveState,
  ensureClosed,
}) {
  const roots = () => ({
      roaming: app.getPath("appData"),
      local:
        process.env.LOCALAPPDATA ||
        path.join(app.getPath("home"), "AppData", "Local"),
    }),
    known = (id) => {
      if (!apps.some((a) => a.id === id)) throw Error("Unknown application.");
    };
  async function closed(id) {
    known(id);
    if (ensureClosed) return ensureClosed(id);
    const output = requireSuccess(
        await runPowerShell(
          "@(Get-Process | Select-Object -ExpandProperty ProcessName) | ConvertTo-Json -Compress",
          () => {},
          10000,
        ),
      ),
      names = JSON.parse(output || "[]");
    if (
      (Array.isArray(names) ? names : [names]).some((n) =>
        appProcesses[id].some(
          (p) => p.toLowerCase() === String(n).toLowerCase(),
        ),
      )
    )
      throw Error(
        "Quit the app completely, including tray/background processes, then retry.",
      );
  }
  handle("apps-status", () => ({
    apps: apps.map((a) => {
      let paths = [],
        error = "";
      try {
        paths = cacheInventory(a.id, roots());
      } catch (e) {
        error = e.message;
      }
      const r = loadState()["app-cache-" + a.id];
      return {
        id: a.id,
        paths,
        error,
        canReset: paths.length > 0,
        recoverable: !!r?.moves?.length && r.status !== "restored",
        status: r?.status || "off",
      };
    }),
  }));
  handle("apps-support", async (_e, p) => {
    known(p?.id);
    await shell.openExternal(apps.find((a) => a.id === p.id).url);
    return { success: true };
  });
  operation("apps-cache", async (p, log) => {
    known(p?.id);
    if (!["reset", "restore"].includes(p.action))
      throw Error("Unknown action.");
    await closed(p.id);
    const state = loadState(),
      key = "app-cache-" + p.id;
    let record = state[key];
    if (p.action === "reset") {
      if (record?.moves?.length && record.status !== "restored")
        throw Error("Restore the previous cache backup first.");
      const files = cacheInventory(p.id, roots());
      if (
        Object.entries(state).some(
          ([k, r]) =>
            k !== key &&
            r.kind === "app-cache" &&
            r.status !== "restored" &&
            r.moves?.some((m) => files.includes(m.file)),
        )
      )
        throw Error(
          "This shared cache already has a backup on another app page. Restore that backup first.",
        );
      if (!files.length)
        return {
          status: "unchanged",
          message: "No supported disposable caches found. No changes made.",
        };
      const dest = path.join(root(), "app-caches", crypto.randomUUID());
      fs.mkdirSync(dest, { recursive: true });
      record = {
        kind: "app-cache",
        app: p.id,
        status: "pending",
        moves: files.map((file, i) => ({
          file,
          backup: path.join(dest, String(i)),
        })),
      };
      state[key] = record;
      saveState(state);
      for (const m of record.moves) {
        noLinks(m.file);
        fs.renameSync(m.file, m.backup);
        log("Moved cache to backup: " + path.basename(m.file));
      }
      record.status = "backed-up";
      saveState(state);
      return "Cache folders moved to a local recovery backup. Restart the app to rebuild them. Project files and account storage were excluded. The first launch or preview may be slower while caches rebuild.";
    }
    if (!record?.moves?.length || record.status === "restored")
      return { status: "unchanged", message: "No cache backup to restore." };
    for (const m of record.moves) {
      noLinks(m.file);
      noLinks(m.backup);
      if (!fs.existsSync(m.backup) && !fs.existsSync(m.file))
        throw Error("Cache backup missing. Open backups to review.");
    }
    for (const m of record.moves) {
      if (!fs.existsSync(m.backup)) continue;
      if (fs.existsSync(m.file)) {
        const generated = m.backup + ".regenerated";
        if (fs.existsSync(generated))
          throw Error("Recovery files already exist. Open backups to review.");
        fs.renameSync(m.file, generated);
        log("Retained newly generated cache alongside backup.");
      }
      fs.mkdirSync(path.dirname(m.file), { recursive: true });
      fs.renameSync(m.backup, m.file);
    }
    record.status = "restored";
    saveState(state);
    return "Original caches restored. Any replacement caches were retained in the backup folder.";
  });
}
