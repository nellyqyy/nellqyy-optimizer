import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(
  new URL("../electron/preload.cjs", import.meta.url),
  "utf8",
);
function load(text = source) {
  let api;
  const calls = [],
    listeners = new Map();
  const ipcRenderer = {
    invoke: async (channel, payload) => {
      calls.push({ channel, payload });
      return { ok: true };
    },
    on: (c, f) => listeners.set(c, f),
    removeListener: (c, f) => {
      if (listeners.get(c) === f) listeners.delete(c);
    },
  };
  vm.runInNewContext(
    text,
    {
      require: (id) => {
        assert.equal(id, "electron");
        return {
          contextBridge: {
            exposeInMainWorld: (name, value) => {
              assert.equal(name, "nellqyy");
              api = value;
            },
          },
          ipcRenderer,
        };
      },
    },
    { filename: "electron/preload.cjs" },
  );
  assert.ok(api, "preload must expose the desktop connection");
  return { api, calls, listeners };
}
test("actual preload loads with Electron sandbox APIs and forwards Discord login and new actions", async () => {
  const { api, calls } = load();
  for (const channel of [
    "game-windows-status",
    "game-windows-select",
    "game-gpu-toggle",
    "game-windowed-settings",
    "background-apps-read",
    "background-apps-close",
    "auth-restore",
    "auth-start",
    "settings-get",
    "newgame-repair-state",
    "newgame-repair",
    "newgame-diagnostics",
    "apex-unlock",
    "update-download",
  ]) {
    await api.invoke(channel, { test: true });
    assert.equal(calls.at(-1).channel, channel);
    assert.deepEqual(calls.at(-1).payload, { test: true });
  }
});
test("preload blocks unknown operations and strips Electron events from callbacks", async () => {
  const { api, calls, listeners } = load();
  await assert.rejects(api.invoke("arbitrary-command"), /Unsupported/);
  assert.equal(calls.length, 0);
  assert.throws(() => api.on("arbitrary-event", () => {}), /Unsupported/);
  let received;
  const unsubscribe = api.on("discord-auth-success", (...args) => {
    received = args;
  });
  listeners.get("discord-auth-success")(
    { sender: "private Electron object" },
    { user: { id: "123" } },
  );
  assert.deepEqual(received, [{ user: { id: "123" } }]);
  unsubscribe();
  assert.equal(listeners.size, 0);
});
test("regression check rejects the exact malformed 1.2.6 preload before any bridge is exposed", () => {
  const broken = source.replace(
    '"newgame-repair-state"',
    'newgame-repair-state"',
  );
  assert.notEqual(broken, source);
  assert.throws(() => load(broken), /unexpected/i);
});
