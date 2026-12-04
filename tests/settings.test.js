import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(s, c, next) {
    if (s === "electron")
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const app={};",
      };
    return next(s, c);
  },
});
const { createSettings, DEFAULT_SETTINGS, startupScript, normalizeSettings } =
  await import("../electron/settings.js");
hook.deregister();
test("preferences persist; startup is opt-in and failed changes preserve the previous preference", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "optimizer-settings-")),
    file = path.join(root, "prefs.json"),
    calls = [];
  try {
    const settings = createSettings({
      file,
      applyStartup: async (enabled) => {
        calls.push(enabled);
        if (enabled) throw Error("Task Scheduler refused");
      },
    });
    assert.deepEqual(settings.get(), DEFAULT_SETTINGS);
    assert.deepEqual(calls, []);
    await settings.set({
      autoLogin: false,
      minimizeToTray: true,
      richPresence: false,
    });
    assert.equal(createSettings({ file }).get().autoLogin, false);
    assert.equal(createSettings({ file }).get().minimizeToTray, true);
    await assert.rejects(settings.set({ startup: true }), /refused/);
    assert.equal(settings.get().startup, false);
    assert.equal(createSettings({ file }).get().startup, false);
    await assert.rejects(settings.set({ startup: "true" }), /Invalid/);
    await assert.rejects(settings.set({ unknown: true }), /Invalid/);
    assert.deepEqual(calls, [true]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
test("startup registration is rolled back if saving preferences fails", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "optimizer-settings-")),
    file = path.join(root, "not-a-folder"),
    calls = [];
  try {
    fs.writeFileSync(file, "x");
    const settings = createSettings({
      file: path.join(file, "prefs.json"),
      applyStartup: async (enabled) => calls.push(enabled),
    });
    await assert.rejects(settings.set({ startup: true }));
    assert.deepEqual(calls, [true, false]);
    assert.equal(settings.get().startup, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
test("startup scripts use an interactive per-user task and quote executable paths", () => {
  const enabled = startupScript(
    true,
    "C:\\Apps\\User's App\\NellqyyOptimizer.exe",
  );
  assert.match(enabled, /User''s App/);
  assert.match(enabled, /-LogonType Interactive -RunLevel Highest/);
  assert.match(enabled, /New-ScheduledTaskTrigger -AtLogOn -User/);
  assert.match(enabled, /--autostart/);
  const disabled = startupScript(false, "unused");
  assert.match(disabled, /Unregister-ScheduledTask/);
  assert.doesNotMatch(disabled, /Register-ScheduledTask -TaskName/);
});

test("old taskbar preference migrates to tray; explicit new preference wins", () => {
  assert.equal(
    normalizeSettings({ minimizeToTaskbar: true }).minimizeToTray,
    true,
  );
  assert.equal(
    normalizeSettings({ minimizeToTaskbar: true, minimizeToTray: false })
      .minimizeToTray,
    false,
  );
});

test("appearance choices persist and invalid enums cannot replace saved preferences", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-appearance-")),
    file = path.join(root, "settings.json");
  try {
    const settings = createSettings({ file }),
      choices = {
        menuTheme: "ice",
        menuLayout: "directory",
        menuDesign: "glass",
        menuTexture: "lines",
        menuWidth: "balanced",
        menuFont: "technical",
      };
    await settings.set(choices);
    const loaded = createSettings({ file });
    for (const [key, value] of Object.entries(choices))
      assert.equal(loaded.get()[key], value);
    for (const patch of [
      { menuTheme: true },
      { menuLayout: "invalid" },
      { menuTheme: "<style>" },
      { menuDesign: "blur" },
      { menuTexture: "scanlines" },
      { menuWidth: "huge" },
      { menuFont: "remote" },
    ])
      await assert.rejects(loaded.set(patch), /Invalid/);
    assert.equal(createSettings({ file }).get().menuLayout, "directory");
    assert.equal(
      normalizeSettings({
        menuTheme: "bad",
        menuLayout: true,
        menuDesign: "bad",
      }).menuTheme,
      "cyan",
    );
    assert.equal(
      normalizeSettings({
        menuTheme: "bad",
        menuLayout: true,
        menuDesign: "bad",
      }).menuLayout,
      "classic",
    );
    assert.equal(normalizeSettings({ menuDesign: "bad" }).menuDesign, "soft");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("custom themes round-trip and reject unsafe colours, fonts and invalid angles atomically", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-custom-")),
    file = path.join(root, "settings.json");
  try {
    const settings = createSettings({ file });
    const patch = {
      fullTheme: "custom",
      customMode: "gradient",
      customColor: "#123abc",
      customColorEnd: "#fFeE01",
      gradientAngle: 315,
      menuFont: "mono",
      menuLayout: "shelf",
    };
    await settings.set(patch);
    const loaded = createSettings({ file });
    for (const [key, value] of Object.entries(patch))
      assert.equal(loaded.get()[key], value);
    for (const invalid of [
      { customColor: "red" },
      { customColor: "#fff;url(x)" },
      { customColorEnd: null },
      { gradientAngle: 361 },
      { gradientAngle: -1 },
      { gradientAngle: 1.2 },
      { gradientAngle: "90" },
      { menuFont: "url(https://example.com)" },
      { fullTheme: "unknown" },
      { customMode: "image" },
    ])
      await assert.rejects(
        loaded.set({ ...invalid, autoLogin: false }),
        /Invalid/,
      );
    assert.equal(loaded.get().autoLogin, true);
    assert.equal(createSettings({ file }).get().customColor, "#123abc");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("tray startup cannot strand the app with tray mode disabled; disabling tray clears startup-in-tray", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-session-")),
    file = path.join(root, "settings.json");
  try {
    const settings = createSettings({ file });
    await settings.set({ startInTray: true });
    assert.equal(settings.get().startInTray, false);
    await settings.set({
      minimizeToTray: true,
      startInTray: true,
      showSessionTimer: false,
      rememberLastGame: false,
      confirmLogout: false,
    });
    assert.equal(createSettings({ file }).get().startInTray, true);
    await settings.set({ minimizeToTray: false });
    assert.equal(createSettings({ file }).get().startInTray, false);
    assert.equal(
      normalizeSettings({ startInTray: true, minimizeToTray: false })
        .startInTray,
      false,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
