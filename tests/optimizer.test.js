import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { registerHooks } from "node:module";
import { hash } from "../electron/core/files.js";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nellqyy-test-"));
globalThis.nellqyyTest = {
  paths: {
    documents: path.join(temp, "Documents"),
    userData: path.join(temp, "UserData"),
  },
  closed: true,
};
const url = (s) => "data:text/javascript," + encodeURIComponent(s);
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "electron")
      return {
        shortCircuit: true,
        url: url(
          "export const app={on(){},getPath:n=>globalThis.nellqyyTest.paths[n]};export const dialog={showOpenDialog:async()=>({canceled:true})};export const ipcMain={};export const shell={openPath:async()=>''};",
        ),
      };
    if (
      (context.parentURL?.endsWith("/optimizerIpc.js") ||
        context.parentURL?.endsWith("/gameTools.js") ||
        context.parentURL?.endsWith("/minecraft.js")) &&
      specifier === "./core/processes.js"
    )
      return {
        shortCircuit: true,
        url: url(
          "export const processStatus=async()=>({success:true});export async function requireClosed(){if(!globalThis.nellqyyTest.closed)throw new Error('Close siege before changing its files.');}",
        ),
      };
    return next(specifier, context);
  },
});
const { registerOptimizerIpc } = await import("../electron/optimizerIpc.js");
hook.deregister();
const handlers = new Map(),
  lines = [];
let authorized = true;
registerOptimizerIpc({
  handle: (id, fn) => handlers.set(id, fn),
  assertAuthorized: async () => {
    if (!authorized) throw new Error("Sign in first.");
  },
  presence: { set() {} },
});
const event = {
  sender: {
    isDestroyed: () => false,
    send: (_channel, data) => lines.push(data),
  },
};
const call = (id, p) => handlers.get(id)(event, p);
const originalPlatform = process.platform;
const originalLocal = process.env.LOCALAPPDATA;
process.env.LOCALAPPDATA = path.join(temp, "Local");
const profile = path.join(
  globalThis.nellqyyTest.paths.documents,
  "My Games",
  "Rainbow Six - Siege",
  "profile-1",
  "GameSettings.ini",
);
const source =
  "[DISPLAY_SETTINGS]\r\nVSync=1\r\nRefreshRate=60.000000\r\nDefaultFOV=80\r\n[DISPLAY]\r\nFPSLimit=0\r\n[INPUT]\r\nMouseYawSensitivity=39\r\n[HARDWARE_INFO]\r\nGPUInfo=1234\r\n";
fs.mkdirSync(path.dirname(profile), { recursive: true });
fs.writeFileSync(profile, source);

test("file-backed execution, undo, conflict and failure behavior", async () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  try {
    assert.deepEqual((await call("optimization-state")).state, {});
    const result = await call("optimization-toggle", {
      id: "siege-vsync",
      enabled: true,
      profile,
    });
    assert.equal(result.success, true, result.error);
    assert.equal(
      fs.readFileSync(profile, "utf8"),
      source.replace("VSync=1", "VSync=0"),
    );
    assert.equal(
      (await call("optimization-state")).state["siege-vsync"].enabled,
      true,
    );
    assert.ok(lines.some((l) => l.line === "Script ran successfully."));
    const undo = await call("optimization-toggle", {
      id: "siege-vsync",
      enabled: false,
      profile,
    });
    assert.equal(undo.success, true, undo.error);
    assert.equal(fs.readFileSync(profile, "utf8"), source);
    globalThis.nellqyyTest.closed = false;
    const blocked = await call("optimization-toggle", {
      id: "siege-vsync",
      enabled: true,
      profile,
    });
    assert.equal(blocked.success, false);
    assert.equal(
      (await call("optimization-state")).state["siege-vsync"].enabled,
      false,
    );
    assert.equal(fs.readFileSync(profile, "utf8"), source);
    globalThis.nellqyyTest.closed = true;
    // A running-game preflight failure must not poison the next attempt.
    assert.equal(
      (await call("optimization-state")).state["siege-vsync"].status,
      "blocked",
    );
    assert.equal(
      (
        await call("optimization-toggle", {
          id: "siege-vsync",
          enabled: true,
          profile,
        })
      ).success,
      true,
    );
    assert.equal(
      (
        await call("optimization-toggle", {
          id: "siege-vsync",
          enabled: false,
          profile,
        })
      ).success,
      true,
    );
    // Missing keys fail before creating a backup, then retry after the user fixes the profile.
    fs.writeFileSync(profile, source.replace("FPSLimit=0\r\n", ""));
    let fps = await call("optimization-toggle", {
      id: "siege-fps-cap",
      enabled: true,
      profile,
    });
    assert.equal(fps.success, false);
    assert.match(fps.error, /FPSLimit.*missing/);
    let record = (await call("optimization-state")).state["siege-fps-cap"];
    assert.equal(record.status, "blocked");
    assert.equal(record.backup, undefined);
    const duplicates = source + "[OTHER]\r\nFPSLimit=144\r\n";
    fs.writeFileSync(profile, duplicates);
    fps = await call("optimization-toggle", {
      id: "siege-fps-cap",
      enabled: true,
      profile,
    });
    assert.equal(fps.success, true, fps.error);
    assert.equal(
      fs.readFileSync(profile, "utf8"),
      duplicates.replace("FPSLimit=0", "FPSLimit=240"),
    );
    // An active FPS tweak must not block an unrelated refresh-rate save.
    const capped = fs.readFileSync(profile, "utf8");
    let edit = await call("siege-save", {
      file: profile,
      text: capped.replace("RefreshRate=60.000000", "RefreshRate=240"),
      expectedHash: hash(fs.readFileSync(profile)),
    });
    assert.equal(edit.success, true, edit.error);
    const refreshed = fs.readFileSync(profile, "utf8");
    assert.equal(
      refreshed,
      capped.replace("RefreshRate=60.000000", "RefreshRate=240"),
    );
    edit = await call("siege-save", {
      file: profile,
      text: refreshed.replace("FPSLimit=240", "FPSLimit=144"),
      expectedHash: hash(fs.readFileSync(profile)),
    });
    assert.equal(edit.success, false);
    assert.match(edit.error, /overlaps/);
    fs.writeFileSync(profile, capped);
    // Simulate interruption after writing: recovery restores the original and preserves unrelated keys.
    const stateFile = path.join(
      globalThis.nellqyyTest.paths.userData,
      "optimization-backups",
      "state.json",
    );
    let interrupted = JSON.parse(fs.readFileSync(stateFile));
    interrupted["siege-fps-cap"].status = "pending";
    interrupted["siege-fps-cap"].enabled = false;
    fs.writeFileSync(stateFile, JSON.stringify(interrupted));
    assert.equal(
      (await call("optimization-recover", { id: "siege-fps-cap" })).success,
      true,
    );
    assert.equal(fs.readFileSync(profile, "utf8"), duplicates);
    // Legacy failed records with no write are safe to retry; changed files are never silently overwritten.
    interrupted = JSON.parse(fs.readFileSync(stateFile));
    interrupted["siege-fps-cap"].status = "failed";
    fs.writeFileSync(stateFile, JSON.stringify(interrupted));
    assert.equal(
      (
        await call("optimization-toggle", {
          id: "siege-fps-cap",
          enabled: true,
          profile,
        })
      ).success,
      true,
    );
    interrupted = JSON.parse(fs.readFileSync(stateFile));
    interrupted["siege-fps-cap"].status = "failed";
    interrupted["siege-fps-cap"].enabled = false;
    fs.writeFileSync(stateFile, JSON.stringify(interrupted));
    const outside = duplicates.replace("FPSLimit=0", "FPSLimit=180");
    fs.writeFileSync(profile, outside);
    assert.equal(
      (await call("optimization-recover", { id: "siege-fps-cap" })).success,
      false,
    );
    assert.equal(
      (
        await call("optimization-toggle", {
          id: "siege-fps-cap",
          enabled: true,
          profile,
        })
      ).success,
      false,
    );
    assert.equal(fs.readFileSync(profile, "utf8"), outside);
    fs.writeFileSync(profile, duplicates);
    assert.equal(
      (await call("optimization-recover", { id: "siege-fps-cap" })).success,
      true,
    );
    fs.writeFileSync(profile, source);
    const stale = await call("siege-save", {
      file: profile,
      text: source.replace("DefaultFOV=80", "DefaultFOV=90"),
      expectedHash: "old",
    });
    assert.equal(stale.success, false);
    assert.match(stale.error, /changed since/);
    const save = await call("siege-save", {
      file: profile,
      text: source
        .replace("DefaultFOV=80", "DefaultFOV=90")
        .replace("GPUInfo=1234", "GPUInfo=0000"),
      expectedHash: hash(fs.readFileSync(profile)),
    });
    assert.equal(save.success, true, save.error);
    assert.match(fs.readFileSync(profile, "utf8"), /GPUInfo=1234/);
    assert.match(fs.readFileSync(profile, "utf8"), /DefaultFOV=90/);
    const unknown = await call("optimization-toggle", {
      id: "fake",
      enabled: true,
    });
    assert.equal(unknown.success, false);
    const robloxFile = path.join(
      process.env.LOCALAPPDATA,
      "Roblox",
      "GlobalBasicSettings_13.xml",
    );
    fs.mkdirSync(path.dirname(robloxFile), { recursive: true });
    fs.writeFileSync(
      robloxFile,
      '<roblox><token name="SavedQualityLevel">8</token></roblox>',
    );
    let settings = await call("roblox-settings-read");
    globalThis.nellqyyTest.closed = false;
    assert.equal(
      (
        await call("roblox-settings-save", {
          quality: 5,
          expectedHash: settings.hash,
        })
      ).success,
      false,
    );
    assert.equal((await call("roblox-settings-read")).quality, 8);
    globalThis.nellqyyTest.closed = true;
    assert.equal(
      (
        await call("roblox-settings-save", {
          quality: 5,
          expectedHash: settings.hash,
        })
      ).success,
      true,
    );
    assert.equal((await call("roblox-settings-read")).quality, 5);
    assert.equal(
      (
        await call("optimization-toggle", {
          id: "roblox-quality",
          enabled: true,
        })
      ).success,
      false,
    );
    assert.equal((await call("roblox-settings-restore", {})).success, true);
    assert.equal((await call("roblox-settings-read")).quality, 8);
    const minecraft = path.join(
      globalThis.nellqyyTest.paths.userData,
      ".minecraft",
      "options.txt",
    );
    fs.mkdirSync(path.dirname(minecraft), { recursive: true });
    const mc =
      "renderDistance:12\r\nsimulationDistance:8\r\nmaxFps:120\r\nkey_key.forward:key.keyboard.w\r\n";
    fs.writeFileSync(minecraft, mc);
    let mcData = await call("minecraft-read");
    assert.equal(mcData.values.renderDistance, 12);
    assert.equal(
      (
        await call("minecraft-save", {
          values: { renderDistance: 8 },
          expectedHash: "stale",
        })
      ).success,
      false,
    );
    assert.equal(
      (
        await call("minecraft-save", {
          values: { renderDistance: 8 },
          expectedHash: mcData.hash,
        })
      ).success,
      true,
    );
    assert.equal(
      fs.readFileSync(minecraft, "utf8"),
      mc.replace("renderDistance:12", "renderDistance:8"),
    );
    mcData = await call("minecraft-read");
    assert.equal(
      (
        await call("minecraft-save", {
          values: { renderDistance: 6 },
          expectedHash: mcData.hash,
        })
      ).success,
      true,
    );
    assert.equal((await call("minecraft-restore", {})).success, true);
    assert.equal(fs.readFileSync(minecraft, "utf8"), mc);
    await assert.rejects(
      call("open-game-folder", { id: "../../private" }),
      /Unknown/,
    );
    await assert.rejects(
      call("open-windows-settings", { id: "https://example.com" }),
      /Unknown/,
    );
    authorized = false;
    await assert.rejects(
      call("roblox-settings-save", { quality: 5, expectedHash: settings.hash }),
      /Sign in/,
    );
    await assert.rejects(call("valorant-start-vanguard", {}), /Sign in/);
    authorized = false;
    await assert.rejects(
      call("optimization-toggle", {
        id: "siege-vsync",
        enabled: true,
        profile,
      }),
      /Sign in/,
    );
  } finally {
    if (originalLocal === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = originalLocal;
    Object.defineProperty(process, "platform", { value: originalPlatform });
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
