import crypto from "node:crypto";
import { validateConfig } from "../../shared/config-code.js";
import { fail, token, keyedHash } from "../../server/security.js";
const text = (s, min, max) => {
  if (
    typeof s !== "string" ||
    s.trim().length < min ||
    s.length > max ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)
  )
    fail("INVALID_REQUEST", 400);
  return s.trim();
};
export async function communityRequest(service, body, identity) {
  const user = identity.context.discord_id;
  const id = body.id;
  if (body.action === "publish") {
    await service.limit("community-publish:" + user, 10, 86400000);
    let config;
    try {
      config = validateConfig(body.config);
    } catch {
      fail("INVALID_CONFIG", 400);
    }
    if (JSON.stringify(config).length > 12000) fail("INVALID_CONFIG", 400);
    const description = text(body.description, 10, 1200),
      hardware = text(body.hardware || "", 0, 160),
      pid = crypto.randomUUID();
    const count = await service.one(
      "SELECT count(*) n FROM community_profiles WHERE owner=? AND hidden=0",
      user,
    );
    if (count.n >= 50) fail("PROFILE_LIMIT", 409);
    const author =
      (await service.one("SELECT username FROM users WHERE discord_id=?", user))
        ?.username || "Member";
    const inserted = await service.run(
      "INSERT INTO community_profiles(id,owner,author,game,name,description,hardware,config,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM community_profiles WHERE owner=? AND hidden=0)<50",
      pid,
      user,
      author,
      config.game,
      config.name,
      description,
      hardware,
      JSON.stringify(config),
      service.now(),
      user,
    );
    if (!inserted.meta.changes) fail("PROFILE_LIMIT", 409);
    return { id: pid, url: service.config.origin + "/profiles/" + pid };
  }
  if (body.action === "list") {
    const game = text(body.game || "", 0, 32),
      search = text(body.search || "", 0, 60),
      offset = body.offset ?? 0;
    if (
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 10000 ||
      !["newest", "popular", "mine", "saved"].includes(body.sort || "newest")
    )
      fail("INVALID_REQUEST", 400);
    const sort = body.sort || "newest";
    const rows = await service.all(
      `SELECT p.id,p.author,p.game,p.name,p.description,p.hardware,p.created_at,p.owner=? AS mine,(SELECT count(*) FROM community_favourites f WHERE f.profile_id=p.id) AS favourites,EXISTS(SELECT 1 FROM community_favourites f WHERE f.profile_id=p.id AND f.user_id=?) AS saved FROM community_profiles p WHERE p.hidden=0 AND (?='' OR p.game=?) AND (?='' OR instr(lower(p.name||' '||p.description),lower(?))>0) ${sort === "mine" ? "AND p.owner=?" : sort === "saved" ? "AND EXISTS(SELECT 1 FROM community_favourites f WHERE f.profile_id=p.id AND f.user_id=?)" : ""} ORDER BY ${sort === "popular" ? "favourites DESC," : ""} p.created_at DESC,p.id LIMIT 25 OFFSET ?`,
      user,
      user,
      game,
      game,
      search,
      search,
      ...(["mine", "saved"].includes(sort) ? [user] : []),
      offset,
    );
    return { profiles: rows, hasMore: rows.length === 25 };
  }
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
    fail("INVALID_REQUEST", 400);
  const profile = await service.one(
    "SELECT * FROM community_profiles WHERE id=? AND hidden=0",
    id,
  );
  if (!profile) fail("NOT_FOUND", 404);
  if (body.action === "get")
    return {
      id: profile.id,
      name: profile.name,
      author: profile.author,
      description: profile.description,
      hardware: profile.hardware,
      config: validateConfig(JSON.parse(profile.config)),
    };
  await service.limit("community-write:" + user, 30, 60000);
  if (body.action === "save") {
    if (typeof body.saved !== "boolean") fail("INVALID_REQUEST", 400);
    if (body.saved)
      await service.run(
        "INSERT OR IGNORE INTO community_favourites VALUES (?,?)",
        id,
        user,
      );
    else
      await service.run(
        "DELETE FROM community_favourites WHERE profile_id=? AND user_id=?",
        id,
        user,
      );
  } else if (body.action === "delete") {
    if (profile.owner !== user) fail("NOT_ALLOWED", 403);
    await service.run(
      "UPDATE community_profiles SET hidden=1 WHERE id=? AND owner=?",
      id,
      user,
    );
  } else if (body.action === "report") {
    await service.run(
      "INSERT INTO community_reports VALUES (?,?,?,?) ON CONFLICT(profile_id,user_id) DO UPDATE SET reason=excluded.reason,created_at=excluded.created_at",
      id,
      user,
      text(body.reason, 10, 500),
      service.now(),
    );
  } else fail("INVALID_REQUEST", 400);
  return { success: true };
}
export async function createKeyBatch(s, b) {
  const quantity = b.quantity,
    deviceLimit = b.deviceLimit ?? 2,
    type = b.type,
    name = text(b.name, 1, 80);
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 20 ||
    !Number.isInteger(deviceLimit) ||
    deviceLimit < 1 ||
    deviceLimit > 10 ||
    !["weekly", "monthly", "lifetime"].includes(type)
  )
    fail("INVALID_REQUEST", 400);
  const id = crypto.randomUUID(),
    rows = [],
    writes = [
      s.q(
        "INSERT INTO key_batches VALUES (?,?,?,?)",
        id,
        name,
        s.now(),
        quantity,
      ),
    ];
  for (let i = 0; i < quantity; i++) {
    const key = "SQ-" + token(),
      licenceId = crypto.randomUUID();
    rows.push({ licenceId, key, type, deviceLimit });
    writes.push(
      s.q(
        "INSERT INTO licences(licence_id,licence_type,key_hash,created_at,device_limit,distribution_id) VALUES (?,?,?,?,?,?)",
        licenceId,
        type,
        keyedHash(s.config.pepper, key),
        s.now(),
        deviceLimit,
        crypto.randomUUID(),
      ),
      s.q("INSERT INTO key_batch_items VALUES (?,?)", id, licenceId),
    );
  }
  writes.push(
    s.auditStatement(
      "KEY_BATCH_CREATED",
      {},
      { batchId: id, name, quantity, type, deviceLimit },
    ),
  );
  await s.db.batch(writes);
  return { batchId: id, name, keys: rows };
}
export async function bulkLicences(s, b) {
  if (
    !Array.isArray(b.ids) ||
    !b.ids.length ||
    b.ids.length > 10 ||
    new Set(b.ids).size !== b.ids.length ||
    b.ids.some((x) => typeof x !== "string" || !/^[0-9a-f-]{36}$/.test(x)) ||
    !["extend", "disable", "revoke"].includes(b.operation)
  )
    fail("INVALID_REQUEST", 400);
  if (
    b.operation === "extend" &&
    (!Number.isInteger(b.days) || b.days < 1 || b.days > 3650)
  )
    fail("INVALID_REQUEST", 400);
  const writes = [];
  for (const id of b.ids) {
    const l = await s.one("SELECT * FROM licences WHERE licence_id=?", id);
    if (!l) fail("NOT_FOUND", 404);
    if (b.operation === "extend") {
      if (l.licence_type === "lifetime" || !l.activated_at)
        fail("INVALID_REQUEST", 400);
      writes.push(
        s.q(
          "UPDATE licences SET expires_at=MAX(expires_at,?)+? WHERE licence_id=?",
          s.now(),
          b.days * 86400000,
          id,
        ),
      );
    } else {
      writes.push(
        s.q(
          "UPDATE licences SET status=? WHERE licence_id=?",
          b.operation === "disable" ? "disabled" : "revoked",
          id,
        ),
        s.q(
          "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=?",
          id,
        ),
      );
    }
  }
  writes.push(
    s.auditStatement(
      "BULK_LICENCE_ACTION",
      {},
      { operation: b.operation, ids: b.ids, days: b.days },
    ),
  );
  await s.db.batch(writes);
  return { success: true, count: b.ids.length };
}
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function publicProfile(p) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(p.name)} · SxQ Community</title><link rel="stylesheet" href="/admin/style.css"><main><p>SILENT × QXCK / COMMUNITY</p><h1>${escape(p.name)}</h1><p>By ${escape(p.author)} · ${escape(p.game)}</p><section><p>${escape(p.description)}</p><p>${escape(p.hardware)}</p><h2>Open in the optimizer</h2><p>Go to Community → Open shared profile and paste this profile ID. Review every change before applying.</p><code>${escape(p.id)}</code></section><p>Community-submitted settings. Results depend on your hardware and game version.</p></main></html>`;
}
