import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { registerHooks } from "node:module";
import { hash } from "../electron/core/files.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-newtools-")),
  file = path.join(dir, "videoconfig.txt");
fs.writeFileSync(file, '"VideoConfig" {}');
globalThis.newTools = { dir, closed: true, old: "1", fail: false, scripts: [] };
const env = globalThis.newTools;
const url = (s) => "data:text/javascript," + encodeURIComponent(s);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.endsWith("/electron/newgame-tools.js")) {
      if (id === "electron")
        return {
          shortCircuit: true,
          url: url("export const app={getPath:()=>globalThis.newTools.dir};"),
        };
      if (id === "./core/processes.js")
        return {
          shortCircuit: true,
          url: url(
            "export async function requireClosed(){if(!globalThis.newTools.closed)throw Error('Close game');}",
          ),
        };
      if (id === "./core/powershell.js")
        return {
          shortCircuit: true,
          url: url(
            "export const psQuote=v=>\"'\"+v.replaceAll(\"'\",\"''\")+\"'\";export const requireSuccess=v=>v;export async function runPowerShell(s){const e=globalThis.newTools;e.scripts.push(s);if(s.includes('[int]$f.IsReadOnly'))return e.old;if(e.fail)throw Error('Interrupted');return 'Verified';}",
          ),
        };
    }
    return next(id, ctx);
  },
});
const { registerNewGameTools, diagnosticScript } =
  await import("../electron/newgame-tools.js");
hooks.deregister();
let state = {};
const h = new Map();
registerNewGameTools({
  handle: (id, f) => h.set(id, (p) => f(null, p)),
  operation: (id, f) => h.set(id, (p) => f(p, () => {})),
  loadState: () => structuredClone(state),
  saveState: (s) => {
    state = structuredClone(s);
  },
  getFile: () => file,
});
const toggle = (enabled, extra = {}) =>
  h.get("apex-unlock")({
    enabled,
    file,
    confirmed: true,
    expectedHash: hash(fs.readFileSync(file)),
    ...extra,
  });
test("Apex attribute script preserves file bytes, verifies and restores the original flag", async () => {
  state = {};
  env.scripts = [];
  const before = fs.readFileSync(file);
  await toggle(true);
  assert.equal(state["apex-unlock"].enabled, true);
  assert.match(env.scripts.at(-1), /IsReadOnly=\$false/);
  assert.match(env.scripts.at(-1), /Attribute verification failed/);
  await toggle(false);
  assert.match(env.scripts.at(-1), /IsReadOnly=\$true/);
  assert.equal(state["apex-unlock"].enabled, false);
  assert.deepEqual(fs.readFileSync(file), before);
});
test("Apex rejects unconfirmed, running-game and stale actions before any script", async () => {
  env.scripts = [];
  await assert.rejects(toggle(true, { confirmed: false }), /confirm/);
  env.closed = false;
  await assert.rejects(toggle(true), /Close/);
  env.closed = true;
  await assert.rejects(toggle(true, { expectedHash: "stale" }), /changed/);
  assert.equal(env.scripts.length, 0);
});
test("Apex already-writable files stay off; interrupted changes remain restorable", async () => {
  state = {};
  env.old = "0";
  await toggle(true);
  assert.deepEqual(state, {});
  env.old = "1";
  env.fail = true;
  await assert.rejects(toggle(true), /Interrupted/);
  assert.equal(state["apex-unlock"].status, "pending");
  env.fail = false;
  await toggle(false);
  assert.equal(state["apex-unlock"].enabled, false);
});
test("new diagnostic scripts query distinct subsystems and contain no download or disable action", () => {
  assert.match(diagnosticScript("dbd"), /VC\\Runtimes/);
  assert.match(diagnosticScript("apex"), /Get-NetAdapter/);
  assert.match(diagnosticScript("cod"), /Confirm-SecureBootUEFI/);
  for (const game of ["dbd", "apex", "cod"]) {
    const s = diagnosticScript(game);
    assert.doesNotMatch(
      s,
      /Invoke-WebRequest|Remove-Item|Set-Service|Stop-Service|Set-ItemProperty/,
    );
    assert.doesNotMatch(s, /Write-Output.*\$_.Message/);
  }
  assert.throws(() => diagnosticScript("arbitrary"), /Unknown game/);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
