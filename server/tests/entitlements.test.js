import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Entitlements } from "../store.js";
import {
  hash,
  totp,
  passwordHash,
  passwordOK,
  seal,
  unseal,
} from "../security.js";
export const config = {
  pepper: "a".repeat(64),
  encryptionKey: Buffer.alloc(32, 3),
  minimumVersion: "1.4.2",
  retentionDays: 90,
  roleLifetime: true,
};
function fixture(overrides = {}) {
  let time = 1800000000000,
    role = true,
    lifetime = true,
    user = "123456789012345678";
  const alerts = [];
  const s = new Entitlements(
    { ...config, ...overrides },
    {
      now: () => time,
      discord: async () => ({
        user: { id: user, username: "buyer" },
        expiresAt: time + 40 * 86400000,
        roleActive: role,
        lifetimeEligible: lifetime,
      }),
      alert: async (x) => alerts.push(x),
    },
  );
  const keys = crypto.generateKeyPairSync("ed25519"),
    publicKey = keys.publicKey
      .export({ type: "spki", format: "pem" })
      .toString();
  const base = {
    appVersion: "1.4.2",
    buildId: "release-1.4.2",
    windowsUser: "PC\\Buyer",
    deviceHash: hash("machine-1"),
    publicKey,
    discordToken: "test-discord-token",
  };
  const req = (route, body, bearer) => {
    const raw = JSON.stringify(body),
      timestamp = String(time),
      nonce = crypto.randomBytes(24).toString("base64url");
    return [
      body,
      raw,
      {
        "x-qx-time": timestamp,
        "x-qx-nonce": nonce,
        "x-qx-proof": crypto
          .sign(
            null,
            Buffer.from(`POST\n${route}\n${timestamp}\n${nonce}\n${hash(raw)}`),
            keys.privateKey,
          )
          .toString("base64url"),
        authorization: "Bearer " + bearer,
      },
      "127.0.0.1",
    ];
  };
  return {
    s,
    alerts,
    base,
    req,
    advance: (n) => (time += n),
    role: (v) => (role = v),
    lifetime: (v) => (lifetime = v),
    user: (v) => (user = v),
    login: (extra) => s.login(...req("/v1/login", { ...base, ...extra })),
    auth: (session, extra = {}, refresh = false) => {
      const route = refresh ? "/v1/refresh" : "/v1/validate";
      return s.authorize(
        route,
        ...req(
          route,
          { ...base, distributionId: session.distributionId, ...extra },
          refresh ? session.refreshToken : session.session,
        ),
        { refresh },
      );
    },
  };
}
test("lifetime, role removal and no locally asserted identity", async () => {
  const f = fixture();
  try {
    const r = await f.login({ discordId: "attacker" });
    assert.equal(r.allowed, true);
    assert.equal(r.user.id, "123456789012345678");
    assert.equal((await f.auth(r)).result.allowed, true);
    f.role(false);
    await assert.rejects(f.auth(r), { reason: "ROLE_MISSING" });
    assert.equal(
      f.s.db.prepare("SELECT revoked FROM sessions").get().revoked,
      1,
    );
  } finally {
    f.s.close();
  }
});
for (const type of ["weekly", "monthly"])
  test(
    type + " starts at activation, expires, and cannot fall back to lifetime",
    async () => {
      const f = fixture();
      try {
        f.lifetime(false);
        await assert.rejects(f.login(), { reason: "LICENSE_REQUIRED" });
        const k = f.s.createLicence(type);
        assert.equal(
          f.s.db.prepare("SELECT activated_at FROM licences").get()
            .activated_at,
          null,
        );
        const r = await f.login({ licenceKey: k.key });
        const l = f.s.db.prepare("SELECT * FROM licences").get();
        assert.equal(
          l.expires_at - l.activated_at,
          (type === "weekly" ? 7 : 30) * 86400000,
        );
        assert.ok(!JSON.stringify(l).includes(k.key));
        assert.equal((await f.auth(r)).result.allowed, true);
        f.advance((type === "weekly" ? 7 : 30) * 86400000 + 1);
        await assert.rejects(f.login({ licenceKey: k.key }), {
          reason: "LICENSE_EXPIRED",
        });
        await assert.rejects(f.login(), { reason: "LICENSE_EXPIRED" });
      } finally {
        f.s.close();
      }
    },
  );
test("first and second devices work; third blocked; reset revokes existing sessions", async () => {
  const f = fixture();
  try {
    const a = await f.login(),
      b = await f.login({ deviceHash: hash("machine-2") });
    assert.ok(b.allowed);
    await assert.rejects(f.login({ deviceHash: hash("machine-3") }), {
      reason: "DEVICE_LIMIT",
    });
    assert.equal(f.s.db.prepare("SELECT count(*) n FROM devices").get().n, 2);
    assert.equal(f.alerts[0].event, "DEVICE_LIMIT");
    const l = f.s.db.prepare("SELECT * FROM licences").get();
    f.s.adminAction({ action: "resetDevices", id: l.licence_id });
    await assert.rejects(f.auth(a), { reason: "DEVICE_MISMATCH" });
    assert.ok((await f.login({ deviceHash: hash("machine-3") })).allowed);
  } finally {
    f.s.close();
  }
});
test("revoked key, account disable, revoked session and minimum version deny", async () => {
  for (const [action, reason] of [
    ["revoke", "SESSION_REVOKED"],
    ["disableAccount", "SESSION_REVOKED"],
    ["revokeSession", "SESSION_REVOKED"],
    ["minimum", "UNSUPPORTED_VERSION"],
  ]) {
    const f = fixture();
    try {
      const r = await f.login(),
        s = f.s.db.prepare("SELECT * FROM sessions").get();
      f.s.adminAction({
        action,
        id:
          action === "disableAccount"
            ? s.discord_id
            : action === "revokeSession"
              ? s.session_id
              : s.licence_id,
        version: "1.4.3",
      });
      await assert.rejects(f.auth(r), { reason });
      if (action === "revoke")
        await assert.rejects(f.login(), { reason: "LICENSE_REVOKED" });
      if (action === "disableAccount")
        await assert.rejects(f.login(), { reason: "ACCOUNT_DISABLED" });
    } finally {
      f.s.close();
    }
  }
});
test("invalid distribution, forged signatures, wrong device and replay denied", async () => {
  const f = fixture();
  try {
    const r = await f.login();
    await assert.rejects(f.auth(r, { distributionId: crypto.randomUUID() }), {
      reason: "INVALID_DISTRIBUTION",
    });
    await assert.rejects(f.auth(r, { deviceHash: hash("copied") }), {
      reason: "DEVICE_MISMATCH",
    });
    const args = f.req(
      "/v1/validate",
      { ...f.base, distributionId: r.distributionId },
      r.session,
    );
    await f.s.authorize("/v1/validate", ...args);
    await assert.rejects(f.s.authorize("/v1/validate", ...args), {
      reason: "INVALID_SESSION",
    });
    const bad = f.req(
      "/v1/validate",
      { ...f.base, distributionId: r.distributionId },
      r.session,
    );
    bad[2]["x-qx-proof"] = "invalid";
    await assert.rejects(f.s.authorize("/v1/validate", ...bad), {
      reason: "DEVICE_MISMATCH",
    });
  } finally {
    f.s.close();
  }
});
test("short access expiry, rotating refresh and no plaintext session/provider token DB", async () => {
  const f = fixture();
  try {
    const r = await f.login(),
      row = f.s.db.prepare("SELECT * FROM sessions").get();
    assert.ok(!JSON.stringify(row).includes(r.session));
    assert.ok(!JSON.stringify(row).includes(f.base.discordToken));
    f.advance(16 * 60000);
    await assert.rejects(f.auth(r), { reason: "SESSION_EXPIRED" });
    const next = (await f.auth(r, {}, true)).result;
    await assert.rejects(f.auth(r, {}, true), { reason: "INVALID_SESSION" });
    assert.ok((await f.auth(next)).result.allowed);
  } finally {
    f.s.close();
  }
});
test("paid key cannot be rebound to another Discord user; version checked numerically", async () => {
  const f = fixture();
  try {
    const key = f.s.createLicence("weekly");
    await f.login({ licenceKey: key.key });
    f.user("223456789012345678");
    await assert.rejects(f.login({ licenceKey: key.key }), {
      reason: "LICENSE_REVOKED",
    });
    await assert.rejects(f.login({ appVersion: "1.4.1" }), {
      reason: "UNSUPPORTED_VERSION",
    });
    assert.ok((await f.login({ appVersion: "1.10.0" })).allowed);
  } finally {
    f.s.close();
  }
});
test("admin revocation during Discord check cannot race authorization", async () => {
  const f = fixture();
  try {
    const r = await f.login();
    let release;
    f.s.discord = () => new Promise((resolve) => (release = resolve));
    const result = f.auth(r);
    f.s.revokeUser(r.user.id);
    release({ user: r.user, roleActive: true });
    await assert.rejects(result, { reason: "SESSION_REVOKED" });
  } finally {
    f.s.close();
  }
});
test("rate limits, licence extension, flags and retention", async () => {
  const f = fixture();
  try {
    f.s.limit("test", 1, 1000);
    assert.throws(() => f.s.limit("test", 1, 1000), { reason: "RATE_LIMITED" });
    f.advance(1001);
    f.s.limit("test", 1, 1000);
    const k = f.s.createLicence("weekly");
    await f.login({ licenceKey: k.key });
    const before = f.s.db
      .prepare("SELECT expires_at FROM licences")
      .get().expires_at;
    f.s.adminAction({ action: "extend", id: k.licenceId, days: 3 });
    assert.equal(
      f.s.db.prepare("SELECT expires_at FROM licences").get().expires_at,
      before + 3 * 86400000,
    );
    f.s.flag("TEST", { discord_id: "123456789012345678" });
    const flag = f.s.db.prepare("SELECT id FROM flags").get();
    f.s.adminAction({ action: "resolveFlag", id: String(flag.id) });
    f.advance(100 * 86400000);
    f.s.prune();
    assert.equal(f.s.db.prepare("SELECT count(*) n FROM audit").get().n, 0);
  } finally {
    f.s.close();
  }
});
test("password/TOTP/encryption primitives", () => {
  const p = passwordHash("strong-test-password");
  assert.ok(passwordOK("strong-test-password", p));
  assert.ok(!passwordOK("wrong", p));
  assert.equal(totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59000), "287082");
  assert.equal(
    unseal(config.encryptionKey, seal(config.encryptionKey, "token")),
    "token",
  );
});

test("role-only access needs no key and cannot become a paid entitlement", async () => {
  const f = fixture({
    requireLicence: false,
    requireDiscordRole: true,
    roleLifetime: false,
  });
  try {
    const role = await f.login();
    assert.equal(role.licence.source, "role-only");
    assert.equal((await f.auth(role)).result.allowed, true);
    f.role(false);
    await assert.rejects(f.auth(role), { reason: "ROLE_MISSING" });
    f.role(true);
    f.s.config.requireLicence = true;
    await assert.rejects(f.login(), { reason: "LICENSE_REQUIRED" });
    const key = f.s.createLicence("lifetime");
    const paid = await f.login({ licenceKey: key.key });
    assert.equal(paid.licence.source, "issued-licence");
    assert.equal(
      f.s.db.prepare("SELECT count(*) AS n FROM licences").get().n,
      2,
    );
    f.s.config.requireLicence = false;
    await assert.rejects(f.auth(paid), { reason: "LICENSE_REQUIRED" });
    assert.equal((await f.login()).licence.source, "role-only");
  } finally {
    f.s.close();
  }
});

test("licence-only mode permits an account without the guild role, but requires a key", async () => {
  const f = fixture({
    requireLicence: true,
    requireDiscordRole: false,
    roleLifetime: false,
  });
  try {
    f.role(false);
    await assert.rejects(f.login(), { reason: "LICENSE_REQUIRED" });
    const key = f.s.createLicence("weekly");
    const paid = await f.login({ licenceKey: key.key });
    assert.equal((await f.auth(paid)).result.allowed, true);
  } finally {
    f.s.close();
  }
});
