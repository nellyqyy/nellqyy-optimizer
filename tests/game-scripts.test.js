test("profiles already matching report unchanged and do not pretend to apply a change", async () => {
  reset();
  const p = profiles[0];
  let text = readFile(p.game).text;
  for (const [id, value] of Object.entries(p.changes)) {
    const item = gameFields(p.game).find((i) => i.id === id);
    text = replaceSetting(
      p.game,
      text,
      item,
      formatSetting(p.game, item, value),
    );
  }
  fs.writeFileSync(files[p.game], text);
  const result = await toggle(p, true);
  assert.equal(result.status, "unchanged");
  assert.match(result.message, /script stays off/);
  assert.deepEqual(state, {});
});
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import profiles from "../shared/game-scripts.json" with { type: "json" };
import { registerGameScripts, scriptLock } from "../electron/game-scripts.js";
import { decodeFile, hash } from "../electron/core/files.js";
import {
  gameFields,
  locateSetting,
  replaceSetting,
  formatSetting,
} from "../shared/game-config.js";
import { verifiedWriteScript } from "../electron/core/script-write.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-profiles-test-"));
let state = {},
  closed = true,
  fail = false;
const files = {},
  handlers = new Map();
for (const game of ["minecraft", "warthunder", "rust"]) {
  const groups = {};
  for (const i of gameFields(game)) {
    const value =
      i.kind === "range"
        ? String(i.max)
        : String(
            i.options.find((o) => String(o.value) !== String(i.default))
              ?.value || (i.blkType === "t" ? "high" : 2),
          );
    const raw = game === "rust" || i.blkType === "t" ? `"${value}"` : value;
    (groups[i.section] ??= []).push(
      game === "warthunder"
        ? `${i.key}:${i.blkType}=${raw}`
        : `${i.key}${game === "minecraft" ? ":" : " "}${raw}`,
    );
  }
  files[game] = path.join(dir, game + ".cfg");
  fs.writeFileSync(
    files[game],
    Object.entries(groups)
      .map(([group, lines]) =>
        group ? `${group}{\n${lines.join("\n")}\n}` : lines.join("\n"),
      )
      .join("\n"),
  );
}
for (const game of ["dbd", "apex", "cod"]) {
  const fields = gameFields(game);
  const lines = fields.map((i) => {
    const value = String(i.options.at(-1).value);
    return game === "dbd"
      ? `${i.key}=${value} ; keep comment`
      : game === "apex"
        ? `\t"${i.key}" "${value}" // keep comment`
        : `${i.key}@0;123;456 = ${value} // keep comment`;
  });
  const text =
    game === "dbd"
      ? "[ScalabilityGroups]\r\n" +
        lines.join("\r\n") +
        "\r\n[Personal]\r\nSensitivity=42"
      : game === "apex"
        ? '"VideoConfig"\r\n{\r\n' + lines.join("\r\n") + "\r\n}"
        : lines.join("\r\n");
  files[game] = path.join(dir, game + ".cfg");
  fs.writeFileSync(files[game], text);
}
const originals = Object.fromEntries(
  Object.entries(files).map(([g, f]) => [g, fs.readFileSync(f)]),
);
const readFile = (game) => {
  const file = files[game];
  if (!file) throw Error("Unknown game.");
  const bytes = fs.readFileSync(file);
  return { file, bytes, ...decodeFile(bytes) };
};
registerGameScripts({
  handle: (id, fn) => handlers.set(id, (p) => fn(null, p)),
  operation: (id, fn) => handlers.set(id, (p) => fn(p, () => {})),
  getFile: (g) => files[g],
  readFile,
  requireClosed: async () => {
    if (!closed) throw Error("Close game");
  },
  root: () => path.join(dir, "backups"),
  loadState: () => structuredClone(state),
  saveState: (s) => {
    state = structuredClone(s);
  },
  recordId: (g, f, id) => g + "-" + id,
  write: async (file, expected, bytes) => {
    assert.equal(hash(fs.readFileSync(file)), expected);
    if (fail) throw Error("Write interrupted");
    fs.writeFileSync(file, bytes);
  },
});
const read = (g) => handlers.get("game-scripts-read")({ game: g });
const toggle = (p, enabled, extra = {}) =>
  handlers.get("game-script-toggle")({
    game: p.game,
    id: p.id,
    enabled,
    file: files[p.game],
    expectedHash: hash(fs.readFileSync(files[p.game])),
    ...extra,
  });
function reset() {
  state = {};
  closed = true;
  fail = false;
  for (const [g, f] of Object.entries(files)) fs.writeFileSync(f, originals[g]);
}
test("all game-specific profiles apply actual fields and restore the original bytes", async () => {
  for (const p of profiles) {
    reset();
    assert.equal(
      read(p.game).items.every((i) => !i.enabled),
      true,
    );
    await toggle(p, true);
    for (const [id, value] of Object.entries(p.changes)) {
      const item = gameFields(p.game).find((i) => i.id === id),
        before = locateSetting(
          p.game,
          decodeFile(originals[p.game]).text,
          item,
        ).value;
      assert.equal(
        locateSetting(p.game, readFile(p.game).text, item).value,
        p.caps?.includes(id) && Number(before) <= Number(value)
          ? before
          : value,
      );
    }
    assert.equal(read(p.game).items.find((i) => i.id === p.id).enabled, true);
    await toggle(p, false);
    assert.deepEqual(fs.readFileSync(files[p.game]), originals[p.game]);
  }
});
test("profile preflight rejects running games, stale reads, missing keys and overlapping tweaks", async () => {
  reset();
  const p = profiles[0];
  closed = false;
  await assert.rejects(toggle(p, true), /Close/);
  closed = true;
  await assert.rejects(toggle(p, true, { expectedHash: "stale" }), /changed/);
  state["minecraft-render-distance"] = { enabled: true };
  await assert.rejects(toggle(p, true), /Restore/);
  state = {};
  fs.writeFileSync(files.minecraft, "renderDistance:16");
  await assert.rejects(toggle(p, true), /not present/);
  assert.deepEqual(state, {});
});
test("interrupted script is recoverable and native fields are locked until restored", async () => {
  reset();
  const p = profiles[0];
  fail = true;
  await assert.rejects(toggle(p, true), /interrupted/);
  assert.equal(read("minecraft").items[0].recoverable, true);
  assert.ok(scriptLock(state, "minecraft", files.minecraft, "render-distance"));
  fail = false;
  await toggle(p, false);
  assert.equal(read("minecraft").items[0].recoverable, false);
  assert.equal(
    scriptLock(state, "minecraft", files.minecraft, "render-distance"),
    undefined,
  );
});
test("restore preserves unrelated edits and refuses changed owned values", async () => {
  reset();
  const p = profiles[0];
  await toggle(p, true);
  fs.appendFileSync(files.minecraft, "\nkey_key.forward:key.keyboard.w");
  await toggle(p, false);
  assert.match(readFile("minecraft").text, /key_key.forward/);
  reset();
  await toggle(p, true);
  const item = gameFields("minecraft").find((i) => i.id === "render-distance");
  fs.writeFileSync(
    files.minecraft,
    replaceSetting("minecraft", readFile("minecraft").text, item, "12"),
  );
  await assert.rejects(toggle(p, false), /outside/);
});
test("profiles already matching do not pretend to apply a change", async () => {
  reset();
  const p = profiles[0];
  let text = readFile("minecraft").text;
  for (const [id, value] of Object.entries(p.changes)) {
    const item = gameFields("minecraft").find((i) => i.id === id);
    text = replaceSetting(
      "minecraft",
      text,
      item,
      formatSetting("minecraft", item, value),
    );
  }
  fs.writeFileSync(files.minecraft, text);
  await toggle(p, true);
  assert.deepEqual(state, {});
});
test("applied state follows actual values after an external edit", async () => {
  reset();
  const p = profiles.find((p) => p.game === "apex");
  await toggle(p, true);
  const id = Object.keys(p.changes)[0],
    item = gameFields("apex").find((i) => i.id === id);
  fs.writeFileSync(
    files.apex,
    replaceSetting("apex", readFile("apex").text, item, '"99"'),
  );
  const result = read("apex").items.find((i) => i.id === p.id);
  assert.equal(result.enabled, false);
  assert.equal(result.recoverable, true);
  await assert.rejects(toggle(p, false), /outside/);
});
test("DBD standalone alternatives clearly block overlaps with grouped scripts", async () => {
  reset();
  const group = profiles.find((p) => p.id === "dbd-memory"),
    single = profiles.find((p) => p.id === "dbd-texture");
  await toggle(group, true);
  const row = read("dbd").items.find((p) => p.id === single.id);
  assert.equal(row.available, false);
  assert.match(row.reason, /overlapping/);
  await assert.rejects(toggle(single, true), /Restore/);
  await toggle(group, false);
  assert.equal(
    read("dbd").items.find((p) => p.id === single.id).available,
    true,
  );
});
test("PowerShell quotes file paths, verifies hashes and replaces prepared file atomically", () => {
  const script = verifiedWriteScript(
    "C:\\Manny's Games\\options.txt",
    "a".repeat(64),
    Buffer.from("test"),
    "C:\\payload.bin",
  );
  assert.match(script, /Manny''s Games/);
  assert.match(script, /Get-FileHash/);
  assert.match(script, /Prepared payload integrity/);
  assert.match(script, /File\]::Replace/);
  assert.match(script, /ReparsePoint/);
});
test("PowerShell quotes file paths, verifies hashes and provides a legal replacement backup path", () => {
  const script = verifiedWriteScript(
    "C:\\Manny's Games\\options.txt",
    "a".repeat(64),
    Buffer.from("test"),
    "C:\\payload.bin",
  );
  assert.match(script, /Manny''s Games/);
  assert.match(script, /Get-FileHash/);
  assert.match(script, /Prepared payload integrity/);
  assert.match(script, /File\]::Replace\(\$temp,\$file,\$swapBackup\)/);
  assert.doesNotMatch(script, /File\]::Replace\([^\r\n]*\$null/);
  assert.match(script, /Safety copy retained/);
  assert.match(script, /ReparsePoint/);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
