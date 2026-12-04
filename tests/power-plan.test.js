import test from "node:test";
import assert from "node:assert/strict";
import {
  createPowerPlan,
  HIGH_PERFORMANCE as high,
} from "../electron/core/power-plan.js";
const original = "11111111-2222-3333-4444-555555555555",
  other = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
function fixture() {
  let state = {},
    active = original,
    plans = [original, high, other],
    fail = false,
    ignore = false;
  const calls = [];
  const api = createPowerPlan({
    read: async () => ({ active, plans, label: active }),
    activate: async (target, expected) => {
      calls.push({ target, expected });
      assert.equal(state["windows-power-plan"].status, "pending");
      if (fail) throw Error("Windows refused");
      if (!ignore) active = target;
    },
    loadState: () => structuredClone(state),
    saveState: (s) => {
      state = structuredClone(s);
    },
  });
  return {
    api,
    calls,
    get state() {
      return state;
    },
    set active(v) {
      active = v;
    },
    set plans(v) {
      plans = v;
    },
    set fail(v) {
      fail = v;
    },
    set ignore(v) {
      ignore = v;
    },
  };
}
test("power switch starts off and restores exact original custom plan", async () => {
  const f = fixture();
  assert.equal((await f.api.status()).enabled, false);
  assert.equal(f.calls.length, 0);
  await f.api.toggle(true);
  assert.equal((await f.api.status()).enabled, true);
  await f.api.toggle(false);
  assert.equal((await f.api.status()).active, original);
  assert.equal((await f.api.status()).enabled, false);
  assert.deepEqual(f.calls, [
    { target: high, expected: original },
    { target: original, expected: high },
  ]);
});
test("unsupported power plan makes no changes", async () => {
  const f = fixture();
  f.plans = [original];
  await assert.rejects(f.api.toggle(true), /not available/);
  assert.deepEqual(f.state, {});
  assert.equal(f.calls.length, 0);
});
test("already active high plan is not claimed by app", async () => {
  const f = fixture();
  f.active = high;
  await f.api.toggle(true);
  assert.equal((await f.api.status()).enabled, false);
  assert.deepEqual(f.state, {});
});
test("failed activation saves recovery record and allows restore", async () => {
  const f = fixture();
  f.fail = true;
  await assert.rejects(f.api.toggle(true), /refused/);
  assert.equal((await f.api.status()).recoverable, true);
  assert.equal(f.state["windows-power-plan"].original, original);
  await assert.rejects(f.api.toggle(true), /Restore/);
  f.fail = false;
  await f.api.toggle(false);
  assert.equal((await f.api.status()).recoverable, false);
});
test("success is withheld when power-plan readback does not match", async () => {
  const f = fixture();
  f.ignore = true;
  await assert.rejects(f.api.toggle(true), /verification/);
  assert.equal((await f.api.status()).recoverable, true);
  assert.equal((await f.api.status()).enabled, false);
});
test("restore does not overwrite a different external power choice", async () => {
  const f = fixture();
  await f.api.toggle(true);
  f.active = other;
  await assert.rejects(f.api.toggle(false), /outside the app/);
  assert.equal(f.calls.length, 1);
  assert.equal((await f.api.status()).recoverable, true);
});
test("deleted original plan is not replaced with a guessed default", async () => {
  const f = fixture();
  await f.api.toggle(true);
  f.plans = [high];
  await assert.rejects(f.api.toggle(false), /original plan is unavailable/);
  assert.equal(f.calls.length, 1);
});
test("power-plan IPC payload requires boolean", async () => {
  const f = fixture();
  for (const value of ["true", 1, null, undefined, {}])
    await assert.rejects(f.api.toggle(value), /Invalid/);
  assert.equal(f.calls.length, 0);
});
