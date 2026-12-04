import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { registerHooks } from "node:module";
import {
  gameFields,
  locateSetting,
  formatSetting,
  replaceSetting,
  configEntries,
  sameConfigValue,
} from "../shared/game-config.js";
import {
  encodeConfig,
  decodeConfig,
  appliedGameSettings,
} from "../shared/config-code.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-game-config-"));
globalThis.configTest = { dir, choose: "", closed: true };
const url = (s) => "data:text/javascript," + encodeURIComponent(s);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === "electron")
      return {
        shortCircuit: true,
        url: url(
          "export const app={getPath:()=>globalThis.configTest.dir};export const shell={showItemInFolder(){}};export const dialog={showOpenDialog:async()=>({canceled:false,filePaths:[globalThis.configTest.choose]})};",
        ),
      };
    if (
      context.parentURL?.endsWith("/electron/game-config.js") &&
      id === "./core/processes.js"
    )
      return {
        shortCircuit: true,
        url: url(
          "export async function requireClosed(){if(!globalThis.configTest.closed)throw Error('Close the game first.');}",
        ),
      };
    return next(id, context);
  },
});
const { registerGameConfig, validGameFilename } =
  await import("../electron/game-config.js");
hooks.deregister();
const handlers = new Map();
let state = {};
registerGameConfig({
  handle: (id, fn) => handlers.set(id, (p) => fn({}, p)),
  operation: (id, fn) =>
    handlers.set(id, async (p) => {
      try {
        return { success: true, output: await fn(p, () => {}) };
      } catch (e) {
        return { success: false, error: e.message };
      }
    }),
  root: () => path.join(dir, "backups"),
  loadState: () => JSON.parse(JSON.stringify(state)),
  saveState: (s) => {
    state = JSON.parse(JSON.stringify(s));
  },
});
const call = (id, p) => handlers.get(id)(p);
test("CoD accepts supported split CoD24/25 text profiles but rejects older unrelated files", () => {
  for (const name of [
    "s.1.0.cod24.txt",
    "s.1.0.cod24.txt0",
    "s.1.0.cod24.txt1",
    "s.1.0.cod25.txt",
    "s.1.0.cod25.txt0",
    "s.1.0.cod25.txt1",
  ])
    assert.equal(validGameFilename("cod", path.join(dir, name)), true, name);
  for (const name of [
    "options.4.cod23.cst",
    "s.1.0.cod23.txt",
    "s.1.0.cod24.txt2",
    "other.txt",
  ])
    assert.equal(validGameFilename("cod", path.join(dir, name)), false, name);
});
function fixture(game) {
  const fields = gameFields(game),
    groups = {};
  if (["dbd", "apex", "cod"].includes(game)) {
    const lines = fields.map((i) => {
      const v = String(i.options.at(-1).value);
      return game === "dbd"
        ? `${i.key}=${v} ; keep`
        : game === "apex"
          ? `"${i.key}" "${v}" // keep`
          : `${i.key}@0;123;456 = ${v} // keep`;
    });
    return game === "dbd"
      ? "[ScalabilityGroups]\r\n" +
          lines.join("\r\n") +
          "\r\n[Personal]\r\nSensitivity=42"
      : game === "apex"
        ? '"VideoConfig"\r\n{\r\n' + lines.join("\r\n") + "\r\n}"
        : lines.join("\r\n");
  }
  for (const item of fields) {
    let value =
      item.kind === "range"
        ? String(item.default === String(item.min) ? item.max : item.min)
        : String(
            item.options.find((o) => String(o.value) !== String(item.default))
              ?.value ?? (item.blkType === "t" ? "high" : 2),
          );
    if (item.id === "custom-mode") value = "high";
    const raw = game === "rust" || item.blkType === "t" ? `"${value}"` : value;
    const line =
      game === "warthunder"
        ? `${item.key}:${item.blkType}=${raw}`
        : item.key + (game === "minecraft" ? ":" : " ") + raw;
    (groups[item.section] ??= []).push(line);
  }
  return (
    Object.entries(groups)
      .map(([g, lines]) =>
        g ? g + "{\r\n  " + lines.join("\r\n  ") + "\r\n}" : lines.join("\r\n"),
      )
      .join("\r\n") +
    "\r\n" +
    (game === "warthunder"
      ? "audio{volume:r=0.8}\r\n"
      : game === "rust"
        ? 'input.sensitivity "0.7"\r\n'
        : "key_key.forward:key.keyboard.w\r\n")
  );
}
const files = {
  dbd: path.join(dir, "dbd", "GameUserSettings.ini"),
  apex: path.join(dir, "apex", "videoconfig.txt"),
  cod: path.join(dir, "cod", "s.1.0.cod24.txt"),
  minecraft: path.join(dir, "minecraft", "options.txt"),
  rust: path.join(dir, "rust", "client.cfg"),
  warthunder: path.join(dir, "warthunder", "config.blk"),
};
async function choose(game, text = fixture(game)) {
  fs.mkdirSync(path.dirname(files[game]), { recursive: true });
  fs.writeFileSync(files[game], text);
  globalThis.configTest.choose = files[game];
  await call("game-config-select", { game });
  return call("game-config-read", { game });
}
async function toggle(game, id, enabled, value) {
  const r = call("game-config-read", { game });
  return call("game-config-toggle", {
    game,
    id,
    enabled,
    value: value ?? String(gameFields(game).find((i) => i.id === id).default),
    file: r.file,
    expectedHash: r.hash,
  });
}
test("all game and utility controls write actual game files and restore original values", async () => {
  for (const game of Object.keys(files)) {
    const original = fixture(game);
    const r = await choose(game, original);
    assert.equal(
      r.items.filter((i) => i.available).length,
      gameFields(game).length,
    );
    if (game === "warthunder") {
      assert.equal((await toggle(game, "ssao", true)).success, false);
      assert.equal((await toggle(game, "custom-mode", true)).success, true);
    }
    for (const item of gameFields(game).filter((i) => i.id !== "custom-mode")) {
      const before = fs.readFileSync(files[game], "utf8");
      const applied = await toggle(game, item.id, true);
      assert.equal(
        applied.success,
        true,
        `${game} ${item.id}: ${applied.error}`,
      );
      const current = locateSetting(
        game,
        fs.readFileSync(files[game], "utf8"),
        item,
      );
      assert.equal(current.value, String(item.default));
      assert.equal(
        call("game-config-read", { game }).items.find((i) => i.id === item.id)
          .enabled,
        true,
      );
      assert.equal((await toggle(game, item.id, false)).success, true);
      assert.equal(fs.readFileSync(files[game], "utf8"), before);
    }
    if (game === "warthunder")
      assert.equal((await toggle(game, "custom-mode", false)).success, true);
    assert.equal(fs.readFileSync(files[game], "utf8"), original);
  }
});
test("stale files, running games, invalid values and changed ownership fail without overwriting", async () => {
  test("CoD profile selection rejects unrelated text and preserves the last valid profile", async () => {
    state = {};
    const valid = await choose("cod");
    const invalid = path.join(dir, "cod", "s.1.0.cod24.txt");
    fs.writeFileSync(invalid, "This is not a Call of Duty settings file.");
    globalThis.configTest.choose = invalid;
    await assert.rejects(
      call("game-config-select", { game: "cod" }),
      /no supported Call of Duty settings/i,
    );
    assert.equal(call("game-config-read", { game: "cod" }).file, valid.file);
  });
  const game = "rust";
  await choose(game);
  globalThis.configTest.closed = false;
  assert.equal((await toggle(game, "motion-blur", true)).success, false);
  globalThis.configTest.closed = true;
  let r = call("game-config-read", { game });
  assert.equal(
    (
      await call("game-config-toggle", {
        game,
        id: "fps-cap",
        enabled: true,
        value: "99999",
        file: r.file,
        expectedHash: r.hash,
      })
    ).success,
    false,
  );
  assert.equal(
    (
      await call("game-config-toggle", {
        game,
        id: "fps-cap",
        enabled: true,
        value: "144",
        file: r.file,
        expectedHash: "stale",
      })
    ).success,
    false,
  );
  assert.equal((await toggle(game, "motion-blur", true)).success, true);
  fs.appendFileSync(files[game], "// External unrelated setting retained\r\n");
  assert.equal((await toggle(game, "motion-blur", false)).success, true);
  assert.match(fs.readFileSync(files[game], "utf8"), /External unrelated/);
  assert.equal((await toggle(game, "fps-cap", true)).success, true);
  fs.writeFileSync(
    files[game],
    fs
      .readFileSync(files[game], "utf8")
      .replace('fps.limit "144"', 'fps.limit "180"'),
  );
  const before = fs.readFileSync(files[game]);
  assert.equal((await toggle(game, "fps-cap", false)).success, false);
  assert.deepEqual(fs.readFileSync(files[game]), before);
  assert.equal(
    call("game-config-read", { game }).items.find((i) => i.id === "fps-cap")
      .status,
    "conflict",
  );
});
test("interrupted writes can recover and War Thunder preset cannot overwrite active tweaks", async () => {
  state = {};
  await choose("warthunder");
  await toggle("warthunder", "custom-mode", true);
  await toggle("warthunder", "ssao", true);
  assert.equal(
    (await toggle("warthunder", "custom-mode", false)).success,
    false,
  );
  const key = Object.keys(state).find((k) => state[k].id === "ssao");
  state[key].status = "pending";
  state[key].enabled = false;
  assert.equal(
    call("game-config-read", { game: "warthunder" }).items.find(
      (i) => i.id === "ssao",
    ).recoverable,
    true,
  );
  assert.equal((await toggle("warthunder", "ssao", false)).success, true);
  assert.equal(
    (await toggle("warthunder", "custom-mode", false)).success,
    true,
  );
});
test("BLK edits respect blocks, comments, strings and duplicates", () => {
  assert.equal(sameConfigValue("1.000000", "1"), true);
  assert.equal(sameConfigValue('"False"', '"false"'), true);
  assert.equal(sameConfigValue("0", "1"), false);
  const item = gameFields("warthunder").find((i) => i.id === "vsync");
  const text =
    '// vsync:b=no\r\nvideo{ vsync:b=yes }\r\nother{ vsync:b=yes label:t="{ keep }" }\r\n';
  assert.equal(
    replaceSetting("warthunder", text, item, "no"),
    text.replace("video{ vsync:b=yes", "video{ vsync:b=no"),
  );
  assert.throws(
    () => locateSetting("warthunder", "video{vsync:b=yes vsync:b=no}", item),
    /duplicated/,
  );
  assert.throws(
    () => configEntries("warthunder", "video{vsync:b=yes"),
    /Unbalanced/,
  );
  assert.throws(
    () => locateSetting("warthunder", "video{vsync:i=1}", item),
    /different setting type/,
  );
});
test("launcher utility switches work without a custom graphics preset and do not block preset restore", async () => {
  state = {};
  await choose("warthunder");
  const original = fs.readFileSync(files.warthunder, "utf8");
  assert.equal(
    (await toggle("warthunder", "background-updates", true)).success,
    true,
  );
  assert.equal(call("game-config-read", { game: "warthunder" }).custom, false);
  assert.equal((await toggle("warthunder", "custom-mode", true)).success, true);
  assert.equal(
    (await toggle("warthunder", "custom-mode", false)).success,
    true,
  );
  assert.equal(
    (await toggle("warthunder", "background-updates", false)).success,
    true,
  );
  assert.equal(fs.readFileSync(files.warthunder, "utf8"), original);
});
test("game config sharing rejects removed games, arbitrary commands and invalid ranges", () => {
  assert.deepEqual(
    appliedGameSettings("warthunder", [
      { id: "background-updates", current: "no", enabled: true },
    ]),
    [{ id: "background-updates", value: "no" }],
  );
  assert.equal(
    appliedGameSettings("warthunder", [
      { id: "ssao", current: "0", enabled: true },
    ])[0].id,
    "custom-mode",
  );
  const cfg = {
    v: 1,
    game: "rust",
    name: "Rendering",
    tweaks: [],
    gameSettings: [{ id: "motion-blur", value: "False" }],
  };
  assert.deepEqual(decodeConfig(encodeConfig(cfg)), cfg);
  assert.throws(() => encodeConfig({ ...cfg, game: "cs2" }));
  assert.throws(() =>
    encodeConfig({ ...cfg, gameSettings: [{ id: "exec", value: "test" }] }),
  );
  assert.throws(() =>
    encodeConfig({
      ...cfg,
      gameSettings: [{ id: "fps-cap", value: "100000" }],
    }),
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test("new game portable settings preserve validated values and block duplicate or injected fields", () => {
  for (const game of ["dbd", "apex", "cod"]) {
    const i = gameFields(game)[0];
    const value = {
      v: 1,
      game,
      name: "Shared",
      tweaks: [],
      gameSettings: [{ id: i.id, value: i.default }],
    };
    assert.deepEqual(decodeConfig(encodeConfig(value)), value);
    assert.throws(
      () =>
        encodeConfig({
          ...value,
          gameSettings: [...value.gameSettings, ...value.gameSettings],
        }),
      /Invalid shared/,
    );
    assert.throws(
      () =>
        encodeConfig({
          ...value,
          gameSettings: [{ id: i.id, value: "0;Remove-Item" }],
        }),
      /Unsupported/,
    );
  }
});
