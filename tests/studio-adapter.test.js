import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-studio-"));
const folder = path.join(
  tmp,
  "Documents",
  "TslGame",
  "Saved",
  "Config",
  "WindowsNoEditor",
);
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, "GameUserSettings.ini");
const hooks = registerHooks({
  resolve(s, c, next) {
    if (s !== "electron") return next(s, c);
    return {
      shortCircuit: true,
      url:
        "data:text/javascript," +
        encodeURIComponent(
          'export const app={getPath:key=>key==="documents"?' +
            JSON.stringify(path.join(tmp, "Documents")) +
            ":" +
            JSON.stringify(tmp) +
            "};export const shell={};export const dialog={showOpenDialog:async()=>({canceled:false,filePaths:[" +
            JSON.stringify(file) +
            "]})};",
        ),
    };
  },
});
const { registerStudio } = await import("../electron/studio.js");
hooks.deregister();
test("studio adapter: staged apply/restore, refuse outside edits, pending recovery, running-game guard", async () => {
  try {
    const t = {},
      op = {},
      state = {};
    let running = false,
      interrupt = false;
    const orig =
      "[ScalabilityGroups]\r\nsg.ShadowQuality=3\r\n; preserve\r\nAudio=44\r\n";
    fs.writeFileSync(file, orig);
    registerStudio({
      handle: (k, fn) => (t[k] = fn),
      operation: (k, fn) => (op[k] = fn),
      root: () => tmp,
      loadState: () => structuredClone(state),
      saveState: (s) => {
        for (const k in state) delete state[k];
        Object.assign(state, s);
      },
      isBusy: () => false,
      ensureClosed: async () => {
        if (running) throw Error("running");
      },
      write: async (f, h, bytes) => {
        fs.writeFileSync(f, bytes);
        if (interrupt) throw Error("interrupted");
      },
    });
    const read = () => t["studio-read"](null, { id: "pubg" });
    await t["studio-select"](null, { id: "pubg" });
    const cmd = (r, more = {}) =>
      op["studio-change"](
        {
          id: "pubg",
          file,
          expectedHash: r.hash,
          changes: [{ key: "sg.ShadowQuality", value: "1" }],
          ...more,
        },
        () => {},
      );
    const r = read();
    running = true;
    await assert.rejects(cmd(r), /running/);
    running = false;
    await cmd(r);
    assert.deepEqual(read().applied, [{ key: "sg.ShadowQuality", value: "1" }]);
    assert.equal(
      fs.readFileSync(file, "utf8"),
      orig.replace("Quality=3", "Quality=1"),
    );
    await assert.rejects(cmd(r, { restore: true }), /changed/);
    fs.appendFileSync(file, "outside");
    await assert.rejects(cmd(read(), { restore: true }), /changed/);
    fs.writeFileSync(file, orig.replace("Quality=3", "Quality=1"));
    await cmd(read(), { restore: true });
    assert.equal(fs.readFileSync(file, "utf8"), orig);
    interrupt = true;
    await assert.rejects(cmd(read()), /interrupted/);
    assert.equal(read().restore, true);
    assert.deepEqual(read().applied, []);
    interrupt = false;
    await cmd(read(), { restore: true });
    assert.equal(fs.readFileSync(file, "utf8"), orig);
    assert.equal(read().restore, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
