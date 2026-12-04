import test from "node:test";
import assert from "node:assert/strict";
import {
  readFields,
  draftFromChanges,
  importSiegeSettings,
} from "../shared/siege-settings.js";
import { encodeConfig, decodeConfig } from "../shared/config-code.js";
import { launchOptions } from "../shared/launch-options.js";
import { parseCrosshair } from "../shared/crosshair.js";
import vcrdb from "../shared/vcrdb-crosshairs.json" with { type: "json" };
const ini =
  "[DISPLAY]\r\nFPSLimit=240\r\nNVReflex=1\r\nBrightness=55.000000\r\n[HARDWARE_INFO]\r\nGPUInfo=1959376022\r\n[DISPLAY_SETTINGS]\r\n; Keep this comment\r\nRefreshRate=60.000000\r\nWindowMode=2\r\nDefaultFOV=90.000000\r\n[QUALITY]\r\nOverallQualityLevelName=Low\r\n[CUSTOM_QUALITY]\r\nTexture=0\r\n[INPUT]\r\nMouseYawSensitivity=5\r\n[AUDIO]\r\nMasterVolume=100.000000\r\n";
test("Siege controls read actual values and change only the edited setting", () => {
  const display = readFields(ini, "display", {});
  assert.equal(display.refreshRate, 60);
  assert.equal(display.displayMode, "borderless");
  assert.equal(display.nvidiaReflex, "on");
  const result = draftFromChanges(ini, { "display.refreshRate": 240 });
  assert.equal(
    result.text,
    ini.replace("RefreshRate=60.000000", "RefreshRate=240"),
  );
  assert.equal(result.edits.length, 1);
  assert.equal(draftFromChanges(ini, { "display.refreshRate": 60 }).text, ini);
  assert.equal(
    draftFromChanges(ini, { "display.refreshRate": 60 }).edits.length,
    0,
  );
  assert.throws(
    () => draftFromChanges(ini, { "display.resolutionX": 1920 }),
    /missing/,
  );
  assert.throws(
    () =>
      draftFromChanges(
        ini.replace(
          "RefreshRate=60.000000",
          "RefreshRate=60\r\nRefreshRate=144",
        ),
        { "display.refreshRate": 240 },
      ),
    /duplicated/,
  );
});
test("Siege graphics and imports enable Custom quality while preserving unrelated data", () => {
  assert.equal(
    draftFromChanges(ini, { "graphics.textureQuality": "high" }).text,
    ini
      .replace("Texture=0", "Texture=2")
      .replace("OverallQualityLevelName=Low", "OverallQualityLevelName=Custom"),
  );
  const setting = {
    section: "DISPLAY_SETTINGS",
    key: "RefreshRate",
    value: "165",
  };
  assert.equal(
    importSiegeSettings(ini, [setting]).text,
    ini.replace("RefreshRate=60.000000", "RefreshRate=165"),
  );
  assert.throws(
    () => importSiegeSettings(ini, [setting, setting]),
    /Duplicate/,
  );
  assert.throws(
    () =>
      importSiegeSettings(ini, [
        { section: "INPUT", key: "MouseYawSensitivity", value: "10" },
      ]),
    /Unsupported/,
  );
  assert.throws(
    () =>
      importSiegeSettings(ini, [
        { section: "DISPLAY_SETTINGS", key: "ResolutionWidth", value: "1920" },
      ]),
    /missing/,
  );
});
test("portable configuration schema excludes credentials, paths, scripts and malformed settings", () => {
  const value = {
    v: 1,
    game: "siege",
    name: "My config 🎮",
    tweaks: ["siege-vsync"],
    siege: [{ section: "DISPLAY_SETTINGS", key: "RefreshRate", value: "240" }],
  };
  assert.deepEqual(decodeConfig(encodeConfig(value)), value);
  for (const addition of [
    { token: "secret" },
    { file: "C:\\private" },
    { script: "anything" },
  ])
    assert.throws(() => encodeConfig({ ...value, ...addition }), /unsupported/);
  assert.throws(
    () => encodeConfig({ ...value, siege: [...value.siege, ...value.siege] }),
    /Duplicate/,
  );
  assert.throws(() => decodeConfig("SXQ1.invalid"));
  assert.throws(() => decodeConfig("SXQ1." + "a".repeat(15000)));
  assert.throws(
    () =>
      encodeConfig({
        ...value,
        siege: [{ ...value.siege[0], value: "240\nOther=1" }],
      }),
    /Invalid/,
  );
});
test("team crosshair snapshot contains unique, parseable source codes", () => {
  assert.equal(vcrdb.presets.length, 149);
  assert.equal(new Set(vcrdb.presets.map((p) => p.id)).size, 149);
  for (const preset of vcrdb.presets)
    assert.ok(parseCrosshair(preset.code).code);
});
test("game-specific generated options validate values and omit generic boost promises", () => {
  assert.equal(launchOptions("cs2").code, "");
  assert.equal(launchOptions("minecraft", { memory: 6 }).code, "-Xmx6G");
  assert.match(launchOptions("rust").where, /console/);
  assert.equal(launchOptions("siege").code, "");
  assert.throws(() => launchOptions("cs2", { fps: -1 }));
  assert.throws(() => launchOptions("minecraft", { memory: 64 }));
});
