import http from "node:http";
import fs from "node:fs";
import { Entitlements } from "./store.js";
import { createDiscord, deliverWebhook, securityAlert } from "./discord.js";
import {
  token,
  hash,
  keyedHash,
  equal,
  fail,
  passwordOK,
  checkTotp,
  bounded,
} from "./security.js";
const assets = {
  "/admin": ["index.html", "text/html"],
  "/admin/": ["index.html", "text/html"],
  "/admin/app.js": ["app.js", "text/javascript"],
  "/admin/style.css": ["style.css", "text/css"],
};
export function createServer(config, options = {}) {
  const service = new Entitlements(config, {
    database: config.database,
    discord: createDiscord(config),
    alert: securityAlert(config),
    ...options,
  });
  const now = service.now;
  const cookieName = "__Host-sqadmin";
  function admin(req) {
    const cookie = (req.headers.cookie || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1);
    if (!cookie || !/^[-\w]{43}$/.test(cookie))
      fail("ADMIN_LOGIN_REQUIRED", 401);
    const session = service.db
      .prepare("SELECT * FROM admin_sessions WHERE token_hash=?")
      .get(hash(cookie));
    if (!session || session.expires <= now()) fail("ADMIN_LOGIN_REQUIRED", 401);
    return { cookie, csrf: keyedHash(config.pepper, "csrf:" + cookie) };
  }
  function csrf(req) {
    const s = admin(req);
    if (
      req.headers.origin !== config.origin ||
      !equal(req.headers["x-csrf-token"] || "", s.csrf)
    )
      fail("CSRF_REJECTED", 403);
    return s;
  }
  function reply(res, status, value) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(value));
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    let ip = req.socket.remoteAddress || "unknown";
    const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip),
      trusted = config.trustProxy && loopback;
    if (trusted && req.headers["x-real-ip"])
      ip = String(req.headers["x-real-ip"]).slice(0, 64);
    try {
      if (
        !options.allowTestHttp &&
        !req.socket.encrypted &&
        !(trusted && req.headers["x-forwarded-proto"] === "https")
      )
        fail("HTTPS_REQUIRED", 400);
      if (
        req.headers.host !== new URL(config.origin).host &&
        !options.allowTestHttp
      )
        fail("INVALID_HOST", 400);
      service.limit("ip:" + ip, 300, 60000);
      const url = new URL(req.url, "https://local.invalid"),
        route = url.pathname;
      if (req.method === "GET" && assets[route]) {
        const [file, type] = assets[route];
        res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
        return res.end(
          fs.readFileSync(new URL("./public/" + file, import.meta.url)),
        );
      }
      if (route === "/v1/policy" && req.method === "GET")
        return reply(res, 200, { minimumVersion: service.minimum() });
      if (route === "/health" && req.method === "GET")
        return reply(res, 200, { ok: true });
      if (route === "/admin/api/session" && req.method === "GET") {
        const s = admin(req);
        return reply(res, 200, { csrf: s.csrf });
      }
      if (route === "/admin/api/overview" && req.method === "GET") {
        admin(req);
        const offset = Number(url.searchParams.get("offset") || 0);
        if (!Number.isInteger(offset) || offset < 0 || offset > 1000000)
          fail("INVALID_REQUEST", 400);
        const user = url.searchParams.get("user") || "";
        if (user && !/^\d{16,22}$/.test(user)) fail("INVALID_REQUEST", 400);
        return reply(res, 200, service.overview(offset, user));
      }
      if (req.method !== "POST") fail("NOT_FOUND", 404);
      if (req.headers["content-type"]?.split(";")[0] !== "application/json")
        fail("INVALID_CONTENT_TYPE", 415);
      if (req.headers.origin && req.headers.origin !== config.origin)
        fail("INVALID_ORIGIN", 403);
      let raw = "",
        size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16384) fail("REQUEST_TOO_LARGE", 413);
        raw += chunk.toString("utf8");
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        fail("INVALID_JSON", 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        fail("INVALID_REQUEST", 400);
      if (route === "/admin/api/login") {
        if (req.headers.origin !== config.origin) fail("CSRF_REJECTED", 403);
        service.limit("admin-login:" + ip, 5, 15 * 60000);
        service.limit("admin-global", 25, 15 * 60000);
        if (
          !passwordOK(body.password, config.passwordHash) ||
          !checkTotp(config.totpSecret, body.totp, now())
        ) {
          service.audit("ADMIN_LOGIN_FAILED", { ip });
          fail("ADMIN_LOGIN_FAILED", 401);
        }
        // A valid TOTP is single use, including across restarts and concurrent clients.
        const otp = "admin-totp:" + hash(body.totp);
        if (
          service.db
            .prepare("SELECT 1 FROM nonces WHERE id=? AND expires>?")
            .get(otp, now())
        )
          fail("ADMIN_LOGIN_FAILED", 401);
        service.db
          .prepare("INSERT OR REPLACE INTO nonces VALUES (?,?)")
          .run(otp, now() + 90000);
        const value = token();
        service.db
          .prepare("INSERT INTO admin_sessions VALUES (?,?)")
          .run(hash(value), now() + 3600000);
        service.audit("ADMIN_LOGIN_SUCCESS", { ip });
        res.setHeader(
          "Set-Cookie",
          `${cookieName}=${value}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600`,
        );
        return reply(res, 200, {
          csrf: keyedHash(config.pepper, "csrf:" + value),
        });
      }
      if (route.startsWith("/admin/api/")) {
        const a = csrf(req);
        service.limit("admin-write:" + hash(a.cookie), 60, 60000);
        if (route === "/admin/api/logout") {
          service.db
            .prepare("DELETE FROM admin_sessions WHERE token_hash=?")
            .run(hash(a.cookie));
          res.setHeader(
            "Set-Cookie",
            `${cookieName}=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
          );
          return reply(res, 200, { success: true });
        }
        if (route === "/admin/api/action")
          return reply(
            res,
            200,
            service.transaction(() => service.adminAction(body)),
          );
        fail("NOT_FOUND", 404);
      }
      if (route === "/v1/login")
        return reply(res, 200, await service.login(body, raw, req.headers, ip));
      if (
        ![
          "/v1/validate",
          "/v1/refresh",
          "/v1/logout",
          "/v1/feedback",
          "/v1/security-event",
        ].includes(route)
      )
        fail("NOT_FOUND", 404);
      const a = await service.authorize(route, body, raw, req.headers, ip, {
        refresh: route === "/v1/refresh",
        checkRole: route !== "/v1/logout",
      });
      if (route === "/v1/logout") {
        service.revokeSession(a.session.session_id);
        return reply(res, 200, { success: true });
      }
      if (route === "/v1/feedback") {
        service.limit("feedback:" + a.context.discord_id, 1, 60000);
        if (!config.feedbackWebhook) fail("FEEDBACK_NOT_CONFIGURED", 503);
        if (!["Bug", "Suggestion", "Other"].includes(body.category))
          fail("INVALID_REQUEST", 400);
        if (
          typeof body.message !== "string" ||
          body.message.trim().length < 10 ||
          body.message.length > 2500
        )
          fail("INVALID_REQUEST", 400);
        bounded(body.game, 40);
        await (options.webhook || deliverWebhook)(config.feedbackWebhook, {
          username: "Silent x Qxck Feedback",
          allowed_mentions: { parse: [] },
          embeds: [
            {
              title: `${body.category} · ${body.game}`,
              description: body.message,
              footer: {
                text: `App ${a.context.app_version} · User-submitted report`,
              },
            },
          ],
        });
        return reply(res, 200, { success: true });
      }
      if (route === "/v1/security-event") {
        if (
          !["TAMPER_CHECK_FAILED", "UPDATE_VERIFICATION_FAILED"].includes(
            body.event,
          )
        )
          fail("INVALID_REQUEST", 400);
        service.limit("security-event:" + a.context.discord_id, 2, 15 * 60000);
        service.audit(body.event, a.context, {
          source: "client-reported; not independent attestation",
        });
        service.flag(body.event, a.context);
        return reply(res, 200, { success: true });
      }
      return reply(res, 200, a.result);
    } catch (e) {
      if (!res.headersSent)
        reply(res, e.status || 500, {
          allowed: false,
          reason: e.reason || "INTERNAL_ERROR",
          ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}),
        });
      else res.end();
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.maxRequestsPerSocket = 100;
  return { server, service };
}
