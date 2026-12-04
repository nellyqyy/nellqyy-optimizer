import net from "node:net";
import crypto from "node:crypto";
import path from "node:path";
export const PRODUCT_NAME = "Silent x Qxck's Optimizer";
export function ipcPath(index, platform = process.platform, env = process.env) {
  return platform === "win32"
    ? `\\\\?\\pipe\\discord-ipc-${index}`
    : path.join(
        env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || "/tmp",
        `discord-ipc-${index}`,
      );
}
export function rpcFrame(op, value) {
  const data = Buffer.isBuffer(value)
    ? value
    : Buffer.from(JSON.stringify(value));
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(data.length, 4);
  return Buffer.concat([header, data]);
}
export class Presence {
  constructor(
    clientId,
    asset = "qxck_logo",
    {
      connect = (endpoint) => net.createConnection(endpoint),
      endpoint = ipcPath,
      retryMs = 15000,
    } = {},
  ) {
    Object.assign(this, {
      clientId,
      asset,
      connectSocket: connect,
      endpoint,
      retryMs,
      state: "Optimizing systems",
      started: Math.floor(Date.now() / 1000),
      status: "Waiting for Discord",
      detail: "",
      stopped: true,
      ready: false,
      withoutAsset: false,
      lastSent: 0,
    });
  }
  info() {
    return {
      status: this.status,
      detail: this.detail,
      applicationId: this.clientId,
      asset: this.asset,
      connected: this.ready,
    };
  }
  start() {
    if (!this.stopped) return;
    if (!/^\d{16,22}$/.test(this.clientId)) {
      this.status = "Application ID not configured";
      return;
    }
    this.stopped = false;
    this.connect(0);
  }
  reconnect() {
    this.stop();
    this.withoutAsset = false;
    this.lastSent = 0;
    this.start();
  }
  connect(index) {
    if (this.stopped) return;
    if (index > 9) {
      this.status = "Discord desktop not connected";
      this.detail =
        "Open Discord desktop and enable activity sharing. Browser Discord cannot display local Rich Presence.";
      this.retry = setTimeout(() => this.connect(0), this.retryMs);
      this.retry.unref?.();
      return;
    }
    this.status = "Connecting to Discord";
    this.ready = false;
    const socket = this.connectSocket(this.endpoint(index));
    this.socket = socket;
    let ready = false,
      buffer = Buffer.alloc(0);
    const handshake = setTimeout(() => socket.destroy(), 4000);
    handshake.unref?.();
    socket.on("connect", () =>
      socket.write(rpcFrame(0, { v: 1, client_id: this.clientId })),
    );
    socket.on("data", (chunk) => {
      if (this.socket !== socket || this.stopped) return;
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const op = buffer.readInt32LE(0),
          len = buffer.readInt32LE(4);
        if (len < 0 || len > 1024 * 1024) {
          this.detail = "Discord sent an invalid RPC frame.";
          socket.destroy();
          return;
        }
        if (buffer.length < len + 8) return;
        const body = buffer.subarray(8, len + 8);
        buffer = buffer.subarray(len + 8);
        if (op === 3) {
          socket.write(rpcFrame(4, body));
          continue;
        }
        if (op === 4) continue;
        if (op === 2) {
          this.detail = "Discord closed the RPC connection.";
          socket.destroy();
          return;
        }
        let data;
        try {
          data = JSON.parse(body.toString());
        } catch {
          socket.destroy();
          return;
        }
        if (data.evt === "READY") {
          ready = true;
          this.ready = true;
          this.withoutAsset = false;
          clearTimeout(handshake);
          this.status = "Publishing activity";
          this.update(true);
        } else if (data.nonce === this.pendingNonce && data.evt === "ERROR") {
          clearTimeout(this.ackTimer);
          this.pendingNonce = null;
          const message = data.data?.message || "Discord rejected the activity";
          this.detail = message;
          if (!this.withoutAsset && /asset|image/i.test(message)) {
            this.withoutAsset = true;
            this.update(true);
          } else this.status = "Activity rejected — check setup";
        } else if (
          data.nonce === this.pendingNonce &&
          data.cmd === "SET_ACTIVITY"
        ) {
          clearTimeout(this.ackTimer);
          this.pendingNonce = null;
          this.status = this.withoutAsset
            ? "Activity sent without logo"
            : "Activity sent to Discord";
          this.detail = this.withoutAsset
            ? `Upload the ${this.asset} Rich Presence asset in the Discord Developer Portal, then reconnect.`
            : "If hidden, enable Discord activity sharing. Discord chooses the activity title from your application name.";
        }
      }
    });
    socket.on("error", (e) => {
      this.detail = `${e.code || "IPC error"}: ${e.message}`;
      socket.destroy();
    });
    socket.on("close", () => {
      clearTimeout(handshake);
      if (this.socket !== socket) return;
      this.socket = null;
      this.ready = false;
      clearTimeout(this.ackTimer);
      this.pendingNonce = null;
      if (this.stopped) return;
      if (ready) {
        this.status = "Reconnecting to Discord";
        this.retry = setTimeout(() => this.connect(0), this.retryMs);
        this.retry.unref?.();
      } else this.connect(index + 1);
    });
  }
  send(op, value) {
    if (this.socket && !this.socket.destroyed)
      this.socket.write(rpcFrame(op, value));
  }
  set(state) {
    this.state = state;
    clearTimeout(this.updateTimer);
    this.updateTimer = setTimeout(
      () => this.update(),
      Math.max(1000, 15000 - (Date.now() - this.lastSent)),
    );
    this.updateTimer.unref?.();
  }
  update(force = false) {
    if (!this.ready || this.stopped || (!force && this.pendingNonce)) return;
    clearTimeout(this.ackTimer);
    this.lastSent = Date.now();
    this.pendingNonce = crypto.randomUUID();
    const activity = {
      type: 0,
      details: "Optimizing systems",
      state: this.state,
      timestamps: { start: this.started },
      instance: false,
    };
    if (this.asset && !this.withoutAsset)
      activity.assets = { large_image: this.asset, large_text: PRODUCT_NAME };
    this.send(1, {
      cmd: "SET_ACTIVITY",
      args: { pid: process.pid, activity },
      nonce: this.pendingNonce,
    });
    this.ackTimer = setTimeout(() => {
      this.status = "Discord did not confirm activity";
      this.detail =
        "Reconnect and check Discord activity sharing and the application ID.";
      this.socket?.destroy();
    }, 10000);
    this.ackTimer.unref?.();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearTimeout(this.updateTimer);
    clearTimeout(this.ackTimer);
    if (this.ready)
      this.send(1, {
        cmd: "SET_ACTIVITY",
        args: { pid: process.pid, activity: null },
        nonce: crypto.randomUUID(),
      });
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    socket?.destroy();
    this.status = "Activity disabled";
  }
}
