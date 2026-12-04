import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerSodium } from "../electron/sodium.js";
import catalog from "../shared/sodium-tweaks.json" with { type: "json" };
import { jsonBoolean, patchJsonBoolean } from "../electron/core/json-scalar.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-sodium-")),
  profile = path.join(dir, "options.txt"),
  file = path.join(dir, "config", "sodium-options.json");
fs.mkdirSync(path.dirname(file));
fs.writeFileSync(profile, "renderDistance:12\n");
let state = {},
  closed = true;
const handlers = new Map();
registerSodium({
  handle: (id, fn) => handlers.set(id, fn),
  operation: (id, fn) => handlers.set(id, (p) => fn(p, () => {})),
  getProfile: () => profile,
  requireClosed: async () => {
    if (!closed) throw Error("Close Minecraft");
  },
  root: () => path.join(dir, "backups"),
  loadState: () => structuredClone(state),
  saveState: (s) => {
    state = structuredClone(s);
  },
});
const read = () => handlers.get("sodium-read")();
const toggle = (id, enabled, extra = {}) =>
  handlers.get("sodium-toggle")({
    id,
    enabled,
    profile,
    expectedHash: read().hash,
    ...extra,
  });
const original =
  ' {\r\n  "performance": ' +
  JSON.stringify(Object.fromEntries(catalog.map((i) => [i.key, false]))) +
  ',\r\n "unrelated":{"escaped":"a\\\"b","array":[true,1,null]},"quality":{"mode":"fancy"}\r\n } ';
test("Sodium writes and restores each real boolean without reformatting unrelated JSON", async () => {
  fs.writeFileSync(file, original);
  assert.equal(
    read().items.every((i) => i.enabled === false && i.available),
    true,
  );
  for (const item of catalog) {
    await toggle(item.id, true);
    assert.equal(
      jsonBoolean(fs.readFileSync(file, "utf8"), "performance", item.key).value,
      true,
    );
    assert.equal(read().items.find((i) => i.id === item.id).enabled, true);
    await toggle(item.id, false);
    assert.equal(fs.readFileSync(file, "utf8"), original);
  }
});
test("Sodium rejects stale reads, wrong profile, running games and missing fields; already-on remains unowned", async () => {
  await assert.rejects(
    toggle("fog", true, { profile: "elsewhere" }),
    /instance/,
  );
  await assert.rejects(
    toggle("fog", true, { expectedHash: "stale" }),
    /changed/,
  );
  closed = false;
  await assert.rejects(toggle("fog", true), /Close/);
  closed = true;
  fs.writeFileSync(
    file,
    patchJsonBoolean(original, "performance", "use_fog_occlusion", true),
  );
  await toggle("fog", true);
  assert.equal(read().items.find((i) => i.id === "fog").enabled, false);
  fs.writeFileSync(file, '{"performance":{}}');
  assert.equal(
    read().items.every((i) => !i.available),
    true,
  );
  await assert.rejects(toggle("fog", true), /does not contain/);
  fs.writeFileSync(file, original);
  await toggle("textures", true);
  const rec = Object.values(state).find((i) => i.id === "textures");
  rec.status = "pending";
  rec.enabled = false;
  assert.equal(read().items.find((i) => i.id === "textures").recoverable, true);
  await toggle("textures", false);
  assert.equal(fs.readFileSync(file, "utf8"), original);
});
test("JSON patch rejects duplicate keys and non-boolean schemas before any write", () => {
  for (const text of [
    '{"performance":{"use_fog_occlusion":false,"use_fog_occlusion":true}}',
    '{"performance":{"use_fog_occlusion":false},"performance":{"use_fog_occlusion":true}}',
    '{"performance":{"use_fog_occlusion":"false"}}',
  ])
    assert.throws(() =>
      patchJsonBoolean(text, "performance", "use_fog_occlusion", true),
    );
  fs.rmSync(dir, { recursive: true, force: true });
});
