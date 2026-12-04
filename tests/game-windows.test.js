import test from "node:test";
import assert from "node:assert/strict";
import {
  gpuPreference,
  validateGameExe,
  createGpuControl,
  gpuReadScript,
  gpuWriteScript,
  backgroundCloseScript,
  backgroundListScript,
} from "../electron/core/game-windows.js";
const absent = { exists: false, value: "" };
function fixture(initial = absent) {
  let live = structuredClone(initial),
    state = {},
    fail = false,
    ignore = false,
    writes = 0;
  const c = createGpuControl({
    key: "test",
    read: async () => structuredClone(live),
    write: async (expected, target) => {
      assert.deepEqual(live, expected);
      writes++;
      if (fail) throw Error("Interrupted");
      if (!ignore) live = structuredClone(target);
    },
    loadState: () => structuredClone(state),
    saveState: (s) => {
      state = structuredClone(s);
    },
  });
  return {
    ...c,
    get state() {
      return state;
    },
    get live() {
      return live;
    },
    get writes() {
      return writes;
    },
    setLive: (v) => (live = v),
    fail: (v) => (fail = v),
    ignore: (v) => (ignore = v),
  };
}
test("GPU preference patch preserves all unrelated tokens and refuses ambiguous entries", () => {
  assert.equal(gpuPreference(""), "GpuPreference=2;");
  assert.equal(
    gpuPreference("AutoHDREnable=0;GpuPreference=1;SwapEffectUpgradeEnable=1;"),
    "AutoHDREnable=0;GpuPreference=2;SwapEffectUpgradeEnable=1;",
  );
  assert.equal(
    gpuPreference("AutoHDREnable=0"),
    "AutoHDREnable=0;GpuPreference=2;",
  );
  assert.equal(gpuPreference("GpuPreference=2;"), "GpuPreference=2;");
  assert.throws(
    () => gpuPreference("GpuPreference=1;GpuPreference=2;"),
    /Duplicate/,
  );
});
test("GPU writes start off and restore both absent values and existing preferences exactly", async () => {
  for (const initial of [
    absent,
    { exists: true, value: "" },
    { exists: true, value: "AutoHDREnable=0; GpuPreference = 1;Other=7;" },
  ]) {
    const f = fixture(initial);
    assert.equal((await f.status()).enabled, false);
    await f.toggle(true);
    assert.equal((await f.status()).enabled, true);
    assert.deepEqual(f.state.test.before, initial);
    await f.toggle(false);
    assert.deepEqual(f.live, initial);
    assert.equal((await f.status()).enabled, false);
  }
});
test("GPU interrupted writes retain recovery, and external changes are never overwritten", async () => {
  const f = fixture();
  f.fail(true);
  await assert.rejects(f.toggle(true), /Interrupted/);
  assert.equal((await f.status()).recoverable, true);
  await assert.rejects(f.toggle(true), /Restore/);
  f.fail(false);
  await f.toggle(false);
  assert.deepEqual(f.live, absent);
  await f.toggle(true);
  f.setLive({ exists: true, value: "GpuPreference=2;AutoHDREnable=0;" });
  assert.equal((await f.status()).recoverable, true);
  const count = f.writes;
  await assert.rejects(f.toggle(false), /outside/);
  assert.equal(f.writes, count);
});
test("GPU readback detects ignored writes and matching preferences do not create backups", async () => {
  const f = fixture();
  f.ignore(true);
  await assert.rejects(f.toggle(true), /verification/);
  assert.equal((await f.status()).recoverable, true);
  const g = fixture({ exists: true, value: "GpuPreference=2;" });
  await g.toggle(true);
  assert.deepEqual(g.state, {});
  assert.equal(g.writes, 0);
  assert.equal((await g.status()).alreadyHigh, true);
});
test("GPU path selection accepts only known game executables and write script checks original kind/value", () => {
  validateGameExe("apex", "C:\\Games\\r5apex.exe");
  validateGameExe("dbd", "D:\\DBD\\DeadByDaylight-Win64-Shipping.exe");
  assert.throws(() => validateGameExe("apex", "C:\\Windows\\cmd.exe"));
  assert.throws(() => validateGameExe("other", "C:\\r5apex.exe"));
  assert.throws(() => validateGameExe("apex", "https://fake/r5apex.exe"));
  const script = gpuWriteScript("C:\\Manny's games\\r5apex.exe", absent, {
    exists: true,
    value: "GpuPreference=2;",
  });
  assert.match(script, /Manny''s games/);
  assert.match(script, /GetValueKind/);
  assert.match(script, /-cne/);
  assert.match(script, /New-ItemProperty/);
  assert.match(
    gpuWriteScript(
      "C:\\r5apex.exe",
      { exists: true, value: "GpuPreference=2;" },
      absent,
    ),
    /Remove-ItemProperty/,
  );
  assert.match(gpuReadScript("C:\\r5apex.exe"), /ConvertTo-Json/);
});
test("Background app closure is explicit, selected, session-bound, PID-reuse checked and graceful", () => {
  const row = { pid: 42, started: "123456789" };
  assert.throws(() => backgroundCloseScript([row], false));
  assert.throws(() => backgroundCloseScript([], true));
  assert.throws(() =>
    backgroundCloseScript([{ pid: 1, started: "';Stop-Process" }], true),
  );
  assert.throws(() => backgroundCloseScript([row, row], true));
  const script = backgroundCloseScript([row], true);
  assert.match(script, /CloseMainWindow/);
  assert.match(script, /StartTime.ToUniversalTime\(\).Ticks/);
  assert.match(script, /SessionId -ne \$session/);
  assert.match(script, /ProcessName -notin \$allowed/);
  assert.doesNotMatch(script, /Stop-Process|taskkill|\.Kill\(/);
  assert.match(backgroundListScript(), /MainWindowHandle -ne 0/);
});
