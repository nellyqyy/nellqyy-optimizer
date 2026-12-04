import { roleOnlyMarker, isRoleOnly } from "../../shared/access-policy.js";
import { publicLicence } from "../../shared/account.js";
import crypto from "node:crypto";
import {
  token,
  hash,
  keyedHash,
  seal,
  unseal,
  fail,
  bounded,
  older,
  version,
} from "../../server/security.js";
import { proofId } from "./proof.js";
const DAY = 86400000;

// Every operation uses bound parameters. State-changing decisions are rechecked
// inside D1's atomic batch, not just in JavaScript before an asynchronous call.
export class Entitlements {
  constructor(
    config,
    db,
    {
      now = Date.now,
      discord,
      alert = async () => {},
      waitUntil = () => {},
    } = {},
  ) {
    Object.assign(this, { config, db, now, discord, alert, waitUntil });
  }
  q(sql, ...args) {
    return this.db.prepare(sql).bind(...args);
  }
  one(sql, ...args) {
    return this.q(sql, ...args).first();
  }
  run(sql, ...args) {
    return this.q(sql, ...args).run();
  }
  async all(sql, ...args) {
    return (await this.q(sql, ...args).all()).results;
  }
  auditStatement(event, c = {}, details = {}) {
    return this.q(
      "INSERT INTO audit(at,event,discord_id,licence_id,device_hash,ip,details) VALUES (?,?,?,?,?,?,?)",
      this.now(),
      event,
      c.discord_id || null,
      c.licence_id || null,
      c.device_hash || null,
      c.ip || null,
      JSON.stringify({
        ...details,
        appVersion: c.app_version,
        buildId: c.build_id,
        windowsUser: c.windows_user,
      }),
    );
  }
  audit(event, c = {}, details = {}) {
    return this.auditStatement(event, c, details).run();
  }
  async limit(id, max, window) {
    const now = this.now();
    const row = await this.one(
      `INSERT INTO limits(id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=CASE WHEN limits.expires<=? THEN 1 ELSE limits.count+1 END,expires=CASE WHEN limits.expires<=? THEN excluded.expires ELSE limits.expires END RETURNING count,expires`,
      id,
      now + window,
      now,
      now,
    );
    if (row.count > max)
      fail(
        "RATE_LIMITED",
        429,
        Math.max(1, Math.ceil((row.expires - now) / 1000)),
      );
  }
  async consumeNonce(id, ttl = 120000, reason = "INVALID_SESSION") {
    const row = await this.one(
      "INSERT INTO nonces(id,expires) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET expires=excluded.expires WHERE nonces.expires<=? RETURNING id",
      id,
      this.now() + ttl,
      this.now(),
    );
    if (!row) fail(reason, 401);
  }
  async proof(key, route, raw, headers) {
    await this.consumeNonce(proofId(key, route, raw, headers, this.now()));
  }
  async minimum() {
    const r = await this.one(
      "SELECT value FROM settings WHERE key='minimumVersion'",
    );
    return r?.value || this.config.minimumVersion;
  }
  async checkVersion(c) {
    const min = await this.minimum();
    if (older(c.app_version, min)) {
      await this.audit("UNSUPPORTED_VERSION", c);
      fail("UNSUPPORTED_VERSION");
    }
    return min;
  }
  metadata(body, ip) {
    const c = {
      ip,
      app_version: bounded(body.appVersion, 30),
      build_id: bounded(body.buildId, 100),
      windows_user: bounded(body.windowsUser, 160),
    };
    if (
      typeof body.deviceHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(body.deviceHash)
    )
      fail("INVALID_REQUEST", 400);
    c.device_hash = keyedHash(this.config.pepper, body.deviceHash);
    version(c.app_version);
    return c;
  }
  async flag(event, c = {}, details = {}) {
    const old = await this.one(
      "SELECT * FROM flags WHERE event=? AND discord_id IS ? AND licence_id IS ? AND resolved_at IS NULL ORDER BY id DESC LIMIT 1",
      event,
      c.discord_id || null,
      c.licence_id || null,
    );
    if (old) {
      if (this.now() - old.last_seen < 15 * 60000) return;
      await this.run(
        "UPDATE flags SET last_seen=? WHERE id=?",
        this.now(),
        old.id,
      );
    } else
      await this.run(
        "INSERT INTO flags(at,last_seen,event,discord_id,licence_id,details) VALUES (?,?,?,?,?,?)",
        this.now(),
        this.now(),
        event,
        c.discord_id || null,
        c.licence_id || null,
        JSON.stringify(details),
      );
    this.waitUntil(
      this.alert({
        event,
        discordId: c.discord_id,
        licenceId: c.licence_id,
        deviceHash: c.device_hash?.slice(0, 12),
        ip: c.ip,
        windowsUser: c.windows_user,
        appVersion: c.app_version,
      }).catch(() => {}),
    );
  }
  async flagFailed(c) {
    const r = await this.one(
      "SELECT count(*) AS n FROM audit WHERE event='LOGIN_FAILED' AND ip=? AND at>?",
      c.ip,
      this.now() - 600000,
    );
    if (r.n >= 5) await this.flag("REPEATED_LOGIN_FAILURE", c);
  }
  checkLicence(l) {
    if (l && isRoleOnly(l) !== (this.config.requireLicence === false))
      fail("LICENSE_REQUIRED");
    if (!l) fail("LICENSE_REQUIRED");
    if (l.status !== "active") fail("LICENSE_REVOKED");
    if (l.expires_at !== null && l.expires_at <= this.now())
      fail("LICENSE_EXPIRED");
  }
  async identity(t) {
    bounded(t, 4096);
    return this.discord(t);
  }
  async atomic(condition, args, statements, reason = "STATE_CHANGED") {
    const id = crypto.randomUUID();
    try {
      return await this.db.batch([
        this.q(
          `INSERT INTO assertions(id,ok) VALUES (?,CASE WHEN (${condition}) THEN 1 ELSE 0 END)`,
          id,
          ...args,
        ),
        ...statements,
        this.q("DELETE FROM assertions WHERE id=?", id),
      ]);
    } catch (e) {
      if (
        /CHECK constraint failed|assertions|ok=1/.test(
          String(e.cause?.message || e.message),
        )
      )
        fail(reason, 409);
      throw e;
    }
  }
  async createLicence(type, discordId = null, deviceLimit = 2) {
    if (
      !["lifetime", "weekly", "monthly"].includes(type) ||
      !Number.isInteger(deviceLimit) ||
      deviceLimit < 1 ||
      deviceLimit > 10
    )
      fail("INVALID_REQUEST", 400);
    if (
      discordId &&
      (!/^\d{16,22}$/.test(discordId) ||
        !(await this.one("SELECT 1 FROM users WHERE discord_id=?", discordId)))
    )
      fail("UNKNOWN_USER", 404);
    const key = "SQ-" + token(),
      id = crypto.randomUUID();
    try {
      await this.db.batch([
        this.q(
          "INSERT INTO licences(licence_id,licence_type,key_hash,discord_id,created_at,device_limit,distribution_id) VALUES (?,?,?,?,?,?,?)",
          id,
          type,
          keyedHash(this.config.pepper, key),
          discordId,
          this.now(),
          deviceLimit,
          crypto.randomUUID(),
        ),
        this.auditStatement(
          "LICENSE_CREATED",
          { discord_id: discordId, licence_id: id },
          { type, deviceLimit },
        ),
      ]);
    } catch (e) {
      if (
        /UNIQUE constraint failed/.test(String(e.cause?.message || e.message))
      )
        fail("LICENSE_ALREADY_EXISTS", 409);
      throw e;
    }
    return { licenceId: id, key };
  }
  async login(body, raw, headers, ip) {
    await this.limit("login-ip:" + ip, 15, 60000);
    const c = this.metadata(body, ip);
    await this.checkVersion(c);
    if (typeof body.publicKey !== "string" || body.publicKey.length > 256)
      fail("INVALID_REQUEST", 400);
    await this.proof(body.publicKey, "/v1/login", raw, headers);
    let identity;
    try {
      identity = await this.identity(body.discordToken);
    } catch (e) {
      await this.audit("LOGIN_FAILED", c, {
        reason: e.reason || "PROVIDER_UNAVAILABLE",
      });
      await this.flagFailed(c);
      throw e;
    }
    c.discord_id = identity.user.id;
    await this.limit("login-user:" + c.discord_id, 10, 60000);
    await this.run(
      `INSERT INTO users(discord_id,username,role_active,first_seen,last_seen) VALUES (?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username,role_active=excluded.role_active,last_seen=excluded.last_seen`,
      c.discord_id,
      identity.user.username,
      Number(identity.roleActive),
      this.now(),
      this.now(),
    );
    try {
      const user = await this.one(
        "SELECT * FROM users WHERE discord_id=?",
        c.discord_id,
      );
      if (user.status !== "active") fail("ACCOUNT_DISABLED");
      if (this.config.requireDiscordRole !== false && !identity.roleActive) {
        await this.revokeUser(c.discord_id);
        fail("ROLE_MISSING");
      }
      let l;
      if (this.config.requireLicence === false) {
        const marker = roleOnlyMarker(c.discord_id);
        await this.run(
          `INSERT INTO licences(licence_id,licence_type,key_hash,discord_id,created_at,device_limit,distribution_id)
          SELECT ?,'lifetime',?,?,?,2,? WHERE NOT EXISTS(SELECT 1 FROM licences WHERE key_hash=?)`,
          crypto.randomUUID(),
          marker,
          c.discord_id,
          this.now(),
          crypto.randomUUID(),
          marker,
        );
        l = await this.one("SELECT * FROM licences WHERE key_hash=?", marker);
      } else if (body.licenceKey) {
        bounded(body.licenceKey, 100);
        l = await this.one(
          "SELECT * FROM licences WHERE key_hash=?",
          keyedHash(this.config.pepper, body.licenceKey),
        );
        if (!l) fail("LICENSE_INVALID");
        if (l.discord_id && l.discord_id !== c.discord_id)
          fail("LICENSE_REVOKED");
      } else {
        // Conditional INSERT is atomic across different Worker instances. A revoked
        // or expired licence prevents lifetime migration from granting new access.
        if (this.config.roleLifetime && identity.lifetimeEligible) {
          await this.run(
            `INSERT INTO licences(licence_id,licence_type,key_hash,discord_id,created_at,device_limit,distribution_id)
            SELECT ?,'lifetime',NULL,?,?,2,? WHERE NOT EXISTS(SELECT 1 FROM licences WHERE discord_id=? AND (key_hash IS NULL OR key_hash NOT LIKE 'role-only:%'))`,
            crypto.randomUUID(),
            c.discord_id,
            this.now(),
            crypto.randomUUID(),
            c.discord_id,
          );
        }
        l = await this.one(
          "SELECT * FROM licences WHERE discord_id=? AND (key_hash IS NULL OR key_hash NOT LIKE 'role-only:%') ORDER BY CASE WHEN status='active' AND (expires_at IS NULL OR expires_at>?) THEN 0 ELSE 1 END,created_at DESC LIMIT 1",
          c.discord_id,
          this.now(),
        );
      }
      c.licence_id = l?.licence_id;
      this.checkLicence(l);
      if (body.distributionId && body.distributionId !== l.distribution_id)
        fail("INVALID_DISTRIBUTION");
      const d = await this.one(
        "SELECT * FROM devices WHERE licence_id=? AND device_hash=?",
        l.licence_id,
        c.device_hash,
      );
      if (d && d.public_key !== body.publicKey) fail("DEVICE_MISMATCH");
      const n = (
        await this.one(
          "SELECT count(*) AS n FROM devices WHERE licence_id=?",
          l.licence_id,
        )
      ).n;
      if (!d && n >= l.device_limit) fail("DEVICE_LIMIT");
      const now = this.now(),
        minimum = await this.checkVersion(c);
      const access = token(),
        refresh = token(),
        id = crypto.randomUUID();
      const expires = Math.min(now + 15 * 60000, identity.expiresAt),
        refreshExpires = Math.min(now + 30 * DAY, identity.expiresAt);
      if (expires <= now) fail("DISCORD_LOGIN_EXPIRED", 401);
      const condition = `EXISTS(SELECT 1 FROM users WHERE discord_id=? AND status='active')
        AND EXISTS(SELECT 1 FROM licences WHERE licence_id=? AND status='active' AND (discord_id IS NULL OR discord_id=?) AND (expires_at IS NULL OR expires_at>?) AND distribution_id=?)
        AND (NOT EXISTS(SELECT 1 FROM devices WHERE licence_id=? AND device_hash=?) OR EXISTS(SELECT 1 FROM devices WHERE licence_id=? AND device_hash=? AND public_key=?))
        AND (EXISTS(SELECT 1 FROM devices WHERE licence_id=? AND device_hash=?) OR (SELECT count(*) FROM devices WHERE licence_id=?)<(SELECT device_limit FROM licences WHERE licence_id=?))
        AND COALESCE((SELECT value FROM settings WHERE key='minimumVersion'),?)=?`;
      await this.atomic(
        condition,
        [
          c.discord_id,
          l.licence_id,
          c.discord_id,
          now,
          l.distribution_id,
          l.licence_id,
          c.device_hash,
          l.licence_id,
          c.device_hash,
          body.publicKey,
          l.licence_id,
          c.device_hash,
          l.licence_id,
          l.licence_id,
          this.config.minimumVersion,
          minimum,
        ],
        [
          this.q(
            `UPDATE licences SET discord_id=?,activated_at=?,expires_at=CASE licence_type WHEN 'weekly' THEN ? WHEN 'monthly' THEN ? ELSE NULL END WHERE licence_id=? AND activated_at IS NULL`,
            c.discord_id,
            now,
            now + 7 * DAY,
            now + 30 * DAY,
            l.licence_id,
          ),
          this.q(
            `INSERT INTO devices VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(licence_id,device_hash) DO UPDATE SET last_seen=excluded.last_seen,last_ip=excluded.last_ip,app_version=excluded.app_version`,
            l.licence_id,
            c.device_hash,
            body.publicKey,
            now,
            now,
            ip,
            ip,
            c.app_version,
          ),
          this.q(
            "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=? AND device_hash=? AND revoked=0",
            l.licence_id,
            c.device_hash,
          ),
          this.q(
            "INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            id,
            c.discord_id,
            l.licence_id,
            c.device_hash,
            hash(access),
            hash(refresh),
            expires,
            refreshExpires,
            0,
            seal(this.config.encryptionKey, body.discordToken),
            now,
            now,
            ip,
            c.windows_user,
            c.app_version,
            c.build_id,
          ),
          ...(!d
            ? [
                this.auditStatement("DEVICE_REGISTERED", c),
                ...(n ? [this.auditStatement("DEVICE_CHANGED", c)] : []),
              ]
            : []),
          this.auditStatement("LOGIN_SUCCESS", c, { sessionId: id }),
        ],
      );
      l = await this.one(
        "SELECT * FROM licences WHERE licence_id=?",
        l.licence_id,
      );
      return {
        allowed: true,
        licence: publicLicence(l),
        session: access,
        refreshToken: refresh,
        expiresAt: expires,
        refreshExpiresAt: refreshExpires,
        minimumVersion: minimum,
        distributionId: l.distribution_id,
        user: identity.user,
      };
    } catch (e) {
      await this.audit("LOGIN_FAILED", c, {
        reason: e.reason || "INTERNAL_ERROR",
      });
      if (
        [
          "DEVICE_LIMIT",
          "DEVICE_MISMATCH",
          "INVALID_DISTRIBUTION",
          "LICENSE_REVOKED",
        ].includes(e.reason)
      )
        await this.flag(e.reason, c);
      await this.flagFailed(c);
      throw e;
    }
  }
  async authorize(
    route,
    body,
    raw,
    headers,
    ip,
    { refresh = false, checkRole = true } = {},
  ) {
    const c = this.metadata(body, ip),
      bearer = headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
    if (!bearer) fail("INVALID_SESSION", 401);
    const column = refresh ? "refresh_hash" : "access_hash",
      digest = hash(bearer);
    const s = await this.one(
      `SELECT * FROM sessions WHERE ${column}=?`,
      digest,
    );
    if (!s) fail("INVALID_SESSION", 401);
    Object.assign(c, { discord_id: s.discord_id, licence_id: s.licence_id });
    await this.limit("session:" + s.session_id, 120, 60000);
    const d = await this.one(
      "SELECT * FROM devices WHERE licence_id=? AND device_hash=?",
      s.licence_id,
      s.device_hash,
    );
    if (!d || s.device_hash !== c.device_hash) fail("DEVICE_MISMATCH");
    await this.proof(d.public_key, route, raw, headers);
    if (s.revoked) fail("SESSION_REVOKED", 401);
    if (s[refresh ? "refresh_expires" : "access_expires"] <= this.now())
      fail("SESSION_EXPIRED", 401);
    await this.checkVersion(c);
    const user = await this.one(
      "SELECT * FROM users WHERE discord_id=?",
      s.discord_id,
    );
    if (user.status !== "active") fail("ACCOUNT_DISABLED");
    let l = await this.one(
      "SELECT * FROM licences WHERE licence_id=?",
      s.licence_id,
    );
    this.checkLicence(l);
    if (body.distributionId !== l.distribution_id) {
      await this.flag("INVALID_DISTRIBUTION", c);
      fail("INVALID_DISTRIBUTION");
    }
    let verifiedUser = null;
    // Only community requests reuse a successful Discord check, for at most 60s.
    // Session, licence, device, version and revocation checks still run above/below.
    const cachedRole =
      checkRole && route === "/v1/community"
        ? await this.one(
            "SELECT verified_at FROM community_role_checks WHERE session_id=?",
            s.session_id,
          )
        : null;
    const roleFresh =
      cachedRole &&
      cachedRole.verified_at <= this.now() &&
      this.now() - cachedRole.verified_at < 60000;
    if (checkRole && !roleFresh) {
      const identity = await this.identity(
        unseal(this.config.encryptionKey, s.provider_token),
      );
      if (identity.user.id !== s.discord_id) fail("INVALID_SESSION", 401);
      verifiedUser = identity.user;
      await this.run(
        "UPDATE users SET role_active=? WHERE discord_id=? AND role_active<>?",
        Number(identity.roleActive),
        s.discord_id,
        Number(identity.roleActive),
      );
      if (this.config.requireDiscordRole !== false && !identity.roleActive) {
        await this.revokeUser(s.discord_id);
        await this.audit("ROLE_REMOVED", c);
        fail("ROLE_MISSING");
      }
      await this.run(
        "INSERT INTO community_role_checks(session_id,verified_at) VALUES (?,?) ON CONFLICT(session_id) DO UPDATE SET verified_at=excluded.verified_at",
        s.session_id,
        this.now(),
      );
    }
    // Recheck everything after Discord I/O. The batch also checks it at commit,
    // so a reset/revocation or a concurrent refresh cannot slip through.
    const latest = await this.one(
      "SELECT * FROM sessions WHERE session_id=?",
      s.session_id,
    );
    if (!latest || latest.revoked) fail("SESSION_REVOKED", 401);
    if (latest[column] !== digest) fail("INVALID_SESSION", 401);
    l = await this.one(
      "SELECT * FROM licences WHERE licence_id=?",
      s.licence_id,
    );
    this.checkLicence(l);
    const minimum = await this.checkVersion(c),
      now = this.now();
    const access = refresh ? token() : null,
      nextRefresh = refresh ? token() : null,
      expires = refresh
        ? Math.min(now + 15 * 60000, latest.refresh_expires)
        : latest.access_expires;
    const condition = `EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.discord_id=s.discord_id JOIN licences l ON l.licence_id=s.licence_id JOIN devices d ON d.licence_id=s.licence_id AND d.device_hash=s.device_hash
      WHERE s.session_id=? AND s.${column}=? AND s.revoked=0 AND s.${refresh ? "refresh_expires" : "access_expires"}>? AND u.status='active' AND l.status='active' AND (l.expires_at IS NULL OR l.expires_at>?) AND l.distribution_id=? AND d.public_key=?)
      AND COALESCE((SELECT value FROM settings WHERE key='minimumVersion'),?)=?`;
    const writes = [];
    // Coalesce routine telemetry writes to once a minute. Authorization still
    // reads current account/licence/session state on every request.
    if (refresh || now - latest.last_seen >= 60000 || s.ip !== ip) {
      writes.push(
        this.q(
          "UPDATE sessions SET last_seen=?,ip=?,windows_user=?,app_version=?,build_id=? WHERE session_id=?",
          now,
          ip,
          c.windows_user,
          c.app_version,
          c.build_id,
          s.session_id,
        ),
        this.q(
          "UPDATE devices SET last_seen=?,last_ip=?,app_version=? WHERE licence_id=? AND device_hash=?",
          now,
          ip,
          c.app_version,
          s.licence_id,
          s.device_hash,
        ),
        this.q(
          "UPDATE users SET last_seen=? WHERE discord_id=?",
          now,
          s.discord_id,
        ),
      );
    }
    if (s.ip !== ip)
      writes.push(
        this.auditStatement("SESSION_IP_CHANGED", c, {
          sessionId: s.session_id,
        }),
      );
    if (refresh)
      writes.push(
        this.q(
          "UPDATE sessions SET access_hash=?,refresh_hash=?,access_expires=? WHERE session_id=?",
          hash(access),
          hash(nextRefresh),
          expires,
          s.session_id,
        ),
        this.auditStatement("SESSION_REFRESHED", c, {
          sessionId: s.session_id,
        }),
      );
    await this.atomic(
      condition,
      [
        s.session_id,
        digest,
        now,
        now,
        l.distribution_id,
        d.public_key,
        this.config.minimumVersion,
        minimum,
      ],
      writes,
      "INVALID_SESSION",
    );
    const result = {
      allowed: true,
      licence: publicLicence(l),
      expiresAt: expires,
      minimumVersion: minimum,
      distributionId: l.distribution_id,
      user: verifiedUser || {
        id: user.discord_id,
        username: user.username,
        avatar: "https://cdn.discordapp.com/embed/avatars/0.png",
      },
      ...(refresh
        ? {
            session: access,
            refreshToken: nextRefresh,
            refreshExpiresAt: latest.refresh_expires,
          }
        : {}),
    };
    return { result, context: c, session: latest };
  }
  async revokeUser(id) {
    await this.db.batch([
      this.q(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE discord_id=? AND revoked=0",
        id,
      ),
      this.auditStatement(
        "SESSION_REVOKED",
        { discord_id: id },
        { scope: "user" },
      ),
    ]);
  }
  async revokeLicence(id) {
    await this.db.batch([
      this.q(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=? AND revoked=0",
        id,
      ),
      this.auditStatement(
        "SESSION_REVOKED",
        { licence_id: id },
        { scope: "licence" },
      ),
    ]);
  }
  async revokeSession(id) {
    const s = await this.one("SELECT * FROM sessions WHERE session_id=?", id);
    if (!s) fail("NOT_FOUND", 404);
    await this.db.batch([
      this.q(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE session_id=?",
        id,
      ),
      this.auditStatement("SESSION_REVOKED", s, { sessionId: id }),
    ]);
  }
  async adminAction(body) {
    const id = bounded(body.id || "none", 100),
      writes = [];
    switch (body.action) {
      case "create":
        return this.createLicence(
          body.type,
          body.discordId || null,
          body.deviceLimit ?? 2,
        );
      case "minimum":
        version(body.version);
        writes.push(
          this.q(
            "INSERT INTO settings VALUES ('minimumVersion',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            body.version,
          ),
        );
        break;
      case "revoke":
      case "disableLicence":
        if (!(await this.one("SELECT 1 FROM licences WHERE licence_id=?", id)))
          fail("NOT_FOUND", 404);
        writes.push(
          this.q(
            "UPDATE licences SET status=? WHERE licence_id=?",
            body.action === "revoke" ? "revoked" : "disabled",
            id,
          ),
          this.q(
            "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=?",
            id,
          ),
          this.auditStatement("LICENSE_REVOKED", { licence_id: id }),
        );
        break;
      case "extend": {
        if (!Number.isInteger(body.days) || body.days < 1 || body.days > 3650)
          fail("INVALID_REQUEST", 400);
        const r = await this.one(
          "SELECT 1 FROM licences WHERE licence_id=? AND activated_at IS NOT NULL AND licence_type!='lifetime'",
          id,
        );
        if (!r) fail("INVALID_REQUEST", 400);
        writes.push(
          this.q(
            "UPDATE licences SET expires_at=MAX(expires_at,?)+? WHERE licence_id=? AND activated_at IS NOT NULL AND licence_type!='lifetime'",
            this.now(),
            body.days * DAY,
            id,
          ),
        );
        break;
      }
      case "disableAccount":
      case "enableAccount":
        if (!(await this.one("SELECT 1 FROM users WHERE discord_id=?", id)))
          fail("NOT_FOUND", 404);
        writes.push(
          this.q(
            "UPDATE users SET status=? WHERE discord_id=?",
            body.action === "disableAccount" ? "disabled" : "active",
            id,
          ),
        );
        if (body.action === "disableAccount")
          writes.push(
            this.q(
              "UPDATE sessions SET revoked=1,provider_token='' WHERE discord_id=?",
              id,
            ),
          );
        break;
      case "resetDevices":
        if (!(await this.one("SELECT 1 FROM licences WHERE licence_id=?", id)))
          fail("NOT_FOUND", 404);
        writes.push(
          this.q(
            "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=?",
            id,
          ),
          this.q("DELETE FROM devices WHERE licence_id=?", id),
          this.auditStatement("DEVICE_RESET", { licence_id: id }),
        );
        break;
      case "revokeSession":
        await this.revokeSession(id);
        break;
      case "revokeUserSessions":
        await this.revokeUser(id);
        break;
      case "revokeLicenceSessions":
        await this.revokeLicence(id);
        break;
      case "resolveFlag":
        writes.push(
          this.q("UPDATE flags SET resolved_at=? WHERE id=?", this.now(), id),
        );
        break;
      default:
        fail("INVALID_REQUEST", 400);
    }
    writes.push(
      this.auditStatement(
        "ADMIN_ACTION",
        {},
        { action: body.action, target: id },
      ),
    );
    await this.db.batch(writes);
    return { success: true };
  }
  async overview(offset = 0, user = "") {
    const args = user ? [user, 100, offset] : [100, offset],
      filter = (column) => (user ? `WHERE ${column}=?` : "");
    const results = await this.db.batch([
      this.q(
        `SELECT * FROM users ${filter("discord_id")} ORDER BY last_seen DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
      this.q(
        `SELECT licence_id,licence_type,discord_id,created_at,activated_at,expires_at,status,device_limit,distribution_id FROM licences ${filter("discord_id")} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
      this.q(
        `SELECT d.licence_id,d.device_hash,d.first_seen,d.last_seen,d.first_ip,d.last_ip,d.app_version FROM devices d JOIN licences l ON l.licence_id=d.licence_id ${filter("l.discord_id")} ORDER BY d.last_seen DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
      this.q(
        `SELECT session_id,discord_id,licence_id,device_hash,access_expires,refresh_expires,revoked,created_at,last_seen,ip,windows_user,app_version,build_id FROM sessions ${filter("discord_id")} ORDER BY last_seen DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
      this.q(
        `SELECT * FROM flags ${filter("discord_id")} ORDER BY last_seen DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
      this.q(
        `SELECT * FROM audit ${filter("discord_id")} ORDER BY id DESC LIMIT ? OFFSET ?`,
        ...args,
      ),
    ]);
    return {
      minimumVersion: await this.minimum(),
      offset,
      limit: 100,
      ...Object.fromEntries(
        ["users", "licences", "devices", "sessions", "flags", "audit"].map(
          (name, i) => [name, results[i].results],
        ),
      ),
    };
  }
  async prune() {
    const now = this.now(),
      cutoff = now - this.config.retentionDays * DAY;
    // Bounded deletes avoid a large retention backlog exhausting the free CPU or
    // write quota in one invocation. Never delete live device/licence records.
    await this.db.batch([
      this.q(
        "DELETE FROM audit WHERE id IN (SELECT id FROM audit WHERE at<? LIMIT 1000)",
        cutoff,
      ),
      this.q(
        "DELETE FROM flags WHERE id IN (SELECT id FROM flags WHERE resolved_at<? LIMIT 500)",
        cutoff,
      ),
      this.q(
        "DELETE FROM sessions WHERE session_id IN (SELECT session_id FROM sessions WHERE last_seen<? AND (revoked=1 OR refresh_expires<?) LIMIT 500)",
        cutoff,
        now,
      ),
      this.q(
        "DELETE FROM nonces WHERE id IN (SELECT id FROM nonces WHERE expires<? LIMIT 1000)",
        now,
      ),
      this.q(
        "DELETE FROM limits WHERE id IN (SELECT id FROM limits WHERE expires<? LIMIT 1000)",
        now,
      ),
      this.q(
        "DELETE FROM admin_sessions WHERE token_hash IN (SELECT token_hash FROM admin_sessions WHERE expires<? LIMIT 500)",
        now,
      ),
    ]);
  }
}
