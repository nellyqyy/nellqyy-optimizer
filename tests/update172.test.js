import test from "node:test";
import assert from "node:assert/strict";
import games from "../shared/season-games.json" with { type: "json" };
import {
  seasonChanges,
  patchSeason,
  locateSeason,
  assertSeasonFile,
  jsonSlots,
} from "../shared/season-config.js";
import {
  encodeConfig,
  decodeConfig,
  validateConfig,
  validateNextShared,
} from "../shared/config-code.js";
import {
  validateCompetitive,
  competitiveScript,
} from "../electron/core/competitive.js";
import { decodeFile } from "../electron/core/files.js";
test("XML editor preserves UTF16, unrelated controls, comments and original values on restoration", () => {
  const text =
      '<?xml version="1.0" encoding="UTF-16"?>\r\n<config><ScreenMode>FULLSCREEN</ScreenMode>\r\n<ShadowQuality>MAX</ShadowQuality><Sensitivity>7</Sensitivity><!--keep--></config>',
    bytes = Buffer.concat([
      Buffer.from([255, 254]),
      Buffer.from(text, "utf16le"),
    ]),
    s = decodeFile(bytes);
  assertSeasonFile("eldenring", s.text, "C:\\EldenRing\\GraphicsConfig.xml");
  const next = patchSeason("eldenring", s.text, [
    { id: "ShadowQuality", value: "LOW" },
  ]);
  assert.ok(next.includes("<Sensitivity>7</Sensitivity><!--keep-->"));
  assert.equal(decodeFile(s.encode(next)).text, next);
  assert.equal(
    patchSeason("eldenring", next, [{ id: "ShadowQuality", value: "MAX" }], {
      restore: true,
    }),
    text,
  );
});
test("retail MW4 writer preserves @ identifiers and range comments; rejects duplicate keys", () => {
  const text =
    "//test\r\nCapFps@0;12;34 = true\r\nMaxFpsInMenu@0;99;444 = 120 // 30 to 300\r\nPersonal = abc";
  assertSeasonFile("mw4", text, "s.1.0.cod26.txt");
  const out = patchSeason("mw4", text, [{ id: "MaxFpsInMenu", value: "60" }]);
  assert.equal(out, text.replace("= 120", "= 60"));
  assert.throws(
    () =>
      patchSeason("mw4", text + "\r\nMaxFpsInMenu@1;11;22 = 30", [
        { id: "MaxFpsInMenu", value: "60" },
      ]),
    /duplicated/,
  );
  assert.throws(
    () => assertSeasonFile("mw4", text, "s.1.0.cod24.txt"),
    /Choose/,
  );
});
test("Tarkov editor keeps nested and unknown settings and refuses wrong scalar types", () => {
  const text =
    '{\n "DisplaySettings":{"Resolution":{"Width":1920}},"GrassShadow":true,"TextureQuality":2,"private":"kept"\n}';
  const out = patchSeason("tarkov", text, [
    { id: "GrassShadow", value: "false" },
  ]);
  assert.equal(out, text.replace(":true", ":false"));
  assert.equal(jsonSlots(out).get("GrassShadow").type, "boolean");
  assert.throws(() => jsonSlots('{"a":1,"a":2}'), /Duplicate/);
  assert.throws(() => jsonSlots('{"a":{"k":1,"k":2}}'), /Duplicate/);
  assert.throws(
    () => patchSeason("tarkov", text, [{ id: "GrassShadow", value: "evil" }]),
    /Unsupported/,
  );
});
test("FC flat and Dota KeyValues writers preserve other settings and require detected keys", () => {
  assert.equal(
    patchSeason(
      "fc27",
      "RESOLUTIONWIDTH = 1920\r\nFULLSCREEN = 0\r\nAUDIO = 4",
      [{ id: "FULLSCREEN", value: "1" }],
    ),
    "RESOLUTIONWIDTH = 1920\r\nFULLSCREEN = 1\r\nAUDIO = 4",
  );
  const text = '"video.cfg"\n{\n "setting.mat_vsync" "1"\n "user" "kept"\n}';
  assertSeasonFile("dota2", text, "video.txt");
  assert.match(
    patchSeason("dota2", text, [{ id: "setting.mat_vsync", value: "0" }]),
    /"setting.mat_vsync" "0"/,
  );
  assert.throws(
    () => patchSeason("dota2", text, [{ id: "setting.gpu_level", value: "1" }]),
    /missing/,
  );
});
test("every exposed season target validates and no arbitrary command or path can enter a share code", () => {
  for (const g of games)
    seasonChanges(
      g.id,
      g.fields.map((f) => ({ id: f.id, value: f.target })),
    );
  const cfg = {
    v: 1,
    game: "mw4",
    name: "Menu cap",
    tweaks: [],
    seasonSettings: [{ id: "MaxFpsInMenu", value: "60" }],
  };
  assert.deepEqual(decodeConfig(encodeConfig(cfg)), cfg);
  assert.throws(() => validateConfig({ ...cfg, script: "powershell.exe" }));
  assert.throws(() =>
    validateConfig({ ...cfg, seasonSettings: [{ id: "Run", value: "x" }] }),
  );
  assert.throws(() => validateConfig({ ...cfg, tweaks: ["fake-id"] }));
  assert.throws(() =>
    validateConfig({
      ...cfg,
      seasonSettings: [cfg.seasonSettings[0], cfg.seasonSettings[0]],
    }),
  );
});
test("shared next-game presets are restricted to their exact registered fields", () => {
  assert.throws(() =>
    validateNextShared("cs2", {
      id: "menu",
      edits: [{ key: "exec", value: "evil" }],
    }),
  );
  assert.deepEqual(
    validateNextShared("cs2", {
      id: "menu",
      edits: [{ key: "fps_max_ui", value: "30" }],
    }).edits[0].value,
    "30",
  );
  assert.throws(() =>
    validateNextShared("cs2", {
      id: "menu",
      edits: [{ key: "fps_max_ui", value: "100000" }],
    }),
  );
});
test("competitive controls exclude realtime and unknown targets; capture before mutation and protect recycled PIDs", () => {
  const p = {
    game: "mw4",
    cpu: "AboveNormal",
    gpu: "above",
    io: "normal",
    power: true,
    auto: false,
  };
  assert.deepEqual(validateCompetitive(p), p);
  assert.throws(() => validateCompetitive({ ...p, cpu: "Realtime" }));
  assert.throws(() => validateCompetitive({ ...p, game: "lsass" }));
  assert.throws(() => validateCompetitive({ ...p, io: "high" }));
  const script = competitiveScript(p, "C:\\backup.json");
  assert.ok(
    script.indexOf("Set-Content -LiteralPath") <
      script.indexOf("$p.PriorityClass='AboveNormal'"),
  );
  assert.match(script, /StartTime.ToUniversalTime/);
  assert.match(script, /Restore-Sq \$saved;throw/);
  assert.match(script, /Gpu\(\$p.Handle,3\)/);
  assert.match(competitiveScript(null, "C:\\backup.json", true), /Restore-Sq/);
});
test("public configurations include only valid competitive controls with explicit automatic behaviour", () => {
  const cfg = {
    v: 1,
    game: "mw4",
    name: "Match",
    tweaks: [],
    competitive: {
      cpu: "AboveNormal",
      gpu: "unchanged",
      io: "unchanged",
      power: false,
      auto: false,
    },
  };
  assert.deepEqual(decodeConfig(encodeConfig(cfg)), cfg);
  for (const patch of [
    { cpu: "Realtime" },
    { game: "lsass" },
    { script: "bad" },
    { auto: 1 },
  ])
    assert.throws(() =>
      validateConfig({ ...cfg, competitive: { ...cfg.competitive, ...patch } }),
    );
});
test("persistent Windows changes identify the newly supported running game", async () => {
  const { restartGuidance } = await import("../shared/restart-guidance.js");
  assert.match(
    restartGuidance(
      "game-gpu-toggle",
      { game: "tarkov" },
      { success: true, tarkov: { running: true } },
    ),
    /Escape from Tarkov/,
  );
});
test("portable GPU preference contains no executable path and rejects executable input", () => {
  const cfg = {
    v: 1,
    game: "mw4",
    name: "GPU",
    tweaks: [],
    gpuPreference: true,
  };
  assert.deepEqual(decodeConfig(encodeConfig(cfg)), cfg);
  for (const gpuPreference of [false, "C:\\cod.exe", { file: "C:\\cod.exe" }])
    assert.throws(() => validateConfig({ ...cfg, gpuPreference }));
});
