import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { atomicWrite } from "./core/files.js";
import { runPowerShell, requireSuccess } from "./core/powershell.js";
import { processStatus } from "./core/processes.js";
import { validateCompetitive, competitiveScript } from "./core/competitive.js";
export function registerCompetitive({
  handle,
  operation,
  assertAuthorized,
  acquire,
  release,
}) {
  const file = () =>
      path.join(app.getPath("userData"), "competitive-session.json"),
    backup = () =>
      path.join(app.getPath("userData"), "competitive-original.json");
  const load = () =>
    fs.existsSync(file())
      ? JSON.parse(fs.readFileSync(file(), "utf8"))
      : { profiles: {}, active: null };
  const save = (s) => atomicWrite(file(), JSON.stringify(s, null, 2));
  async function end(log) {
    const s = load();
    if (!s.active) return "No active session.";
    if (!fs.existsSync(backup()))
      throw Error(
        "Session recovery file is missing. Restore priorities and the previous power plan manually before clearing this record.",
      );
    requireSuccess(
      await runPowerShell(competitiveScript(null, backup(), true), log),
    );
    s.active = null;
    s.lastError = "";
    save(s);
    return "Previous session priorities and power plan restored.";
  }
  async function start(profile, log) {
    const p = validateCompetitive(profile),
      s = load();
    if (s.active) throw Error("End or recover the existing session first.");
    if (fs.existsSync(backup())) fs.unlinkSync(backup());
    s.lastError = "";
    s.active = { ...p, status: "pending", startedAt: Date.now() };
    save(s);
    try {
      requireSuccess(await runPowerShell(competitiveScript(p, backup()), log));
      s.active.status = "active";
      save(s);
      return "Competitive session active. Restore here or close the game to end it.";
    } catch (e) {
      if (!fs.existsSync(backup())) {
        s.active = null;
        save(s);
      }
      throw e;
    }
  }
  handle("competitive-read", async () => ({
    ...load(),
    processes: await processStatus(),
  }));
  handle("competitive-save", (_e, p) => {
    if (!acquire()) throw Error("Wait for the current operation.");
    try {
      const profile = validateCompetitive(p),
        s = load();
      s.profiles[p.game] = profile;
      save(s);
      return { success: true };
    } finally {
      release();
    }
  });
  operation("competitive-start", start);
  operation("competitive-end", (_p, log) => end(log));
  let ticking = false,
    closed = false;
  const attempts = new Map();
  const timer = setInterval(async () => {
    if (ticking || closed || process.platform !== "win32" || !acquire()) return;
    ticking = true;
    try {
      const s = load(),
        status = await processStatus(true);
      if (!status.success) return;
      if (s.active) {
        if (s.active.status === "active" && !status[s.active.game]?.running)
          await end(() => {});
        return;
      }
      for (const p of Object.values(s.profiles)) {
        if (!p.auto) continue;
        const rows = status[p.game]?.processes || [];
        const fingerprint = rows.map((r) => r.pid).join(",");
        if (!fingerprint) {
          attempts.delete(p.game);
          continue;
        }
        if (attempts.get(p.game) === fingerprint) continue;
        attempts.set(p.game, fingerprint);
        await assertAuthorized();
        await start(p, () => {});
        break;
      }
    } catch (e) {
      const s = load();
      s.lastError = e.message;
      save(s);
    } finally {
      ticking = false;
      release();
    }
  }, 8000);
  timer.unref();
  app.on("before-quit", () => {
    closed = true;
    clearInterval(timer);
  });
  // Pending records deliberately survive crashes. Recovery is an explicit UI action.
}
