import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import specs from "../shared/siege-beta.json" with { type: "json" };
import { registerSiegeBeta, betaPreview } from "../electron/siege-beta.js";
import { decodeFile, hash, iniEntries } from "../electron/core/files.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-siege-beta-")),
  file = path.join(dir, "A", "GameSettings.ini"),
  second = path.join(dir, "B", "GameSettings.ini");
let state = {},
  closed = true,
  fail = false,
  corrupt = false;
const handlers = new Map();
registerSiegeBeta({
  handle: (id, fn) => handlers.set(id, (p) => fn(null, p)),
  operation: (id, fn) => handlers.set(id, (p) => fn(p, () => {})),
  resolveProfile: (f) => {
    if (![file, second].includes(f)) throw Error("Unknown profile.");
    return f;
  },
  requireClosed: async () => {
    if (!closed) throw Error("Close Siege");
  },
  root: () => path.join(dir, "backups"),
  loadState: () => structuredClone(state),
  saveState: (s) => {
    state = structuredClone(s);
  },
  write: async (f, expected, output) => {
    assert.equal(hash(fs.readFileSync(f)), expected);
    assert.ok(Object.values(state).some((r) => r.status === "pending"));
    if (fail) throw Error("Interrupted");
    fs.writeFileSync(f, corrupt ? Buffer.from("unexpected") : output);
  },
});
const original =
  "; Preserve comments\r\n[QUALITY]\r\nOverallQualityLevelName=High\r\n[CUSTOM_QUALITY]\r\n" +
  specs.map((s) => s.key + "=" + s.max).join("\r\n") +
  "\r\nAntiAliasing=1\r\nRenderScalingFactor=10\r\n[DISPLAY]\r\nFPSLimit=240\r\n[DISPLAY_SETTINGS]\r\nRefreshRate=240.000000\r\nDefaultFOV=90.000000\r\n[INPUT]\r\nMouseYawSensitivity=5\r\n[HARDWARE_INFO]\r\nGPUInfo=123456\r\n";
function reset(bytes = Buffer.from(original)) {
  state = {};
  closed = true;
  fail = false;
  corrupt = false;
  for (const f of [file, second]) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, bytes);
  }
}
const read = (f = file) => handlers.get("siege-beta-read")({ file: f });
const toggle = (enabled, extra = {}) =>
  handlers.get("siege-beta-toggle")({
    enabled,
    file,
    expectedHash: hash(fs.readFileSync(file)),
    ...extra,
  });
test("BETA writes nine scoped fields, keeps personal settings and restores exact encoded original", async () => {
  for (const bytes of [
    Buffer.from(original),
    Buffer.concat([Buffer.from([255, 254]), Buffer.from(original, "utf16le")]),
    Buffer.concat([Buffer.from([239, 187, 191]), Buffer.from(original)]),
  ]) {
    reset(bytes);
    assert.equal(read().enabled, false);
    await toggle(true);
    assert.equal(read().enabled, true);
    const text = decodeFile(fs.readFileSync(file)).text;
    for (const s of specs)
      assert.equal(
        iniEntries(text).find((e) => e.key === s.key).value,
        String(s.target),
      );
    for (const value of [
      "FPSLimit=240",
      "RefreshRate=240.000000",
      "DefaultFOV=90.000000",
      "MouseYawSensitivity=5",
      "GPUInfo=123456",
      "RenderScalingFactor=10",
      "AntiAliasing=1",
    ])
      assert.ok(text.includes(value));
    assert.equal(read(second).enabled, false);
    await toggle(false);
    assert.deepEqual(fs.readFileSync(file), bytes);
  }
});
test("lower values stay lower and already matching settings do not become applied", async () => {
  reset();
  let low = original;
  for (const s of specs) low = low.replace(s.key + "=" + s.max, s.key + "=0");
  fs.writeFileSync(file, low);
  assert.equal(read().changes.length, 0);
  await toggle(true);
  assert.deepEqual(state, {});
  assert.equal(fs.readFileSync(file, "utf8"), low);
});
test("closed-game check, explicit profile, stale hash, duplicates and unknown schemas fail before mutation", async () => {
  reset();
  closed = false;
  await assert.rejects(toggle(true), /Close Siege/);
  closed = true;
  assert.throws(() => read(""), /Choose/);
  await assert.rejects(toggle(true, { expectedHash: "stale" }), /changed/);
  for (const text of [
    original.replace("Geometry=4", "Geometry=4\r\nGeometry=3"),
    original.replace("Geometry=4", "Geometry=99"),
    original.replace("Geometry=4", ""),
  ]) {
    fs.writeFileSync(file, text);
    await assert.rejects(toggle(true));
    assert.equal(fs.readFileSync(file, "utf8"), text);
    assert.deepEqual(state, {});
  }
});
test("active overlapping file changes must be restored first", async () => {
  reset();
  state.existing = {
    file,
    enabled: true,
    edits: [{ section: "CUSTOM_QUALITY", key: "Geometry", value: "4" }],
  };
  await assert.rejects(toggle(true), /overlapping/);
  assert.equal(fs.readFileSync(file, "utf8"), original);
});
test("restore keeps unrelated display edits but refuses an external change to an owned value", async () => {
  reset();
  await toggle(true);
  fs.writeFileSync(
    file,
    fs
      .readFileSync(file, "utf8")
      .replace("RefreshRate=240.000000", "RefreshRate=144.000000"),
  );
  await toggle(false);
  assert.equal(
    fs.readFileSync(file, "utf8"),
    original.replace("RefreshRate=240.000000", "RefreshRate=144.000000"),
  );
  reset();
  await toggle(true);
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replace("Geometry=0", "Geometry=2"),
  );
  assert.equal(read().recoverable, true);
  await assert.rejects(toggle(false), /Geometry changed/);
});
test("restoring a saved quality preset does not overwrite newer unrelated graphics choices", async () => {
  reset();
  await toggle(true);
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replace("AntiAliasing=1", "AntiAliasing=0"),
  );
  await assert.rejects(toggle(false), /Other graphics settings/);
});
test("failed write remains recoverable, incorrect readback is not called success, and damaged backups are blocked", async () => {
  reset();
  fail = true;
  await assert.rejects(toggle(true), /Interrupted/);
  assert.equal(read().recoverable, true);
  fail = false;
  await toggle(false);
  assert.equal(read().recoverable, false);
  reset();
  corrupt = true;
  await assert.rejects(toggle(true), /verification/);
  assert.equal(Object.values(state)[0].status, "pending");
  reset();
  await toggle(true);
  fs.writeFileSync(Object.values(state)[0].backup, "damaged");
  await assert.rejects(toggle(false), /integrity/);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
test("experimental memory and GPU variants round-trip their scoped changes", async () => {
  const expanded = original.replace(
    "RenderScalingFactor=10",
    "RenderScalingFactor=10\r\nTextureFiltering=4\r\nAdaptiveRenderScalingTargetFPS=0\r\nDLSSPerfQual=0\r\nFSR2PerfQual=0\r\nFSRPerfQual=0",
  );
  for (const mode of ["memory", "gpu"]) {
    reset(Buffer.from(expanded));
    await toggle(true, { mode, fps: 144 });
    const after = fs.readFileSync(file, "utf8");
    if (mode === "memory") assert.match(after, /TextureFiltering=0/);
    if (mode === "gpu") assert.match(after, /RenderScalingFactor=8.5/);
    assert.match(after, /RefreshRate=240.000000/);
    await toggle(false);
    assert.equal(fs.readFileSync(file, "utf8"), expanded);
  }
  assert.throws(
    () =>
      betaPreview(expanded.replace("FSR2PerfQual=0", "FSR2PerfQual=2"), "gpu"),
    /other upscalers/,
  );
  assert.throws(
    () => betaPreview(expanded, "adaptive"),
    /Unknown experimental/,
  );
  assert.throws(() => betaPreview(original, "gpu"), /missing/);
});
