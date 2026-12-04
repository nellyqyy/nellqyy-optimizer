import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  Presence,
  ipcPath,
  rpcFrame,
  PRODUCT_NAME,
} from "../electron/presence.js";
class Socket extends EventEmitter {
  writes = [];
  destroyed = false;
  write(b) {
    this.writes.push(b);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.emit("close");
  }
  frame(op, value) {
    this.emit("data", rpcFrame(op, value));
  }
  last() {
    return JSON.parse(this.writes.at(-1).subarray(8));
  }
}
function setup() {
  const sockets = [];
  const p = new Presence("100000000000000001", "nellqyy_logo", {
    connect: () => {
      const s = new Socket();
      sockets.push(s);
      return s;
    },
  });
  p.start();
  const s = sockets[0];
  s.emit("connect");
  return { p, s, sockets };
}
test("RPC uses the Windows pipe, frames fragmented READY, responds to ping, and requires activity acknowledgment", () => {
  assert.equal(ipcPath(3, "win32"), "\\\\?\\pipe\\discord-ipc-3");
  const { p, s } = setup();
  try {
    assert.equal(s.writes[0].readInt32LE(0), 0);
    assert.equal(s.last().client_id, "100000000000000001");
    const ready = rpcFrame(1, { evt: "READY" });
    s.emit("data", ready.subarray(0, 5));
    assert.equal(p.ready, false);
    s.emit("data", ready.subarray(5));
    assert.equal(p.status, "Publishing activity");
    const activity = s.last();
    assert.equal(activity.args.activity.assets.large_text, PRODUCT_NAME);
    assert.equal(activity.args.activity.details, "Optimizing systems");
    s.frame(3, Buffer.from("ping data"));
    assert.equal(s.writes.at(-1).readInt32LE(0), 4);
    assert.equal(s.writes.at(-1).subarray(8).toString(), "ping data");
    s.frame(1, { cmd: "SET_ACTIVITY", nonce: activity.nonce, data: {} });
    assert.equal(p.status, "Activity sent to Discord");
  } finally {
    p.stop();
  }
  assert.equal(s.destroyed, true);
  assert.equal(s.last().args.activity, null);
});
test("bad logo retries without assets; a rejected activity can publish again and reconnect", () => {
  const { p, s, sockets } = setup();
  try {
    s.frame(1, { evt: "READY" });
    let sent = s.last();
    s.frame(1, {
      evt: "ERROR",
      nonce: sent.nonce,
      data: { message: "Invalid image asset" },
    });
    sent = s.last();
    assert.equal(sent.args.activity.assets, undefined);
    s.frame(1, { cmd: "SET_ACTIVITY", nonce: sent.nonce });
    assert.equal(p.status, "Activity sent without logo");
    assert.match(p.detail, /nellqyy_logo/);
    p.update(true);
    sent = s.last();
    s.frame(1, {
      evt: "ERROR",
      nonce: sent.nonce,
      data: { message: "Invalid state" },
    });
    assert.match(p.status, /rejected/);
    assert.equal(p.ready, true);
    p.state = "Applying system optimizations";
    p.update(true);
    sent = s.last();
    assert.equal(sent.args.activity.state, "Applying system optimizations");
    s.frame(1, { cmd: "SET_ACTIVITY", nonce: sent.nonce });
    assert.match(p.status, /sent/);
    p.reconnect();
    assert.equal(sockets.length, 2);
    assert.equal(s.destroyed, true);
  } finally {
    p.stop();
  }
});
test("missing confirmation reconnects instead of claiming presence is active", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { p, s, sockets } = setup();
  try {
    s.frame(1, { evt: "READY" });
    t.mock.timers.tick(10000);
    assert.equal(s.destroyed, true);
    assert.equal(p.ready, false);
    assert.match(p.detail, /Reconnect/);
    t.mock.timers.tick(15000);
    assert.equal(sockets.length, 2);
  } finally {
    p.stop();
    t.mock.timers.reset();
  }
});
