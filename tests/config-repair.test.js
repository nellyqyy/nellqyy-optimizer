import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createConfigRepair,
  treeFingerprint,
} from "../electron/core/config-repair.js";
function fixture(t, folder = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-repair-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, folder ? "players" : "GameUserSettings.ini");
  if (folder) fs.mkdirSync(file);
  fs.writeFileSync(
    folder ? path.join(file, "profile.txt") : file,
    "original bytes",
  );
  let state = {},
    closed = true,
    failAt = 0,
    moves = 0;
  const repair = createConfigRepair({
    key: "repair",
    target: () => file,
    loadState: () => structuredClone(state),
    saveState: (s) => {
      state = structuredClone(s);
    },
    requireClosed: async () => {
      if (!closed) throw Error("Close game");
    },
    move: async (from, to) => {
      if (++moves === failAt) throw Error("Interrupted move");
      fs.renameSync(from, to);
    },
  });
  return {
    file,
    repair,
    get state() {
      return state;
    },
    set state(v) {
      state = v;
    },
    set closed(v) {
      closed = v;
    },
    set failAt(v) {
      failAt = v;
    },
    run(enabled, extra = {}) {
      return repair.toggle(
        {
          enabled,
          confirmed: true,
          expectedHash: treeFingerprint(file),
          ...extra,
        },
        () => {},
      );
    },
  };
}
test("configuration repair archives and restores file/folder while preserving regenerated data", async (t) => {
  for (const folder of [false, true]) {
    const x = fixture(t, folder),
      original = treeFingerprint(x.file);
    await x.run(true);
    assert.equal(treeFingerprint(x.file), "missing");
    assert.equal(x.repair.read().backupValid, true);
    if (folder) fs.mkdirSync(x.file);
    fs.writeFileSync(
      folder ? path.join(x.file, "new.txt") : x.file,
      "new game settings",
    );
    const regenerated = treeFingerprint(x.file);
    await x.run(false);
    assert.equal(treeFingerprint(x.file), original);
    assert.equal(treeFingerprint(x.state.repair.displaced), regenerated);
    assert.equal(x.repair.read().active, false);
  }
});
test("repair blocks stale reviews, running games, unconfirmed actions and active owned files", async (t) => {
  const x = fixture(t, true),
    before = treeFingerprint(x.file);
  await assert.rejects(x.run(true, { confirmed: false }), /confirm/);
  await assert.rejects(x.run(true, { expectedHash: "stale" }), /changed/);
  x.closed = false;
  await assert.rejects(x.run(true), /Close/);
  x.closed = true;
  x.state = {
    tweak: { enabled: true, file: path.join(x.file, "profile.txt") },
  };
  await assert.rejects(x.run(true), /active file tweaks/);
  assert.equal(treeFingerprint(x.file), before);
  x.state = {};
  await x.run(true);
  fs.mkdirSync(x.file);
  fs.writeFileSync(path.join(x.file, "profile.txt"), "new");
  x.state = {
    ...x.state,
    tweak: { enabled: true, file: path.join(x.file, "profile.txt") },
  };
  await assert.rejects(x.run(false), /active file tweaks/);
});
test("repair recovers interrupted archive and interrupted restore without deletion", async (t) => {
  for (const failAt of [1, 2, 3]) {
    const x = fixture(t),
      original = treeFingerprint(x.file);
    x.failAt = failAt;
    if (failAt === 1) {
      await assert.rejects(x.run(true), /Interrupted/);
    } else {
      await x.run(true);
      fs.writeFileSync(x.file, "new settings");
      await assert.rejects(x.run(false), /Interrupted/);
    }
    assert.equal(x.repair.read().recoverable, true);
    x.failAt = 0;
    await x.run(false);
    assert.equal(treeFingerprint(x.file), original);
    assert.equal(x.repair.read().active, false);
  }
});
test("repair refuses damaged archives and linked configurations", async (t) => {
  const x = fixture(t);
  await x.run(true);
  fs.writeFileSync(x.state.repair.archive, "tampered");
  await assert.rejects(x.run(false), /changed or is missing/);
  const link = x.file + "-link";
  fs.symlinkSync(x.state.repair.archive, link);
  assert.throws(() => treeFingerprint(link), /linked/i);
});
