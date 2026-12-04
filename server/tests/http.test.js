import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../http.js";
import { passwordHash, totp } from "../security.js";
const cfg = {
  origin: "https://licensing.example.test",
  database: ":memory:",
  pepper: "a".repeat(64),
  encryptionKey: Buffer.alloc(32, 3),
  minimumVersion: "1.4.2",
  retentionDays: 90,
  roleLifetime: false,
  passwordHash: passwordHash("a-long-test-password"),
  totpSecret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
};
test("admin requires password plus TOTP, secure cookie, server authorization and CSRF; responses omit secrets", async () => {
  const { server, service } = createServer(cfg, { allowTestHttp: true });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie, csrf;
  const call = (route, body, extra = {}) =>
    fetch(base + route, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body
          ? { "Content-Type": "application/json", Origin: cfg.origin }
          : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...extra,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  try {
    assert.equal((await call("/admin/api/overview")).status, 401);
    assert.equal(
      (
        await call("/admin/api/login", {
          password: "wrong",
          totp: totp(cfg.totpSecret, Date.now()),
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await call("/admin/api/login", {
          password: "a-long-test-password",
          totp: "000000",
        })
      ).status,
      401,
    );
    const login = await call("/admin/api/login", {
      password: "a-long-test-password",
      totp: totp(cfg.totpSecret, Date.now()),
    });
    assert.equal(login.status, 200);
    const set = login.headers.get("set-cookie");
    assert.match(set, /Secure; HttpOnly; SameSite=Strict/);
    cookie = set.split(";")[0];
    csrf = (await login.json()).csrf;
    assert.equal(
      (await call("/admin/api/action", { action: "create", type: "weekly" }))
        .status,
      403,
    );
    const issued = await call(
      "/admin/api/action",
      { action: "create", type: "weekly" },
      { "X-CSRF-Token": csrf },
    );
    assert.equal(issued.status, 200);
    const key = (await issued.json()).key;
    const data = await (await call("/admin/api/overview")).json();
    assert.ok(!JSON.stringify(data).includes(key));
    assert.ok(!JSON.stringify(data).includes("key_hash"));
    assert.equal(data.licences.length, 1);
    assert.equal(
      (
        await call(
          "/admin/api/action",
          { action: "create", type: "weekly" },
          { Origin: "https://attacker.test", "X-CSRF-Token": csrf },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call("/admin/api/login", {
          password: "a-long-test-password",
          totp: totp(cfg.totpSecret, Date.now()),
        })
      ).status,
      401,
    );
    assert.equal(
      (await call("/admin/api/logout", {}, { "X-CSRF-Token": csrf })).status,
      200,
    );
    assert.equal((await call("/admin/api/overview")).status, 401);
  } finally {
    await new Promise((r) => server.close(r));
    service.close();
  }
});
test("HTTP and untrusted proxy headers cannot grant HTTPS status", async () => {
  const { server, service } = createServer(cfg);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/health`, {
      headers: { "X-Forwarded-Proto": "https", "X-Real-IP": "spoofed" },
    });
    assert.equal(r.status, 400);
  } finally {
    await new Promise((r) => server.close(r));
    service.close();
  }
});
