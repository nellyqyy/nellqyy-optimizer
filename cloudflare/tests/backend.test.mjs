import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { Entitlements } from "../src/store.js";
import { createHandler } from "../src/worker.js";
import { loadConfig } from "../src/config.js";
import { hash, totp, unseal } from "../../server/security.js";
import { createEntitlementClient } from "../../electron/core/entitlement-client.js";
const password = "long-test-password-42",
  salt = "a".repeat(32);
const proof = crypto
  .scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  })
  .toString("hex");
const env = {
  PUBLIC_ORIGIN: "https://test.account.workers.dev",
  DISCORD_CLIENT_ID: "100000000000000001",
  DISCORD_GUILD_ID: "100000000000000002",
  DISCORD_REQUIRED_ROLE_ID: "100000000000000004",
  ROLE_LIFETIME_MIGRATION: "true",
  DISCORD_LIFETIME_ROLE_ID: "100000000000000003",
  TOKEN_ENCRYPTION_KEY: "cd".repeat(32),
  HASH_PEPPER: "e".repeat(64),
  ADMIN_PASSWORD_VERIFIER: `scrypt-sha256$${salt}$${hash(Buffer.from(proof, "hex"))}`,
  ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  FEEDBACK_WEBHOOK_URL: "https://discord.com/api/webhooks/123/test",
};
let mf, db;
before(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "test",
          modules: true,
          script: 'export default {fetch(){return new Response("ok")}}',
          compatibilityDate: "2026-10-01",
          d1Databases: { DB: "test-db" },
        },
      ],
    }),
  );
  db = await mf.getD1Database("DB");
  const schema =
    fs.readFileSync(
      new URL("../migrations/0001_entitlements.sql", import.meta.url),
      "utf8",
    ) +
    "\n" +
    fs.readFileSync(
      new URL("../migrations/0003_community_role_cache.sql", import.meta.url),
      "utf8",
    ) +
    "\n" +
    fs.readFileSync(
      new URL("../migrations/0004_access_modes.sql", import.meta.url),
      "utf8",
    );
  await db.batch(
    schema
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => db.prepare(s)),
  );
});
after(async () => {
  await mf?.dispose();
});
beforeEach(async () => {
  await db.batch(
    [
      "sessions",
      "devices",
      "licences",
      "users",
      "audit",
      "flags",
      "nonces",
      "limits",
      "admin_sessions",
      "settings",
      "assertions",
    ].map((t) => db.prepare(`DELETE FROM ${t}`)),
  );
});
function fixture() {
  let time = Date.now(),
    role = true,
    lifetime = true,
    user = "123456789012345678",
    hook = async () => {};
  const delivered = [];
  const config = loadConfig(env),
    options = {
      now: () => time,
      discord: async () => {
        await hook();
        return {
          user: {
            id: user,
            username: "buyer",
            displayName: "Buyer Display",
            avatar:
              "https://cdn.discordapp.com/avatars/123456789012345678/0123456789abcdef0123456789abcdef.png",
          },
          expiresAt: time + 40 * 86400000,
          roleActive: role,
          lifetimeEligible: lifetime,
        };
      },
      webhook: async (_url, b) => delivered.push(b),
    };
  const service = new Entitlements(config, db, options),
    handler = createHandler(options),
    pair = crypto.generateKeyPairSync("ed25519");
  const base = {
    appVersion: "1.4.3",
    buildId: "test-1.4.3",
    windowsUser: "PC\\Buyer",
    deviceHash: hash("machine"),
    publicKey: pair.publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
    discordToken: "fake-oauth-token",
  };
  function signed(route, extra = {}, bearer) {
    const body = { ...base, ...extra },
      raw = JSON.stringify(body),
      ts = String(time),
      nonce = crypto.randomBytes(24).toString("base64url");
    const headers = {
      "x-qx-time": ts,
      "x-qx-nonce": nonce,
      "x-qx-proof": crypto
        .sign(
          null,
          Buffer.from(`POST\n${route}\n${ts}\n${nonce}\n${hash(raw)}`),
          pair.privateKey,
        )
        .toString("base64url"),
      ...(bearer ? { authorization: "Bearer " + bearer } : {}),
    };
    return { body, raw, headers };
  }
  async function login(extra = {}) {
    const r = signed("/v1/login", extra);
    return service.login(r.body, r.raw, r.headers, "127.0.0.1");
  }
  async function auth(s, extra = {}, refresh = false) {
    const route = refresh ? "/v1/refresh" : "/v1/validate",
      r = signed(
        route,
        { distributionId: s.distributionId, ...extra },
        refresh ? s.refreshToken : s.session,
      );
    return service.authorize(route, r.body, r.raw, r.headers, "127.0.0.1", {
      refresh,
    });
  }
  async function http(route, body, headers = {}) {
    return handler(
      new Request(env.PUBLIC_ORIGIN + route, {
        method: body ? "POST" : "GET",
        headers: {
          "cf-connecting-ip": "127.0.0.1",
          ...(body ? { "content-type": "application/json" } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      { ...env, DB: db, ASSETS: { fetch: async () => new Response("asset") } },
    );
  }
  return {
    service,
    config,
    options,
    handler,
    base,
    pair,
    signed,
    login,
    auth,
    http,
    delivered,
    advance: (n) => (time += n),
    time: () => time,
    role: (v) => (role = v),
    lifetime: (v) => (lifetime = v),
    user: (v) => (user = v),
    hook: (v) => (hook = v),
  };
}
test("browser scrypt matches existing admin password", async () => {
  const b = await scryptAsync(
    new TextEncoder().encode(password),
    new TextEncoder().encode(salt),
    { N: 32768, r: 8, p: 1, dkLen: 64, maxmem: 64 * 1024 * 1024 },
  );
  assert.equal(Buffer.from(b).toString("hex"), proof);
});
test("lifetime, encrypted provider token and role revocation", async () => {
  const f = fixture(),
    s = await f.login();
  assert.equal(s.allowed, true);
  const stored = await db.prepare("SELECT * FROM sessions").first();
  assert.notEqual(stored.provider_token, f.base.discordToken);
  assert.equal(
    unseal(f.config.encryptionKey, stored.provider_token),
    f.base.discordToken,
  );
  assert.equal((await f.auth(s)).result.allowed, true);
  f.role(false);
  await assert.rejects(f.auth(s), { reason: "ROLE_MISSING" });
  assert.equal(
    (await db.prepare("SELECT revoked FROM sessions").first()).revoked,
    1,
  );
});
for (const [type, days] of [
  ["weekly", 7],
  ["monthly", 30],
])
  test(`${type}: activation, binding, expiry, no lifetime fallback`, async () => {
    const f = fixture();
    f.lifetime(false);
    const k = await f.service.createLicence(type);
    const s = await f.login({ licenceKey: k.key });
    const l = await db.prepare("SELECT * FROM licences").first();
    assert.equal(l.expires_at - l.activated_at, days * 86400000);
    f.user("223456789012345678");
    await assert.rejects(f.login({ licenceKey: k.key }), {
      reason: "LICENSE_REVOKED",
    });
    f.user("123456789012345678");
    f.advance((days + 1) * 86400000);
    f.lifetime(true);
    await assert.rejects(f.auth(s), { reason: "SESSION_EXPIRED" });
    await assert.rejects(f.login(), { reason: "LICENSE_EXPIRED" });
  });
test("invalid key and missing licence fail closed", async () => {
  const f = fixture();
  f.lifetime(false);
  await assert.rejects(f.login(), { reason: "LICENSE_REQUIRED" });
  await assert.rejects(f.login({ licenceKey: "SQ-invalid" }), {
    reason: "LICENSE_INVALID",
  });
});
test("simultaneous claims cannot bind one licence to two accounts", async () => {
  const a = fixture(),
    b = fixture();
  a.lifetime(false);
  b.lifetime(false);
  b.user("223456789012345678");
  const k = await a.service.createLicence("weekly");
  const r = await Promise.allSettled([
    a.login({ licenceKey: k.key }),
    b.login({ licenceKey: k.key }),
  ]);
  assert.equal(r.filter((v) => v.status === "fulfilled").length, 1);
  assert.equal(
    (
      await db
        .prepare(
          "SELECT count(DISTINCT discord_id) AS n FROM sessions WHERE revoked=0",
        )
        .first()
    ).n,
    1,
  );
});
test("concurrent device registration enforces limit", async () => {
  const a = fixture(),
    b = fixture();
  a.lifetime(false);
  b.lifetime(false);
  const k = await a.service.createLicence("monthly", null, 1);
  const r = await Promise.allSettled([
    a.login({ licenceKey: k.key, deviceHash: hash("pc-one") }),
    b.login({ licenceKey: k.key, deviceHash: hash("pc-two") }),
  ]);
  assert.equal(r.filter((v) => v.status === "fulfilled").length, 1);
  assert.equal(
    (await db.prepare("SELECT count(*) AS n FROM devices").first()).n,
    1,
  );
});
test("changed signing key for existing device rejected", async () => {
  const a = fixture(),
    b = fixture();
  await a.login();
  await assert.rejects(b.login(), { reason: "DEVICE_MISMATCH" });
});
test("request replay and tampered payload rejected", async () => {
  const f = fixture(),
    r = f.signed("/v1/login");
  await f.service.login(r.body, r.raw, r.headers, "127.0.0.1");
  await assert.rejects(f.service.login(r.body, r.raw, r.headers, "127.0.0.1"), {
    reason: "INVALID_SESSION",
  });
  const bad = f.signed("/v1/login");
  await assert.rejects(
    f.service.login(bad.body, bad.raw + " ", bad.headers, "127.0.0.1"),
    { reason: "DEVICE_MISMATCH" },
  );
});
test("refresh rotation has one winner; old credentials fail", async () => {
  const f = fixture(),
    s = await f.login();
  const r = await Promise.allSettled([
    f.auth(s, {}, true),
    f.auth(s, {}, true),
  ]);
  assert.equal(r.filter((v) => v.status === "fulfilled").length, 1);
  await assert.rejects(f.auth(s), { reason: "INVALID_SESSION" });
});
test("revocation during Discord request blocks access", async () => {
  const f = fixture(),
    s = await f.login(),
    l = await db.prepare("SELECT licence_id FROM licences").first();
  f.hook(() => f.service.adminAction({ action: "revoke", id: l.licence_id }));
  await assert.rejects(f.auth(s), { reason: "SESSION_REVOKED" });
});
test("device reset revokes sessions and permits new binding", async () => {
  const f = fixture(),
    s = await f.login(),
    l = await db.prepare("SELECT licence_id FROM licences").first();
  await f.service.adminAction({ action: "resetDevices", id: l.licence_id });
  await assert.rejects(f.auth(s), { reason: "DEVICE_MISMATCH" });
  assert.equal((await f.login()).allowed, true);
});
test("disabled accounts and minimum version enforced", async () => {
  const f = fixture();
  await f.login();
  await f.service.adminAction({
    action: "disableAccount",
    id: "123456789012345678",
  });
  await assert.rejects(f.login(), { reason: "ACCOUNT_DISABLED" });
  await f.service.adminAction({
    action: "enableAccount",
    id: "123456789012345678",
  });
  await f.service.adminAction({ action: "minimum", version: "2.0.0" });
  await assert.rejects(f.login(), { reason: "UNSUPPORTED_VERSION" });
});
test("rate limits atomic across Worker instances", async () => {
  const f = fixture(),
    g = fixture();
  const r = await Promise.allSettled(
    Array.from({ length: 8 }, (_, i) =>
      (i % 2 ? f : g).service.limit("test", 3, 60000),
    ),
  );
  assert.equal(r.filter((v) => v.status === "fulfilled").length, 3);
});
test("admin password/TOTP, OTP replay, CSRF and logout", async () => {
  const f = fixture();
  assert.equal((await f.http("/admin/api/overview")).status, 401);
  assert.equal(
    (
      await f.http("/admin/api/login", {
        passwordProof: proof,
        totp: totp(env.ADMIN_TOTP_SECRET, f.time()),
      })
    ).status,
    403,
  );
  const headers = { origin: env.PUBLIC_ORIGIN },
    body = {
      passwordProof: proof,
      totp: totp(env.ADMIN_TOTP_SECRET, f.time()),
    };
  const r = await f.http("/admin/api/login", body, headers);
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0],
    csrf = (await r.json()).csrf;
  assert.match(
    r.headers.get("set-cookie"),
    /Secure; HttpOnly; SameSite=Strict/,
  );
  assert.equal((await f.http("/admin/api/login", body, headers)).status, 401);
  assert.equal(
    (
      await f.http(
        "/admin/api/action",
        { action: "create", type: "weekly" },
        { ...headers, cookie },
      )
    ).status,
    403,
  );
  const created = await f.http(
    "/admin/api/action",
    { action: "create", type: "weekly" },
    { ...headers, cookie, "x-csrf-token": csrf },
  );
  assert.match((await created.json()).key, /^SQ-/);
  assert.equal(
    (
      await f.http(
        "/admin/api/logout",
        {},
        { ...headers, cookie, "x-csrf-token": csrf },
      )
    ).status,
    200,
  );
  assert.equal(
    (await f.http("/admin/api/overview", null, { cookie })).status,
    401,
  );
});
test("wrong admin credentials rejected; verifier stays private", async () => {
  const f = fixture(),
    headers = { origin: env.PUBLIC_ORIGIN };
  for (const body of [
    {
      passwordProof: "0".repeat(128),
      totp: totp(env.ADMIN_TOTP_SECRET, f.time()),
    },
    { passwordProof: proof, totp: "bad" },
  ])
    assert.equal((await f.http("/admin/api/login", body, headers)).status, 401);
  assert.deepEqual(await (await f.http("/admin/api/challenge")).json(), {
    salt,
  });
});
test("host/origin spoofing, malformed and oversized bodies rejected", async () => {
  const f = fixture();
  const call = (url, init = {}) =>
    f.handler(new Request(url, init), { ...env, DB: db });
  assert.equal(
    (await call("http://test.account.workers.dev/health")).status,
    400,
  );
  assert.equal((await call("https://evil.test/health")).status, 400);
  assert.equal(
    (await f.http("/v1/login", {}, { origin: "https://evil.test" })).status,
    403,
  );
  assert.equal(
    (await f.http("/v1/login", { x: "x".repeat(17000) })).status,
    413,
  );
  const r = await call(env.PUBLIC_ORIGIN + "/v1/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{bad",
  });
  assert.equal(r.status, 400);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.ok(!r.headers.has("access-control-allow-origin"));
});
test("actual Electron client login, validate, feedback, refresh and logout", async () => {
  const f = fixture();
  const client = createEntitlementClient({
    config: { entitlement: { url: env.PUBLIC_ORIGIN, buildId: "test" } },
    version: "1.4.3",
    windowsUser: "WindowsTestUser",
    device: async () => ({
      deviceHash: f.base.deviceHash,
      privateKey: f.pair.privateKey,
      publicKey: f.base.publicKey,
    }),
    fetcher: (url, options) =>
      f.handler(
        new Request(url, {
          ...options,
          headers: { ...options.headers, "cf-connecting-ip": "127.0.0.1" },
        }),
        { ...env, DB: db },
      ),
  });
  let s = await client.login("fake-oauth");
  assert.equal(s.version, 3);
  assert.equal((await client.validate(s)).user.username, "buyer");
  await client.feedback(s, {
    category: "Bug",
    game: "App",
    message: "@everyone testing a report",
  });
  assert.deepEqual(f.delivered[0].allowed_mentions, { parse: [] });
  s = await client.validate({ ...s, expiresAt: 0 });
  await client.logout(s);
  await assert.rejects(client.validate(s), { reason: "SESSION_REVOKED" });
});
test("retention cleanup preserves licences and devices", async () => {
  const f = fixture();
  await f.login();
  await f.service.run("INSERT INTO nonces VALUES (?,?)", "expired", 0);
  await f.service.run("INSERT INTO audit(at,event) VALUES (?,?)", 0, "OLD");
  await f.service.prune();
  assert.equal(
    await f.service.one("SELECT * FROM nonces WHERE id='expired'"),
    null,
  );
  assert.equal(
    await f.service.one("SELECT * FROM audit WHERE event='OLD'"),
    null,
  );
  assert.equal(
    (await f.service.one("SELECT count(*) AS n FROM licences")).n,
    1,
  );
  assert.equal((await f.service.one("SELECT count(*) AS n FROM devices")).n, 1);
});
test("account metadata uses the activated licence and excludes private keys and tokens", async () => {
  const f = fixture();
  f.lifetime(false);
  const issued = await f.service.createLicence("weekly");
  const s = await f.login({ licenceKey: issued.key });
  assert.equal(s.licence.type, "weekly");
  assert.equal(s.licence.source, "issued-licence");
  assert.equal(s.licence.expiresAt, f.time() + 7 * 86400000);
  assert.doesNotMatch(JSON.stringify(s.licence), /key_hash|SQ-|discordToken/);
  const verified = (await f.auth(s)).result;
  assert.deepEqual(verified.licence, s.licence);
  assert.deepEqual(verified.user, s.user);
});
test("community caches successful Discord checks for 60s but immediately enforces server revocation", async () => {
  const f = fixture(),
    s = await f.login();
  let calls = 0;
  f.hook(async () => {
    calls++;
  });
  const community = () => {
    const route = "/v1/community",
      r = f.signed(route, { distributionId: s.distributionId }, s.session);
    return f.service.authorize(route, r.body, r.raw, r.headers, "127.0.0.1");
  };
  await community();
  await community();
  assert.equal(calls, 1);
  f.advance(59999);
  await community();
  assert.equal(calls, 1);
  f.advance(1);
  await community();
  assert.equal(calls, 2);
  await db.prepare("UPDATE licences SET status='revoked'").run();
  await assert.rejects(community(), { reason: "LICENSE_REVOKED" });
  assert.equal(calls, 2);
});
test("expired community role cache fails closed on role removal", async () => {
  const f = fixture(),
    s = await f.login();
  const community = () => {
    const route = "/v1/community",
      r = f.signed(route, { distributionId: s.distributionId }, s.session);
    return f.service.authorize(route, r.body, r.raw, r.headers, "127.0.0.1");
  };
  await community();
  f.role(false);
  f.advance(60000);
  await assert.rejects(community(), { reason: "ROLE_MISSING" });
});
