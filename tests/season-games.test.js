import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { registerHooks } from "node:module";
import games from "../shared/season-games.json" with { type: "json" };
import { hash, decodeFile } from "../electron/core/files.js";
import { patchSeason, locateSeason } from "../shared/season-config.js";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-season-"));
globalThis.sxqSeasonTemp = temp;
const hook = registerHooks({
  resolve(s, c, next) {
    if (s === "electron")
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(
            `export const app={getPath:()=>globalThis.sxqSeasonTemp};export const dialog={showOpenDialog:async()=>({canceled:true})};export const shell={showItemInFolder(){}};`,
          ),
      };
    return next(s, c);
  },
});
const { registerSeasonGames } = await import("../electron/season-games.js");
hook.deregister();
let state = {},
  closed = true,
  fail = false;
const handlers = new Map(),
  files = {},
  originals = {};
registerSeasonGames({
  handle: (id, fn) => handlers.set(id, (p) => fn(null, p)),
  operation: (id, fn) => handlers.set(id, (p) => fn(p, () => {})),
  root: () => path.join(temp, "backups"),
  loadState: () => structuredClone(state),
  saveState: (s) => (state = structuredClone(s)),
  isBusy: () => false,
  requireClosed: async () => {
    if (!closed) throw Error("Close game");
  },
  write: async (file, expected, bytes) => {
    assert.equal(hash(fs.readFileSync(file)), expected);
    fs.writeFileSync(file, bytes);
    if (fail) throw Error("Interrupted after write");
  },
});
for (const g of games.filter((g) => g.format !== "registry")) {
  const values = Object.fromEntries(
    g.fields.map((f) => [
      f.id,
      f.values.find((v) => v !== f.target) || f.target,
    ]),
  );
  let text = "";
  if (g.format === "xml")
    text =
      '<?xml version="1.0" encoding="UTF-16"?>\r\n<config><ScreenMode>FULLSCREEN</ScreenMode>' +
      g.fields.map((f) => `<${f.key}>${values[f.id]}</${f.key}>`).join("\r\n") +
      "<Personal>untouched</Personal></config>";
  if (g.format === "cod26")
    text = g.fields
      .map((f) => `${f.key}@0;1;2 = ${values[f.id]} // retained`)
      .join("\r\n");
  if (g.format === "flat")
    text =
      g.fields.map((f) => `${f.key} = ${values[f.id]}`).join("\r\n") +
      "\r\nPERSONAL = 7";
  if (g.format === "kv")
    text =
      '"video.cfg"\r\n{\r\n' +
      g.fields.map((f) => ` "${f.key}" "${values[f.id]}"`).join("\r\n") +
      "\r\n}";
  if (g.format === "json")
    text = JSON.stringify(
      {
        DisplaySettings: { Resolution: { Width: 1920 } },
        ...Object.fromEntries(
          Object.entries(values).map(([k, v]) => [
            k,
            /^(true|false)$/.test(v) ? v === "true" : Number(v),
          ]),
        ),
        Personal: "untouched",
      },
      null,
      2,
    );
  const f = path.join(temp, g.id, g.filename);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  files[g.id] = f;
  originals[g.id] = Buffer.concat([
    Buffer.from([255, 254]),
    Buffer.from(text, "utf16le"),
  ]);
  fs.writeFileSync(f, originals[g.id]);
}
fs.writeFileSync(
  path.join(temp, "season-profiles.json"),
  JSON.stringify(files),
);
const call = (id, p) => handlers.get(id)(p),
  read = (game) => call("season-read", { game });
async function apply(game, extra = {}) {
  const s = await read(game);
  return call("season-apply", {
    game,
    file: s.file,
    expectedHash: s.hash,
    changes: games
      .find((g) => g.id === game)
      .fields.map((f) => ({ id: f.id, value: f.target })),
    ...extra,
  });
}
function reset() {
  state = {};
  closed = true;
  fail = false;
  for (const [g, f] of Object.entries(files)) fs.writeFileSync(f, originals[g]);
}
test("all five file formats start off, apply and verify selected values, then restore original UTF16 bytes", async () => {
  for (const g of games.filter((g) => g.format !== "registry")) {
    reset();
    assert.ok(
      (await read(g.id)).items.every((i) => i.available && !i.enabled),
      g.id,
    );
    await apply(g.id);
    for (const f of g.fields)
      assert.equal(
        (await read(g.id)).items.find((i) => i.id === f.id).current,
        f.target,
      );
    await apply(g.id, { restore: true });
    assert.deepEqual(fs.readFileSync(files[g.id]), originals[g.id], g.id);
    assert.match(await apply(g.id, { restore: true }), /Nothing/);
  }
});
test("running games, stale files and unsupported fields fail before mutation", async () => {
  reset();
  closed = false;
  await assert.rejects(apply("fc27"), /Close/);
  closed = true;
  await assert.rejects(apply("fc27", { expectedHash: "stale" }), /changed/);
  await assert.rejects(
    apply("fc27", { changes: [{ id: "EXEC", value: "run" }] }),
    /Unsupported/,
  );
  assert.deepEqual(state, {});
  assert.deepEqual(fs.readFileSync(files.fc27), originals.fc27);
});
test("interrupted writes remain recoverable and damaged backups block restoration", async () => {
  reset();
  fail = true;
  await assert.rejects(apply("fc27"), /Interrupted/);
  assert.ok((await read("fc27")).recoverable);
  fail = false;
  await assert.rejects(apply("fc27"), /Recover/);
  await apply("fc27", { restore: true });
  assert.deepEqual(fs.readFileSync(files.fc27), originals.fc27);
  reset();
  await apply("fc27");
  fs.writeFileSync(Object.values(state)[0].backup, "damaged");
  await assert.rejects(apply("fc27", { restore: true }), /integrity/);
});
test("restore preserves unrelated changes and refuses outside changes to managed fields", async () => {
  reset();
  await apply("fc27");
  let s = decodeFile(fs.readFileSync(files.fc27));
  fs.writeFileSync(
    files.fc27,
    s.encode(s.text.replace("PERSONAL = 7", "PERSONAL = 8")),
  );
  await apply("fc27", { restore: true });
  assert.equal(
    decodeFile(fs.readFileSync(files.fc27)).text,
    decodeFile(originals.fc27).text.replace("PERSONAL = 7", "PERSONAL = 8"),
  );
  reset();
  await apply("fc27");
  s = decodeFile(fs.readFileSync(files.fc27));
  fs.writeFileSync(
    files.fc27,
    s.encode(
      patchSeason("fc27", s.text, [{ id: "RESOLUTIONWIDTH", value: "2560" }]),
    ),
  );
  await assert.rejects(apply("fc27", { restore: true }), /outside/);
});
test("XML comments are not live fields; Elden Ring requires explicit custom mode for manual quality", async () => {
  const f = games[0].fields.find((f) => f.id === "ShadowQuality");
  assert.throws(
    () =>
      locateSeason("eldenring", "<!--<ShadowQuality>MAX</ShadowQuality>-->", f),
    /missing/,
  );
  assert.equal(
    locateSeason(
      "eldenring",
      "<!--<ShadowQuality>MAX</ShadowQuality>--><ShadowQuality>LOW</ShadowQuality>",
      f,
    ).value,
    "LOW",
  );
  reset();
  await assert.rejects(
    apply("eldenring", { changes: [{ id: "ShadowQuality", value: "LOW" }] }),
    /Custom/,
  );
  assert.deepEqual(state, {});
});
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
