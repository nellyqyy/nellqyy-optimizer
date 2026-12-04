import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { registerHooks } from "node:module";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nellqyy-server-auth-"));
const mock = { opened: [], events: [] };
globalThis.serverAuthTest = mock;
const hook = registerHooks({
  resolve(s, c, next) {
    if (s === "electron")
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(
            `export const app={getPath:()=>${JSON.stringify(temp)},getVersion:()=>"1.4.2"};export const safeStorage={isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>"test",encryptString:s=>Buffer.from('protected:'+s),decryptString:b=>{if(!b.toString().startsWith('protected:'))throw Error('Bad storage');return b.toString().slice(10);}};export const shell={openExternal:async url=>globalThis.serverAuthTest.opened.push(url)};`,
          ),
      };
    return next(s, c);
  },
});
const { createAuth } = await import("../electron/auth.js");
hook.deregister();
const config = {
  clientId: "100000000000000001",
  guildId: "100000000000000002",
  requiredRoleId: "100000000000000006",
  redirectUri: "http://127.0.0.1:52425/callback",
  entitlement: { url: "https://license.example.test", buildId: "test" },
};
const keys = crypto.generateKeyPairSync("ed25519"),
  device = async () => ({
    deviceHash: "a".repeat(64),
    privateKey: keys.privateKey,
    publicKey: keys.publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
  });
const win = {
  isDestroyed: () => false,
  webContents: { send: (channel, data) => mock.events.push({ channel, data }) },
  show() {},
  focus() {},
};
const file = path.join(temp, ".nellqyy-optimizer", "session.bin");
let requests = [],
  mode = "allowed",
  hold;
const valid = () => ({
  allowed: true,
  session: "a".repeat(43),
  refreshToken: "b".repeat(43),
  expiresAt: Date.now() + 900000,
  refreshExpiresAt: Date.now() + 86400000,
  distributionId: "test-distribution",
  minimumVersion: "1.4.2",
  user: { id: "123456789012345678", username: "buyer" },
});
const fetcher = async (url, options) => {
  requests.push({ url, options });
  assert.ok(url.startsWith(config.entitlement.url));
  assert.equal(options.redirect, "error");
  const body = JSON.parse(options.body);
  assert.equal(body.deviceHash, "a".repeat(64));
  assert.ok(options.headers["X-Qx-Proof"]);
  if (hold) await hold;
  if (mode === "offline") throw Error("Offline");
  if (mode === "rate")
    return {
      ok: false,
      status: 429,
      json: async () => ({
        allowed: false,
        reason: "DISCORD_RATE_LIMITED",
        retryAfter: 90,
      }),
    };
  if (mode === "revoked")
    return {
      ok: false,
      status: 403,
      json: async () => ({ allowed: false, reason: "LICENSE_REVOKED" }),
    };
  return {
    ok: true,
    status: 200,
    json: async () => (url.endsWith("/logout") ? { success: true } : valid()),
  };
};
const create = () => createAuth(config, () => win, { device, fetcher });
const begin = async (auth, licenceKey) => {
  await auth.start({ licenceKey });
  const u = new URL(mock.opened.at(-1));
  return {
    state: u.searchParams.get("state"),
    accessToken: "discord-oauth-secret",
    tokenType: "Bearer",
  };
};
const post = (body, origin = "http://127.0.0.1:52425", site) =>
  fetch("http://127.0.0.1:52425/complete", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { Origin: origin } : {}),
      ...(site ? { "Sec-Fetch-Site": site } : {}),
    },
    body: JSON.stringify(body),
  });
test("Discord browser flow with backend authority and secure remembered sessions", async (t) => {
  try {
    await t.test(
      "preserves browser scopes, callback state/origin and does not expose credentials to renderer",
      async () => {
        const auth = create();
        try {
          const payload = await begin(auth, "SQ-test-key");
          const u = new URL(mock.opened.at(-1));
          assert.equal(u.origin, "https://discord.com");
          assert.equal(u.searchParams.get("response_type"), "token");
          assert.equal(
            u.searchParams.get("scope"),
            "identify guilds.members.read",
          );
          assert.equal(
            (await post({ ...payload, state: "wrong" })).status,
            400,
          );
          assert.equal(
            (await post(payload, "https://attacker.test")).status,
            403,
          );
          assert.equal(requests.length, 0);
          const page = await fetch(config.redirectUri);
          assert.match(page.headers.get("content-security-policy"), /nonce-/);
          assert.match(await page.text(), /history.replaceState/);
          assert.equal((await post(payload)).status, 200);
          assert.equal(
            JSON.parse(requests.at(-1).options.body).licenceKey,
            "SQ-test-key",
          );
          const saved = fs.readFileSync(file, "utf8");
          assert.ok(!saved.includes("discord-oauth-secret"));
          assert.ok(!saved.includes("SQ-test-key"));
          assert.ok(!JSON.stringify(mock.events).includes("refreshToken"));
        } finally {
          auth.stop();
        }
      },
    );
    await t.test(
      "saved marker must be revalidated by server; mutation always revalidates",
      async () => {
        const auth = create();
        try {
          const before = requests.length;
          assert.ok((await auth.restore()).user);
          assert.equal(requests.length, before + 1);
          assert.ok(requests.at(-1).url.endsWith("/validate"));
          await auth.assertAuthorized();
          assert.equal(requests.length, before + 2);
          mode = "revoked";
          await assert.rejects(auth.assertAuthorized(), /revoked/);
          assert.ok(!fs.existsSync(file));
        } finally {
          mode = "allowed";
          auth.stop();
        }
      },
    );
    await t.test(
      "Fetch Metadata same-origin fallback cannot override an incorrect Origin",
      async () => {
        const auth = create();
        try {
          const p = await begin(auth);
          assert.equal((await post(p, null)).status, 403);
          assert.equal((await post(p, null, "cross-site")).status, 403);
          assert.equal(
            (await post(p, "https://evil.test", "same-origin")).status,
            403,
          );
          assert.equal((await post(p, null, "same-origin")).status, 200);
        } finally {
          auth.stop();
        }
      },
    );
    await t.test(
      "service outage keeps encrypted login but pauses operations",
      async () => {
        mode = "offline";
        const auth = create();
        try {
          assert.equal((await auth.restore()).user, null);
          assert.ok(fs.existsSync(file));
          await assert.rejects(auth.assertAuthorized());
          assert.equal(auth.status().state, "retrying");
        } finally {
          mode = "allowed";
          auth.stop();
        }
      },
    );
    await t.test(
      "rate limit cooldown blocks repeated sign-in and API calls without deleting login",
      async () => {
        mode = "rate";
        const auth = create();
        try {
          assert.equal((await auth.restore()).user, null);
          assert.ok(auth.status().retryAt > Date.now() + 89000);
          const count = requests.length;
          for (let i = 0; i < 5; i++) {
            await assert.rejects(auth.start());
            await assert.rejects(auth.assertAuthorized());
          }
          assert.equal(requests.length, count);
          assert.ok(fs.existsSync(file));
        } finally {
          mode = "allowed";
          auth.stop();
        }
      },
    );
    await t.test(
      "community uses one authorized server request and honors its cooldown",
      async () => {
        const auth = create();
        try {
          await auth.restore();
          let before = requests.length;
          await auth.community({ action: "list" });
          assert.equal(requests.length, before + 1);
          assert.ok(requests.at(-1).url.endsWith("/v1/community"));
          mode = "rate";
          await assert.rejects(
            auth.community({ action: "list" }),
            /rate limited/,
          );
          before = requests.length;
          assert.ok(auth.status().retryAt > Date.now() + 89000);
          await assert.rejects(auth.community({ action: "list" }), /paused/);
          assert.equal(requests.length, before);
          assert.ok(fs.existsSync(file));
        } finally {
          mode = "allowed";
          auth.stop();
        }
      },
    );
    await t.test("expired access token refreshes server session", async () => {
      const saved = JSON.parse(fs.readFileSync(file, "utf8").slice(10));
      saved.expiresAt = 0;
      fs.writeFileSync(file, "protected:" + JSON.stringify(saved));
      const auth = create();
      try {
        assert.ok((await auth.restore()).user);
        assert.ok(requests.at(-1).url.endsWith("/refresh"));
      } finally {
        auth.stop();
      }
    });
    await t.test(
      "logout revokes server session and removes local saved state",
      async () => {
        const auth = create();
        try {
          await auth.restore();
          assert.equal((await auth.logout()).success, true);
          assert.ok(requests.at(-1).url.endsWith("/logout"));
          assert.ok(!fs.existsSync(file));
          await assert.rejects(auth.assertAuthorized());
        } finally {
          auth.stop();
        }
      },
    );
    await t.test(
      "legacy OAuth marker requires one new browser sign-in, never authorizes offline",
      async () => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(
          file,
          "protected:" +
            JSON.stringify({
              version: 2,
              accessToken: "old",
              expiresAt: Date.now() + 900000,
            }),
        );
        const auth = create();
        try {
          assert.equal((await auth.restore()).user, null);
          assert.ok(!fs.existsSync(file));
        } finally {
          auth.stop();
        }
      },
    );
    await t.test(
      "logout during pending login cannot restore session and revokes newly minted result",
      async () => {
        const auth = create();
        let release;
        hold = new Promise((r) => (release = r));
        try {
          const p = await begin(auth),
            count = requests.length,
            finishing = post(p);
          for (let i = 0; i < 100 && requests.length === count; i++)
            await new Promise((r) => setTimeout(r, 5));
          await auth.logout();
          release();
          hold = null;
          assert.equal((await finishing).status, 400);
          assert.ok(!fs.existsSync(file));
          assert.ok(requests.at(-1).url.endsWith("/logout"));
        } finally {
          release();
          hold = null;
          auth.stop();
        }
      },
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
