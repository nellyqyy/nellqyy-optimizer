import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import games from "../shared/studio-games.json" with { type: "json" };
import apps from "../shared/studio-apps.json" with { type: "json" };
import {
  readStudio,
  changeStudio,
  validateLocation,
} from "../electron/core/studio-config.js";
import { checkStudioShared, launchModes } from "../shared/studio-profiles.js";
import { decodeConfig, encodeConfig } from "../shared/config-code.js";
import { appSessionSet } from "../electron/core/app-session.js";
import { PROCESS_NAMES } from "../electron/core/processes.js";
import { validateGameExe } from "../electron/core/game-windows.js";
import { validateAppExe } from "../electron/core/app-actions.js";
test("each new library item has real packaged images and a recognised Windows executable", () => {
  for (const g of games) {
    assert.ok(PROCESS_NAMES[g.id]?.length);
    assert.ok(validateGameExe(g.id, "C:\\Games\\" + g.exe[0] + ".exe"));
    for (const suffix of ["", "-scene"])
      assert.equal(
        fs
          .readFileSync(
            new URL(
              "../public/studio/" + g.id + suffix + ".webp",
              import.meta.url,
            ),
          )
          .toString("ascii", 8, 12),
        "WEBP",
      );
    assert.ok(launchModes(g.id).every((m) => !/[;&|\r\n]/.test(m.args)));
  }
  for (const a of apps) {
    assert.ok(validateAppExe(a.id, "C:\\Apps\\" + a.exe[0] + ".exe"));
    assert.equal(
      fs
        .readFileSync(
          new URL("../public/studio/" + a.id + ".webp", import.meta.url),
        )
        .toString("ascii", 8, 12),
      "WEBP",
    );
  }
});
test("native game profiles preserve other sections, comments, and original line endings", () => {
  const src =
    "[Display]\r\niShadowMapResolution=4096\r\n[Other]\r\niShadowMapResolution=512\r\nName=av\r\n";
  const c = [{ key: "iShadowMapResolution", value: "1024" }];
  assert.equal(changeStudio("skyrimse", src, c), src.replace("4096", "1024"));
  assert.throws(() =>
    changeStudio("skyrimse", src, [
      { key: "iShadowMapResolution", value: "1;danger" },
    ]),
  );
  assert.throws(() =>
    changeStudio("skyrimse", src.replace("[Other]", "[Display]"), c),
  );
  assert.throws(() => changeStudio("skyrimse", src, [...c, ...c]));
});
test("typed UE, truck, Witcher and Terraria edits target only detected native fields", () => {
  for (const [id, text, key, desired] of [
    [
      "pubg",
      "[ScalabilityGroups]\nsg.FoliageQuality=3 ; grass",
      "sg.FoliageQuality",
      "0",
    ],
    ["ets2", 'uset r_mirror_scale_x "1.0"', "r_mirror_scale_x", "0.5"],
    [
      "witcher3",
      "[Rendering/SpeedTree]\nFoliageDistanceScale=1.0000",
      "FoliageDistanceScale",
      "0.5",
    ],
    [
      "terraria",
      '{"nested":{"BackgroundEnabled":true},"BackgroundEnabled":true}',
      "BackgroundEnabled",
      "false",
    ],
  ]) {
    const next = changeStudio(id, text, [{ key, value: desired }]);
    assert.equal(
      readStudio(id, next).find((i) => i.key === key).current,
      desired,
    );
    if (id === "terraria")
      assert.equal(JSON.parse(next).nested.BackgroundEnabled, true);
    assert.throws(() => changeStudio(id, "{}", [{ key, value: desired }]));
  }
});
test("selected settings must belong to the correct game name and directory", () => {
  const home = path.resolve("MyGames");
  assert.ok(
    validateLocation("terraria", path.join(home, "Terraria", "config.json"), [
      home,
    ]),
  );
  for (const file of [
    path.resolve("Other", "Terraria", "config.json"),
    path.join(home, "Other", "config.json"),
    path.join(home, "Terraria", "world.save"),
  ])
    assert.throws(() => validateLocation("terraria", file, [home]));
});
test("community allows only supported field/value pairs; no paths or shell commands", () => {
  const c = {
    v: 1,
    game: "pubg",
    name: "Effects comparison",
    tweaks: [],
    studioSettings: [{ key: "sg.EffectsQuality", value: "1" }],
  };
  assert.deepEqual(decodeConfig(encodeConfig(c)), c);
  for (const e of [
    { ...c.studioSettings[0], file: "any" },
    { key: "command", value: "1" },
    { key: "sg.EffectsQuality", value: "5" },
  ])
    assert.throws(() => checkStudioShared("pubg", [e]));
});
test("temporary CPU priorities reject unknown levels and malformed identity snapshots", () => {
  const r = [{ pid: 100, started: "123456789123456789", prior: "Normal" }];
  assert.match(
    appSessionSet("C:\\Apps\\blender.exe", r, "BelowNormal", true),
    /StartTime.ToUniversalTime/,
  );
  assert.throws(() =>
    appSessionSet("C:\\Apps\\blender.exe", r, "Realtime", false),
  );
  assert.throws(() =>
    appSessionSet(
      "C:\\Apps\\blender.exe",
      [{ ...r[0], started: "a" }],
      "AboveNormal",
      true,
    ),
  );
});
