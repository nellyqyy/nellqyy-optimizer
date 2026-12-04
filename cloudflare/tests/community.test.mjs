import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { Entitlements } from "../src/store.js";
import {
  communityRequest,
  createKeyBatch,
  bulkLicences,
  publicProfile,
} from "../src/community.js";
const config = {
  pepper: "x".repeat(64),
  minimumVersion: "1.4.2",
  retentionDays: 90,
  origin: "https://test.workers.dev",
};
test("community publishes immutable validated snapshots, isolates owners, saves, reports and hides profiles", async () => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("ok")}}',
      compatibilityDate: "2026-10-01",
      d1Databases: { DB: "community" },
    }),
  );
  try {
    const db = await mf.getD1Database("DB");
    for (const file of ["0001_entitlements.sql", "0002_community.sql"])
      await db.batch(
        fs
          .readFileSync(
            new URL("../migrations/" + file, import.meta.url),
            "utf8",
          )
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => db.prepare(s)),
      );
    const s = new Entitlements(config, db),
      a = { context: { discord_id: "123456789012345678" } },
      b = { context: { discord_id: "223456789012345678" } };
    await s.run(
      "INSERT INTO users(discord_id,username,first_seen,last_seen) VALUES (?,?,?,?)",
      a.context.discord_id,
      "<script>author</script>",
      1,
      1,
    );
    const cfg = {
      v: 1,
      game: "tarkov",
      name: "Raid setup",
      tweaks: [],
      seasonSettings: [{ id: "GrassShadow", value: "false" }],
    };
    const published = await communityRequest(
      s,
      {
        action: "publish",
        config: cfg,
        description: "Reduce grass-shadow work.",
        hardware: "Test GPU",
      },
      a,
    );
    assert.match(published.url, /\/profiles\//);
    assert.equal(
      (await communityRequest(s, { action: "list" }, a)).profiles.length,
      1,
    );
    assert.deepEqual(
      (await communityRequest(s, { action: "get", id: published.id }, b))
        .config,
      cfg,
    );
    await communityRequest(
      s,
      { action: "save", id: published.id, saved: true },
      b,
    );
    assert.equal(
      (await communityRequest(s, { action: "list", sort: "saved" }, b))
        .profiles[0].saved,
      1,
    );
    await communityRequest(
      s,
      { action: "save", id: published.id, saved: true },
      b,
    );
    assert.equal(
      (await communityRequest(s, { action: "list" }, b)).profiles[0].favourites,
      1,
    );
    await assert.rejects(
      communityRequest(s, { action: "delete", id: published.id }, b),
      { reason: "NOT_ALLOWED" },
    );
    await communityRequest(
      s,
      {
        action: "report",
        id: published.id,
        reason: "This profile needs investigation.",
      },
      b,
    );
    assert.equal(
      (await s.one("SELECT count(*) n FROM community_reports")).n,
      1,
    );
    assert.doesNotMatch(
      publicProfile({
        id: published.id,
        name: "<script>alert(1)</script>",
        author: "<img>",
        description: "<b>",
        hardware: "&",
        game: "tarkov",
      }),
      /<script>|<img>|<b>/,
    );
    await assert.rejects(
      communityRequest(
        s,
        {
          action: "publish",
          description: "Bad profile here.",
          config: { ...cfg, script: "bad" },
        },
        a,
      ),
      { reason: "INVALID_CONFIG" },
    );
    await communityRequest(s, { action: "delete", id: published.id }, a);
    assert.equal(
      (await communityRequest(s, { action: "list" }, b)).profiles.length,
      0,
    );
    await assert.rejects(
      communityRequest(s, { action: "get", id: published.id }, a),
      { reason: "NOT_FOUND" },
    );
    const batch = await createKeyBatch(s, {
      name: "Release keys",
      quantity: 20,
      type: "weekly",
      deviceLimit: 2,
    });
    assert.equal(batch.keys.length, 20);
    assert.equal(new Set(batch.keys.map((k) => k.key)).size, 20);
    assert.equal((await s.one("SELECT count(*) n FROM key_batch_items")).n, 20);
    const row = await s.one(
      "SELECT * FROM licences WHERE licence_id=?",
      batch.keys[0].licenceId,
    );
    assert.notEqual(row.key_hash, batch.keys[0].key);
    assert.equal(row.activated_at, null);
    await assert.rejects(
      createKeyBatch(s, { name: "Invalid", quantity: 21, type: "weekly" }),
      { reason: "INVALID_REQUEST" },
    );
    await bulkLicences(s, {
      ids: batch.keys.slice(0, 2).map((k) => k.licenceId),
      operation: "revoke",
    });
    assert.equal(
      (await s.one("SELECT count(*) n FROM licences WHERE status='revoked'")).n,
      2,
    );
    const active = batch.keys[3].licenceId;
    await assert.rejects(
      bulkLicences(s, {
        ids: [active, "00000000-0000-0000-0000-000000000000"],
        operation: "disable",
      }),
      { reason: "NOT_FOUND" },
    );
    assert.equal(
      (await s.one("SELECT status FROM licences WHERE licence_id=?", active))
        .status,
      "active",
    );
  } finally {
    await mf.dispose();
  }
});
