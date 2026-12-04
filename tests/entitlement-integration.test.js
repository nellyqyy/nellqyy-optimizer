import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createServer } from "../server/http.js";
import { createEntitlementClient } from "../electron/core/entitlement-client.js";
import { hash, passwordHash } from "../server/security.js";
test("desktop protocol authenticates, rotates and revokes against the real HTTP API; feedback never enables mentions", async () => {
  let role = true;
  const delivered = [];
  const config = {
    origin: "https://licensing.example.test",
    database: ":memory:",
    pepper: "c".repeat(64),
    encryptionKey: Buffer.alloc(32, 5),
    minimumVersion: "1.4.2",
    retentionDays: 90,
    roleLifetime: true,
    feedbackWebhook: "https://discord.com/api/webhooks/123/test",
    passwordHash: passwordHash("an-admin-test-password"),
    totpSecret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  };
  const { server, service } = createServer(config, {
    allowTestHttp: true,
    discord: async () => ({
      user: { id: "123456789012345678", username: "buyer" },
      roleActive: role,
      lifetimeEligible: true,
      expiresAt: Date.now() + 86400000,
    }),
    webhook: async (url, body) => delivered.push(body),
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const pair = crypto.generateKeyPairSync("ed25519");
  const client = createEntitlementClient({
    config: { entitlement: { url: config.origin, buildId: "test" } },
    version: "1.4.2",
    windowsUser: "WindowsTestUser",
    device: async () => ({
      deviceHash: hash("machine"),
      privateKey: pair.privateKey,
      publicKey: pair.publicKey
        .export({ type: "spki", format: "pem" })
        .toString(),
    }),
    fetcher: (url, options) =>
      fetch(
        url.replace(config.origin, `http://127.0.0.1:${server.address().port}`),
        options,
      ),
  });
  try {
    let session = await client.login("test-oauth-token");
    assert.equal(session.version, 3);
    assert.equal((await client.validate(session)).user.username, "buyer");
    assert.equal(
      (
        await client.feedback(session, {
          category: "Bug",
          game: "App",
          message: "@everyone A test report\nwith new lines.",
        })
      ).success,
      true,
    );
    assert.deepEqual(delivered[0].allowed_mentions, { parse: [] });
    assert.equal(delivered.length, 1);
    assert.ok(!JSON.stringify(delivered).includes("WindowsTestUser"));
    session = await client.validate({ ...session, expiresAt: 0 });
    await client.logout(session);
    await assert.rejects(client.validate(session), {
      reason: "SESSION_REVOKED",
    });
    session = await client.login("test-oauth-token");
    role = false;
    await assert.rejects(client.validate(session), { reason: "ROLE_MISSING" });
  } finally {
    await new Promise((r) => server.close(r));
    service.close();
  }
});
