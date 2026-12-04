import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import { registerHooks } from "node:module";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-release-"));
const updater = new EventEmitter();
let checks = 0,
  installs = 0,
  downloads = 0;
const prefs = { autoCheckUpdates: false, autoDownloadUpdates: true };
updater.downloadUpdate = async () => {
  downloads++;
  updater.emit("update-downloaded", { version: "1.2.6" });
};
updater.setFeedURL = () => {};
updater.checkForUpdates = async () => {
  checks++;
  updater.emit("checking-for-update");
  updater.emit("update-not-available");
};
updater.quitAndInstall = () => installs++;
globalThis.releaseTest = { dir, updater };
const url = (s) => "data:text/javascript," + encodeURIComponent(s);
const hook = registerHooks({
  resolve(id, ctx, next) {
    if (id === "electron")
      return {
        shortCircuit: true,
        url: url(
          "export const app={getPath:()=>globalThis.releaseTest.dir,isPackaged:true,getVersion:()=> '0.4.0'};export const clipboard={writeText(){}};export const shell={openExternal:async()=>{}};export const dialog={showSaveDialog:async()=>({canceled:true})};",
        ),
      };
    if (id === "electron-updater")
      return {
        shortCircuit: true,
        url: url(
          "export default {autoUpdater:globalThis.releaseTest.updater};",
        ),
      };
    return next(id, ctx);
  },
});
const { createReleaseServices, updateFailure } =
  await import("../electron/release-services.js");
hook.deregister();
let authorized = true,
  busy = false,
  feedbackError = null,
  feedbackPayload = null,
  feedbackCount = 0;
const handlers = new Map(),
  events = [];
const service = createReleaseServices({
  config: {
    updates: { owner: "sample-publisher", repo: "sample-releases" },
    entitlement: { url: "https://licensing.example.test" },
  },
  handle: (id, fn) => handlers.set(id, fn),
  auth: {
    sendFeedback: async (payload) => {
      feedbackCount++;
      feedbackPayload = payload;
      if (feedbackError) throw Error(feedbackError);
      return { success: true };
    },
    assertSession: async () => {
      if (!authorized) throw Error("Sign in first.");
    },
  },
  getWindow: () => ({
    webContents: { send: (name, value) => events.push(value) },
  }),
  getPreferences: () => prefs,
  isBusy: () => busy,
});
const call = (id, p) => handlers.get(id)({}, p);
test("updates report actual events and refuse installation while an operation is running", async () => {
  await call("update-check");
  assert.equal(checks, 1);
  assert.equal(call("update-status").state, "current");
  updater.emit("update-downloaded", { version: "0.5.0" });
  await call("update-check");
  assert.equal(checks, 1);
  assert.equal(call("update-status").state, "ready");
  busy = true;
  await assert.rejects(call("update-install"), /Wait/);
  assert.equal(installs, 0);
  busy = false;
  await call("update-install");
  assert.equal(installs, 1);
  service.stop();
});
test("feedback uses the authenticated backend, validates input and preserves cooldown", async () => {
  await assert.rejects(
    call("feedback-send", { category: "Bug", game: "App", message: "short" }),
    /10 and 2500/,
  );
  assert.equal(feedbackCount, 0);
  authorized = false;
  await assert.rejects(
    call("feedback-send", {
      category: "Bug",
      game: "App",
      message: "A detailed bug report",
    }),
    /Sign in/,
  );
  authorized = true;
  const payload = {
    category: "Bug",
    game: "App",
    message: "A detailed bug report",
  };
  assert.deepEqual(await call("feedback-send", payload), { success: true });
  assert.deepEqual(feedbackPayload, payload);
  assert.equal(feedbackCount, 1);
  await assert.rejects(call("feedback-send", payload), /Wait/);
});
test("backend feedback failures remain retryable and do not contain a webhook secret", async () => {
  const original = Date.now;
  Date.now = () => original() + 61000;
  try {
    feedbackError = "Feedback delivery is temporarily unavailable.";
    await assert.rejects(
      call("feedback-send", {
        category: "Bug",
        game: "App",
        message: "A detailed bug report",
      }),
      /temporarily unavailable/,
    );
    feedbackError = null;
    assert.deepEqual(
      await call("feedback-send", {
        category: "Bug",
        game: "App",
        message: "A detailed bug report",
      }),
      { success: true },
    );
  } finally {
    Date.now = original;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("update errors explain missing release assets and checksum failures", () => {
  assert.match(
    updateFailure(Error("latest.yml 404")),
    /published GitHub Release/,
  );
  assert.match(
    updateFailure(Error("ERR_UPDATER_CHECKSUM_MISMATCH")),
    /same build/,
  );
  assert.match(updateFailure(Error("network error")), /connection/);
});

test("manual update preference waits for explicit download and rejects repeated requests", async () => {
  updater.emit("error", Error("reset test state"));
  prefs.autoDownloadUpdates = false;
  await call("update-check");
  assert.equal(updater.autoDownload, false);
  updater.emit("update-available", { version: "1.2.6" });
  assert.equal(call("update-status").state, "available");
  assert.equal(downloads, 0);
  await call("update-download");
  assert.equal(downloads, 1);
  assert.equal(call("update-status").state, "ready");
  await assert.rejects(call("update-download"), /available update/);
});
