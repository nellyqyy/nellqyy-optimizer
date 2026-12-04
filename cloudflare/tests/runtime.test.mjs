import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { DatabaseSync } from "node:sqlite";
import { exportExisting } from "../scripts/migration.mjs";
import { hash, totp } from "../../server/security.js";
import { createEntitlementClient } from "../../electron/core/entitlement-client.js";
const origin = "https://runtime.account.workers.dev";
const proof = "ab".repeat(64);
const vars = {
  PUBLIC_ORIGIN: origin,
  DISCORD_CLIENT_ID: "100000000000000001",
  DISCORD_GUILD_ID: "100000000000000002",
  DISCORD_REQUIRED_ROLE_ID: "100000000000000004",
  ROLE_LIFETIME_MIGRATION: "true",
  DISCORD_LIFETIME_ROLE_ID: "100000000000000003",
  TOKEN_ENCRYPTION_KEY: "cd".repeat(32),
  HASH_PEPPER: "e".repeat(64),
  ADMIN_PASSWORD_VERIFIER: `scrypt-sha256$${"a".repeat(32)}$${hash(Buffer.from(proof, "hex"))}`,
  ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
};
const schema =
  fs.readFileSync(
    new URL("../migrations/0001_entitlements.sql", import.meta.url),
    "utf8",
  ) +
  "\n" +
  fs.readFileSync(
    new URL("../migrations/0002_community.sql", import.meta.url),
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
async function migrate(db) {
  await db.batch(
    schema
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => db.prepare(s)),
  );
}
test("bundled Worker executes crypto, SQL, admin and Electron protocol in workerd", async () => {
  const entry = `import {createHandler} from './src/worker.js';
 const handler=createHandler({discord:async()=>({user:{id:'123456789012345678',username:'runtime-user'},expiresAt:Date.now()+86400000,roleActive:true,lifetimeEligible:true})});
 // Miniflare's Node binding proxy rejects external Origin headers before
 // reaching workerd. Restore the test Origin inside this TEST-ONLY entry.
 export default {fetch(req,env,ctx){const h=new Headers(req.headers);if(h.has('x-test-origin')){h.set('origin',h.get('x-test-origin'));h.delete('x-test-origin');}return handler(new Request(req,{headers:h}),env,ctx);}};`;
  const bundled = await build({
    stdin: {
      contents: entry,
      resolveDir: process.cwd(),
      sourcefile: "runtime-entry.js",
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    external: ["node:*"],
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundled.outputFiles[0].text,
      compatibilityDate: "2026-10-01",
      compatibilityFlags: ["nodejs_compat"],
      bindings: vars,
      d1Databases: { DB: "runtime-db" },
    }),
  );
  try {
    const db = await mf.getD1Database("DB");
    await migrate(db);
    const worker = await mf.getWorker();
    const pair = crypto.generateKeyPairSync("ed25519");
    const client = createEntitlementClient({
      config: { entitlement: { url: origin, buildId: "runtime" } },
      version: "1.4.3",
      windowsUser: "RuntimeTest",
      device: async () => ({
        deviceHash: hash("runtime-machine"),
        privateKey: pair.privateKey,
        publicKey: pair.publicKey
          .export({ type: "spki", format: "pem" })
          .toString(),
      }),
      fetcher: (url, options) => worker.fetch(url, options),
    });
    let session = await client.login("test-provider-token");
    assert.equal(session.user.username, "runtime-user");
    session = await client.validate({ ...session, expiresAt: 0 });
    assert.equal(session.allowed, true);
    const login = await worker.fetch(origin + "/admin/api/login", {
      method: "POST",
      headers: { "x-test-origin": origin, "content-type": "application/json" },
      body: JSON.stringify({
        passwordProof: proof,
        totp: totp(vars.ADMIN_TOTP_SECRET, Date.now()),
      }),
    });
    assert.equal(login.status, 200, await login.clone().text());
    const csrf = (await login.json()).csrf,
      cookie = login.headers.get("set-cookie").split(";")[0];
    const overview = await worker.fetch(origin + "/admin/api/overview", {
      headers: { cookie },
    });
    assert.equal(overview.status, 200);
    const data = await overview.json();
    assert.equal(data.users.length, 1);
    assert.ok(!JSON.stringify(data).includes("provider_token"));
    const published = await client.request(
      "/v1/community",
      {
        action: "publish",
        description: "A reversible shadows setup.",
        hardware: "Test PC",
        config: {
          v: 1,
          game: "eldenring",
          name: "Runtime profile",
          tweaks: [],
          seasonSettings: [{ id: "ShadowQuality", value: "LOW" }],
        },
      },
      session,
    );
    assert.ok(published.id);
    const listing = await client.request(
      "/v1/community",
      { action: "list" },
      session,
    );
    assert.equal(listing.profiles[0].name, "Runtime profile");
    const publicPage = await worker.fetch(published.url);
    assert.equal(publicPage.status, 200);
    assert.match(await publicPage.text(), /Runtime profile/);
    const noAuth = await worker.fetch(origin + "/v1/community", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "publish" }),
    });
    assert.notEqual(noAuth.status, 200);
    const batch = await worker.fetch(origin + "/admin/api/batch", {
      method: "POST",
      headers: {
        cookie,
        "x-test-origin": origin,
        "content-type": "application/json",
        "x-csrf-token": csrf,
      },
      body: JSON.stringify({
        name: "Launch",
        quantity: 3,
        type: "monthly",
        deviceLimit: 2,
      }),
    });
    assert.equal(batch.status, 200, await batch.clone().text());
    assert.equal((await batch.json()).keys.length, 3);
    const revoke = await worker.fetch(origin + "/admin/api/action", {
      method: "POST",
      headers: {
        cookie,
        "x-test-origin": origin,
        "content-type": "application/json",
        "x-csrf-token": csrf,
      },
      body: JSON.stringify({
        action: "revoke",
        id: data.licences[0].licence_id,
      }),
    });
    assert.equal(revoke.status, 200);
    await assert.rejects(client.validate(session), {
      reason: "SESSION_REVOKED",
    });
  } finally {
    await mf.dispose();
  }
});
test("SQLite migration preserves key hashes, bindings and revocations without transferring sessions", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sq-migration-test-")),
    source = path.join(tmp, "old.sqlite"),
    out = path.join(tmp, "data.sql");
  const old = new DatabaseSync(source);
  old.exec(
    fs.readFileSync(
      new URL("../../server/schema.sql", import.meta.url),
      "utf8",
    ),
  );
  old
    .prepare("INSERT INTO users VALUES (?,?,?,?,?,?)")
    .run("123456789012345678", "O'Brien\nNewline", "disabled", 1, 1, 2);
  old
    .prepare("INSERT INTO licences VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(
      "licence-1",
      "monthly",
      "secret-key-hash",
      "123456789012345678",
      1,
      2,
      99999999,
      "revoked",
      2,
      "distribution-1",
    );
  old
    .prepare("INSERT INTO devices VALUES (?,?,?,?,?,?,?,?)")
    .run("licence-1", "machine-hash", "public-key", 1, 2, "ip", "ip", "1.4.2");
  old
    .prepare("INSERT INTO settings VALUES (?,?)")
    .run("minimumVersion", "1.4.2");
  old.close();
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("ok")}}',
      compatibilityDate: "2026-10-01",
      d1Databases: { DB: "migration-test" },
    }),
  );
  try {
    assert.equal(exportExisting(source, out), 4);
    const db = await mf.getD1Database("DB");
    await migrate(db);
    const sql = fs.readFileSync(out, "utf8");
    const statements = sql
      .replace(/^--.*\n/, "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    await db.batch(statements.map((s) => db.prepare(s)));
    assert.equal(
      (await db.prepare("SELECT * FROM users").first()).username,
      "O'Brien\nNewline",
    );
    const l = await db.prepare("SELECT * FROM licences").first();
    assert.equal(l.status, "revoked");
    assert.equal(l.key_hash, "secret-key-hash");
    assert.equal(l.expires_at, 99999999);
    assert.equal(
      (await db.prepare("SELECT count(*) AS n FROM devices").first()).n,
      1,
    );
    assert.equal(
      (await db.prepare("SELECT count(*) AS n FROM sessions").first()).n,
      0,
    );
  } finally {
    await mf.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
