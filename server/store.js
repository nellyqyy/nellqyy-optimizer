import { roleOnlyMarker, isRoleOnly } from "../shared/access-policy.js";
import { publicLicence } from "../shared/account.js";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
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
  verifyProof,
} from "./security.js";
const DAY = 86400000;
export class Entitlements {
  constructor(
    config,
    {
      database = ":memory:",
      now = Date.now,
      discord,
      alert = async () => {},
    } = {},
  ) {
    this.config = config;
    this.now = now;
    this.discord = discord;
    this.alert = alert;
    this.pending = new Map();
    this.db = new DatabaseSync(database, { timeout: 5000 });
    this.db.exec(
      fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"),
    );
    this.db
      .prepare("INSERT OR IGNORE INTO settings VALUES (?,?)")
      .run("minimumVersion", config.minimumVersion);
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  limit(id, max, window) {
    const now = this.now();
    const row = this.db.prepare("SELECT * FROM limits WHERE id=?").get(id);
    if (row && row.expires > now && row.count >= max)
      fail("RATE_LIMITED", 429, Math.ceil((row.expires - now) / 1000));
    if (!row || row.expires <= now)
      this.db
        .prepare("INSERT OR REPLACE INTO limits VALUES (?,1,?)")
        .run(id, now + window);
    else this.db.prepare("UPDATE limits SET count=count+1 WHERE id=?").run(id);
  }
  audit(event, c = {}, details = {}) {
    this.db
      .prepare(
        "INSERT INTO audit(at,event,discord_id,licence_id,device_hash,ip,details) VALUES (?,?,?,?,?,?,?)",
      )
      .run(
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
  flag(event, c = {}, details = {}) {
    const old = this.db
      .prepare(
        "SELECT * FROM flags WHERE event=? AND discord_id IS ? AND licence_id IS ? AND resolved_at IS NULL ORDER BY id DESC LIMIT 1",
      )
      .get(event, c.discord_id || null, c.licence_id || null);
    if (old) {
      this.db
        .prepare("UPDATE flags SET last_seen=? WHERE id=?")
        .run(this.now(), old.id);
      if (this.now() - old.last_seen < 15 * 60000) return;
    } else
      this.db
        .prepare(
          "INSERT INTO flags(at,last_seen,event,discord_id,licence_id,details) VALUES (?,?,?,?,?,?)",
        )
        .run(
          this.now(),
          this.now(),
          event,
          c.discord_id || null,
          c.licence_id || null,
          JSON.stringify(details),
        );
    const l =
        c.licence_id &&
        this.db
          .prepare("SELECT * FROM licences WHERE licence_id=?")
          .get(c.licence_id),
      u =
        c.discord_id &&
        this.db
          .prepare("SELECT * FROM users WHERE discord_id=?")
          .get(c.discord_id);
    // Alert failures do not grant access or break authentication. Never send provider/session tokens.
    Promise.resolve(
      this.alert({
        event,
        discordId: c.discord_id,
        username: u?.username,
        licenceId: c.licence_id,
        deviceHash: c.device_hash?.slice(0, 12),
        ip: c.ip,
        windowsUser: c.windows_user,
        appVersion: c.app_version,
        distributionId: l?.distribution_id,
        roleActive: !!u?.role_active,
        licenceStatus: l?.status,
        devices: l
          ? this.db
              .prepare("SELECT count(*) AS n FROM devices WHERE licence_id=?")
              .get(l.licence_id).n
          : 0,
        deviceLimit: l?.device_limit,
      }),
    ).catch(() => {});
  }
  minimum() {
    return this.db
      .prepare("SELECT value FROM settings WHERE key=?")
      .get("minimumVersion").value;
  }
  metadata(body, ip) {
    const result = {
      ip,
      app_version: bounded(body.appVersion, 30),
      build_id: bounded(body.buildId, 100),
      windows_user: bounded(body.windowsUser, 160),
      device_hash: keyedHash(
        this.config.pepper,
        bounded(body.deviceHash, 64, 64),
      ),
    };
    if (!/^[a-f0-9]{64}$/.test(body.deviceHash)) fail("INVALID_REQUEST", 400);
    version(result.app_version);
    return result;
  }
  checkVersion(c) {
    if (older(c.app_version, this.minimum())) {
      this.audit("UNSUPPORTED_VERSION", c);
      fail("UNSUPPORTED_VERSION");
    }
  }
  createLicence(type, discordId = null, deviceLimit = 2) {
    if (
      !["lifetime", "weekly", "monthly"].includes(type) ||
      !Number.isInteger(deviceLimit) ||
      deviceLimit < 1 ||
      deviceLimit > 10
    )
      fail("INVALID_REQUEST", 400);
    if (
      discordId &&
      !this.db.prepare("SELECT 1 FROM users WHERE discord_id=?").get(discordId)
    )
      fail("UNKNOWN_USER", 404);
    const key = "SQ-" + token(),
      id = crypto.randomUUID();
    this.db
      .prepare(
        "INSERT INTO licences(licence_id,licence_type,key_hash,discord_id,created_at,device_limit,distribution_id) VALUES (?,?,?,?,?,?,?)",
      )
      .run(
        id,
        type,
        keyedHash(this.config.pepper, key),
        discordId,
        this.now(),
        deviceLimit,
        crypto.randomUUID(),
      );
    this.audit(
      "LICENSE_CREATED",
      { discord_id: discordId, licence_id: id },
      { type, deviceLimit },
    );
    return { licenceId: id, key };
  }
  checkLicence(l) {
    if (l && isRoleOnly(l) !== (this.config.requireLicence === false))
      fail("LICENSE_REQUIRED");
    if (!l) fail("LICENSE_REQUIRED");
    if (l.status !== "active") fail("LICENSE_REVOKED");
    if (l.expires_at !== null && l.expires_at <= this.now())
      fail("LICENSE_EXPIRED");
  }
  async identity(accessToken) {
    bounded(accessToken, 4096);
    return this.discord(accessToken);
  }
  async login(body, raw, headers, ip) {
    this.limit("login-ip:" + ip, 15, 60000);
    const c = this.metadata(body, ip);
    this.checkVersion(c);
    if (typeof body.publicKey !== "string" || body.publicKey.length > 256)
      fail("INVALID_REQUEST", 400);
    verifyProof(body.publicKey, "/v1/login", raw, headers, this.now(), this.db);
    let identity;
    try {
      identity = await this.identity(body.discordToken);
    } catch (e) {
      this.audit("LOGIN_FAILED", c, {
        reason: e.reason || "PROVIDER_UNAVAILABLE",
      });
      this.flagFailed(c);
      throw e;
    }
    c.discord_id = identity.user.id;
    this.limit("login-user:" + c.discord_id, 10, 60000);
    this.db
      .prepare(
        `INSERT INTO users(discord_id,username,role_active,first_seen,last_seen) VALUES (?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username,role_active=excluded.role_active,last_seen=excluded.last_seen`,
      )
      .run(
        c.discord_id,
        identity.user.username,
        Number(identity.roleActive),
        this.now(),
        this.now(),
      );
    try {
      return this.transaction(() => {
        const user = this.db
          .prepare("SELECT * FROM users WHERE discord_id=?")
          .get(c.discord_id);
        if (user.status !== "active") fail("ACCOUNT_DISABLED");
        if (this.config.requireDiscordRole !== false && !identity.roleActive)
          fail("ROLE_MISSING");
        let l;
        if (this.config.requireLicence === false) {
          const marker = roleOnlyMarker(c.discord_id);
          this.db
            .prepare(
              `INSERT INTO licences(licence_id,licence_type,key_hash,discord_id,created_at,device_limit,distribution_id)
       SELECT ?,'lifetime',?,?,?,2,? WHERE NOT EXISTS(SELECT 1 FROM licences WHERE key_hash=?)`,
            )
            .run(
              crypto.randomUUID(),
              marker,
              c.discord_id,
              this.now(),
              crypto.randomUUID(),
              marker,
            );
          l = this.db
            .prepare("SELECT * FROM licences WHERE key_hash=?")
            .get(marker);
        } else if (body.licenceKey) {
          bounded(body.licenceKey, 100);
          l = this.db
            .prepare("SELECT * FROM licences WHERE key_hash=?")
            .get(keyedHash(this.config.pepper, body.licenceKey));
          if (!l) fail("LICENSE_INVALID");
          if (l.discord_id && l.discord_id !== c.discord_id)
            fail("LICENSE_REVOKED");
        } else {
          l = this.db
            .prepare(
              "SELECT * FROM licences WHERE discord_id=? AND (key_hash IS NULL OR key_hash NOT LIKE 'role-only:%') ORDER BY CASE WHEN status='active' AND (expires_at IS NULL OR expires_at>?) THEN 0 ELSE 1 END,created_at DESC LIMIT 1",
            )
            .get(c.discord_id, this.now());
          // Only migrate a role holder who has no issued licence. Revoked/expired keys never become free lifetime access.
          if (!l && this.config.roleLifetime && identity.lifetimeEligible) {
            const issued = this.createLicence("lifetime", c.discord_id);
            l = this.db
              .prepare("SELECT * FROM licences WHERE licence_id=?")
              .get(issued.licenceId);
          }
        }
        c.licence_id = l?.licence_id;
        this.checkLicence(l);
        if (body.distributionId && body.distributionId !== l.distribution_id)
          fail("INVALID_DISTRIBUTION");
        let d = this.db
          .prepare("SELECT * FROM devices WHERE licence_id=? AND device_hash=?")
          .get(l.licence_id, c.device_hash);
        if (d && d.public_key !== body.publicKey) fail("DEVICE_MISMATCH");
        if (!d) {
          const n = this.db
            .prepare("SELECT count(*) AS n FROM devices WHERE licence_id=?")
            .get(l.licence_id).n;
          if (n >= l.device_limit) fail("DEVICE_LIMIT");
          this.db
            .prepare("INSERT INTO devices VALUES (?,?,?,?,?,?,?,?)")
            .run(
              l.licence_id,
              c.device_hash,
              body.publicKey,
              this.now(),
              this.now(),
              ip,
              ip,
              c.app_version,
            );
          this.audit(n ? "DEVICE_CHANGED" : "DEVICE_REGISTERED", c);
          if (n) this.audit("DEVICE_REGISTERED", c);
        }
        if (!l.activated_at) {
          const expires =
            l.licence_type === "weekly"
              ? this.now() + 7 * DAY
              : l.licence_type === "monthly"
                ? this.now() + 30 * DAY
                : null;
          this.db
            .prepare(
              "UPDATE licences SET discord_id=?,activated_at=?,expires_at=? WHERE licence_id=?",
            )
            .run(c.discord_id, this.now(), expires, l.licence_id);
        }
        this.db
          .prepare(
            "UPDATE devices SET last_seen=?,last_ip=?,app_version=? WHERE licence_id=? AND device_hash=?",
          )
          .run(this.now(), ip, c.app_version, l.licence_id, c.device_hash);
        // One active session per device. Browser reauthorization rotates its old sessions.
        this.db
          .prepare(
            "UPDATE sessions SET revoked=1,provider_token=? WHERE licence_id=? AND device_hash=?",
          )
          .run("", l.licence_id, c.device_hash);
        const access = token(),
          refresh = token(),
          id = crypto.randomUUID(),
          expires = Math.min(this.now() + 15 * 60000, identity.expiresAt),
          refreshExpires = Math.min(this.now() + 30 * DAY, identity.expiresAt);
        this.db
          .prepare(
            "INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .run(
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
            this.now(),
            this.now(),
            ip,
            c.windows_user,
            c.app_version,
            c.build_id,
          );
        this.audit("LOGIN_SUCCESS", c, { sessionId: id });
        l = this.db
          .prepare("SELECT * FROM licences WHERE licence_id=?")
          .get(l.licence_id);
        return {
          allowed: true,
          licence: publicLicence(l),
          session: access,
          refreshToken: refresh,
          expiresAt: expires,
          refreshExpiresAt: refreshExpires,
          minimumVersion: this.minimum(),
          distributionId: l.distribution_id,
          user: identity.user,
        };
      });
    } catch (e) {
      this.audit("LOGIN_FAILED", c, { reason: e.reason || "INTERNAL_ERROR" });
      if (
        [
          "DEVICE_LIMIT",
          "DEVICE_MISMATCH",
          "INVALID_DISTRIBUTION",
          "LICENSE_REVOKED",
        ].includes(e.reason)
      ) {
        this.audit(e.reason, c);
        this.flag(e.reason, c);
      }
      this.flagFailed(c);
      throw e;
    }
  }
  flagFailed(c) {
    const n = this.db
      .prepare(
        "SELECT count(*) AS n FROM audit WHERE event='LOGIN_FAILED' AND ip=? AND at>?",
      )
      .get(c.ip, this.now() - 600000).n;
    if (n >= 5) this.flag("REPEATED_LOGIN_FAILURE", c);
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
    const s = this.db
      .prepare(
        `SELECT * FROM sessions WHERE ${refresh ? "refresh_hash" : "access_hash"}=?`,
      )
      .get(hash(bearer));
    if (!s) {
      this.audit("INVALID_SESSION", c);
      fail("INVALID_SESSION", 401);
    }
    Object.assign(c, { discord_id: s.discord_id, licence_id: s.licence_id });
    this.limit("session:" + s.session_id, 120, 60000);
    const d = this.db
      .prepare("SELECT * FROM devices WHERE licence_id=? AND device_hash=?")
      .get(s.licence_id, s.device_hash);
    if (!d || s.device_hash !== c.device_hash) fail("DEVICE_MISMATCH");
    verifyProof(d.public_key, route, raw, headers, this.now(), this.db);
    if (s.revoked) {
      this.audit("SESSION_REVOKED", c);
      this.flag("SESSION_REVOKED", c);
      fail("SESSION_REVOKED", 401);
    }
    if ((refresh ? s.refresh_expires : s.access_expires) <= this.now())
      fail("SESSION_EXPIRED", 401);
    this.checkVersion(c);
    const user = this.db
      .prepare("SELECT * FROM users WHERE discord_id=?")
      .get(s.discord_id);
    if (user.status !== "active") fail("ACCOUNT_DISABLED");
    let l = this.db
      .prepare("SELECT * FROM licences WHERE licence_id=?")
      .get(s.licence_id);
    this.checkLicence(l);
    if (body.distributionId !== l.distribution_id) {
      this.audit("INVALID_DISTRIBUTION", c);
      this.flag("INVALID_DISTRIBUTION", c);
      fail("INVALID_DISTRIBUTION");
    }
    let verifiedUser = null;
    if (checkRole) {
      const providerToken = unseal(this.config.encryptionKey, s.provider_token);
      let promise = this.pending.get(s.discord_id);
      if (!promise) {
        promise = this.identity(providerToken);
        this.pending.set(s.discord_id, promise);
        promise
          .finally(() => {
            if (this.pending.get(s.discord_id) === promise)
              this.pending.delete(s.discord_id);
          })
          .catch(() => {});
      }
      const identity = await promise;
      if (identity.user.id !== s.discord_id) fail("INVALID_SESSION", 401);
      verifiedUser = identity.user;
      this.db
        .prepare("UPDATE users SET role_active=? WHERE discord_id=?")
        .run(Number(identity.roleActive), s.discord_id);
      if (this.config.requireDiscordRole !== false && !identity.roleActive) {
        this.audit("ROLE_REMOVED", c);
        this.revokeUser(s.discord_id);
        fail("ROLE_MISSING");
      }
    }
    // Re-read after network I/O so admin revocation cannot race a successful role response.
    const latest = this.db
      .prepare("SELECT * FROM sessions WHERE session_id=?")
      .get(s.session_id);
    if (!latest || latest.revoked) fail("SESSION_REVOKED", 401);
    if (
      this.db
        .prepare("SELECT status FROM users WHERE discord_id=?")
        .get(s.discord_id).status !== "active"
    )
      fail("ACCOUNT_DISABLED");
    l = this.db
      .prepare("SELECT * FROM licences WHERE licence_id=?")
      .get(s.licence_id);
    this.checkLicence(l);
    this.checkVersion(c);
    if (latest[refresh ? "refresh_hash" : "access_hash"] !== hash(bearer))
      fail("INVALID_SESSION", 401);
    this.db
      .prepare(
        "UPDATE sessions SET last_seen=?,ip=?,windows_user=?,app_version=?,build_id=? WHERE session_id=?",
      )
      .run(
        this.now(),
        ip,
        c.windows_user,
        c.app_version,
        c.build_id,
        s.session_id,
      );
    this.db
      .prepare(
        "UPDATE devices SET last_seen=?,last_ip=?,app_version=? WHERE licence_id=? AND device_hash=?",
      )
      .run(this.now(), ip, c.app_version, s.licence_id, s.device_hash);
    this.db
      .prepare("UPDATE users SET last_seen=? WHERE discord_id=?")
      .run(this.now(), s.discord_id);
    if (s.ip !== ip)
      this.audit("SESSION_IP_CHANGED", c, { sessionId: s.session_id });
    let result = {
      allowed: true,
      licence: publicLicence(l),
      expiresAt: latest.access_expires,
      minimumVersion: this.minimum(),
      distributionId: l.distribution_id,
      user: verifiedUser || {
        id: user.discord_id,
        username: user.username,
        avatar: "https://cdn.discordapp.com/embed/avatars/0.png",
      },
    };
    if (refresh) {
      const access = token(),
        nextRefresh = token(),
        expires = Math.min(this.now() + 15 * 60000, latest.refresh_expires);
      this.db
        .prepare(
          "UPDATE sessions SET access_hash=?,refresh_hash=?,access_expires=? WHERE session_id=?",
        )
        .run(hash(access), hash(nextRefresh), expires, s.session_id);
      this.audit("SESSION_REFRESHED", c, { sessionId: s.session_id });
      result = {
        ...result,
        session: access,
        refreshToken: nextRefresh,
        expiresAt: expires,
        refreshExpiresAt: latest.refresh_expires,
      };
    }
    return { result, context: c, session: s };
  }
  revokeUser(id) {
    this.db
      .prepare(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE discord_id=?",
      )
      .run(id);
    this.audit("SESSION_REVOKED", { discord_id: id }, { scope: "user" });
  }
  revokeLicence(id) {
    this.db
      .prepare(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE licence_id=?",
      )
      .run(id);
    this.audit("SESSION_REVOKED", { licence_id: id }, { scope: "licence" });
  }
  revokeSession(id) {
    const s = this.db
      .prepare("SELECT * FROM sessions WHERE session_id=?")
      .get(id);
    if (!s) fail("NOT_FOUND", 404);
    this.db
      .prepare(
        "UPDATE sessions SET revoked=1,provider_token='' WHERE session_id=?",
      )
      .run(id);
    this.audit("SESSION_REVOKED", s, { sessionId: id });
  }
  adminAction(body) {
    const id = bounded(body.id || "none", 100);
    switch (body.action) {
      case "create":
        return this.createLicence(
          body.type,
          body.discordId || null,
          body.deviceLimit ?? 2,
        );
      case "minimum":
        version(body.version);
        this.db
          .prepare("UPDATE settings SET value=? WHERE key=?")
          .run(body.version, "minimumVersion");
        break;
      case "revoke":
      case "disableLicence":
        if (
          !this.db.prepare("SELECT 1 FROM licences WHERE licence_id=?").get(id)
        )
          fail("NOT_FOUND", 404);
        this.db
          .prepare("UPDATE licences SET status=? WHERE licence_id=?")
          .run(body.action === "revoke" ? "revoked" : "disabled", id);
        this.revokeLicence(id);
        this.audit("LICENSE_REVOKED", { licence_id: id });
        break;
      case "extend": {
        if (!Number.isInteger(body.days) || body.days < 1 || body.days > 3650)
          fail("INVALID_REQUEST", 400);
        const l = this.db
          .prepare("SELECT * FROM licences WHERE licence_id=?")
          .get(id);
        if (!l || !l.activated_at || l.licence_type === "lifetime")
          fail("INVALID_REQUEST", 400);
        this.db
          .prepare("UPDATE licences SET expires_at=? WHERE licence_id=?")
          .run(Math.max(l.expires_at, this.now()) + body.days * DAY, id);
        break;
      }
      case "disableAccount":
      case "enableAccount":
        this.db
          .prepare("UPDATE users SET status=? WHERE discord_id=?")
          .run(body.action === "disableAccount" ? "disabled" : "active", id);
        if (body.action === "disableAccount") this.revokeUser(id);
        break;
      case "resetDevices":
        this.revokeLicence(id);
        this.db.prepare("DELETE FROM devices WHERE licence_id=?").run(id);
        this.audit("DEVICE_RESET", { licence_id: id });
        break;
      case "revokeSession":
        this.revokeSession(id);
        break;
      case "revokeUserSessions":
        this.revokeUser(id);
        break;
      case "revokeLicenceSessions":
        this.revokeLicence(id);
        break;
      case "resolveFlag":
        this.db
          .prepare("UPDATE flags SET resolved_at=? WHERE id=?")
          .run(this.now(), id);
        break;
      default:
        fail("INVALID_REQUEST", 400);
    }
    this.audit("ADMIN_ACTION", {}, { action: body.action, target: id });
    return { success: true };
  }
  overview(offset = 0, user = "") {
    const limit = 100;
    return {
      minimumVersion: this.minimum(),
      offset,
      limit,
      users: this.db
        .prepare(
          "SELECT * FROM users WHERE (?='' OR discord_id=?) ORDER BY last_seen DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
      licences: this.db
        .prepare(
          "SELECT licence_id,licence_type,discord_id,created_at,activated_at,expires_at,status,device_limit,distribution_id FROM licences WHERE (?='' OR discord_id=?) ORDER BY created_at DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
      devices: this.db
        .prepare(
          "SELECT d.licence_id,d.device_hash,d.first_seen,d.last_seen,d.first_ip,d.last_ip,d.app_version FROM devices d JOIN licences l ON l.licence_id=d.licence_id WHERE (?='' OR l.discord_id=?) ORDER BY d.last_seen DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
      sessions: this.db
        .prepare(
          "SELECT session_id,discord_id,licence_id,device_hash,access_expires,refresh_expires,revoked,created_at,last_seen,ip,windows_user,app_version,build_id FROM sessions WHERE (?='' OR discord_id=?) ORDER BY last_seen DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
      flags: this.db
        .prepare(
          "SELECT * FROM flags WHERE (?='' OR discord_id=?) ORDER BY last_seen DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
      audit: this.db
        .prepare(
          "SELECT * FROM audit WHERE (?='' OR discord_id=?) ORDER BY id DESC LIMIT ? OFFSET ?",
        )
        .all(user, user, limit, offset),
    };
  }
  prune() {
    const cutoff = this.now() - this.config.retentionDays * DAY;
    this.db.prepare("DELETE FROM audit WHERE at<?").run(cutoff);
    this.db
      .prepare(
        "DELETE FROM flags WHERE resolved_at IS NOT NULL AND resolved_at<?",
      )
      .run(cutoff);
    this.db
      .prepare(
        "DELETE FROM sessions WHERE last_seen<? AND (revoked=1 OR refresh_expires<?)",
      )
      .run(cutoff, this.now());
    this.db.prepare("DELETE FROM nonces WHERE expires<?").run(this.now());
    this.db.prepare("DELETE FROM limits WHERE expires<?").run(this.now());
    this.db
      .prepare("DELETE FROM admin_sessions WHERE expires<?")
      .run(this.now());
  }
  close() {
    this.db.close();
  }
}
