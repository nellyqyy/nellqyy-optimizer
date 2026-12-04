import {
  communityRequest,
  createKeyBatch,
  bulkLicences,
  publicProfile,
} from "./community.js";
import { loadConfig } from "./config.js";
import { Entitlements } from "./store.js";
import {
  createDiscord,
  deliverWebhook,
  securityAlert,
} from "../../server/discord.js";
import {
  token,
  hash,
  keyedHash,
  equal,
  fail,
  checkTotp,
  bounded,
} from "../../server/security.js";
const cookieName = "__Host-sqadmin";
const baseHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const assets = {
  "/admin": "/admin/index.html",
  "/admin/": "/admin/index.html",
  "/admin/app.js": "/admin/app.js",
  "/admin/style.css": "/admin/style.css",
};
const json = (status, value, extra = {}) =>
  Response.json(value, { status, headers: { ...baseHeaders, ...extra } });
async function readBody(req) {
  if (Number(req.headers.get("content-length") || 0) > 16384)
    fail("REQUEST_TOO_LARGE", 413);
  const reader = req.body?.getReader();
  if (!reader) fail("INVALID_JSON", 400);
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16384) {
        await reader.cancel();
        fail("REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  let raw, body;
  try {
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    body = JSON.parse(raw);
  } catch {
    fail("INVALID_JSON", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    fail("INVALID_REQUEST", 400);
  return { raw, body };
}
export function createHandler(options = {}) {
  return async (req, env, ctx = { waitUntil: () => {} }) => {
    try {
      const config = loadConfig(env),
        url = new URL(req.url),
        route = url.pathname;
      if (url.protocol !== "https:") fail("HTTPS_REQUIRED", 400);
      if (url.origin !== config.origin) fail("INVALID_HOST", 400);
      // Cloudflare overwrites this header at the edge; do not trust X-Real-IP
      // or forwarded headers supplied directly by a client.
      const ip = (req.headers.get("cf-connecting-ip") || "unknown").slice(
        0,
        64,
      );
      const service = new Entitlements(config, env.DB, {
        discord: createDiscord(config),
        alert: securityAlert(config),
        waitUntil: (p) => ctx.waitUntil(p),
        ...options,
      });
      const now = service.now;
      if (req.method === "GET" && assets[route]) {
        const asset = await env.ASSETS.fetch(
          new Request(new URL(assets[route], url), { method: "GET" }),
        );
        return new Response(asset.body, {
          status: asset.status,
          headers: { ...Object.fromEntries(asset.headers), ...baseHeaders },
        });
      }
      await service.limit("ip:" + ip, 300, 60000);
      if (route === "/" && req.method === "GET")
        return new Response(null, {
          status: 302,
          headers: { ...baseHeaders, Location: "/admin" },
        });
      if (route.startsWith("/profiles/") && req.method === "GET") {
        const id = route.slice(10);
        if (!/^[0-9a-f-]{36}$/.test(id)) fail("NOT_FOUND", 404);
        const p = await service.one(
          "SELECT id,name,author,game,description,hardware FROM community_profiles WHERE id=? AND hidden=0",
          id,
        );
        if (!p) fail("NOT_FOUND", 404);
        return new Response(publicProfile(p), {
          headers: {
            ...baseHeaders,
            "Content-Type": "text/html; charset=utf-8",
          },
        });
      }
      if (route === "/health" && req.method === "GET") {
        await service.one("SELECT 1 FROM settings LIMIT 1");
        return json(200, { ok: true });
      }
      if (route === "/v1/policy" && req.method === "GET")
        return json(200, { minimumVersion: await service.minimum() });
      async function admin() {
        const cookie = (req.headers.get("cookie") || "")
          .split(";")
          .map((x) => x.trim())
          .find((x) => x.startsWith(cookieName + "="))
          ?.slice(cookieName.length + 1);
        if (!cookie || !/^[-\w]{43}$/.test(cookie))
          fail("ADMIN_LOGIN_REQUIRED", 401);
        const session = await service.one(
          "SELECT * FROM admin_sessions WHERE token_hash=?",
          hash(cookie),
        );
        if (!session || session.expires <= now())
          fail("ADMIN_LOGIN_REQUIRED", 401);
        return { cookie, csrf: keyedHash(config.pepper, "csrf:" + cookie) };
      }
      if (route === "/admin/api/challenge" && req.method === "GET")
        return json(200, { salt: config.passwordSalt });
      if (route === "/admin/api/session" && req.method === "GET")
        return json(200, { csrf: (await admin()).csrf });
      if (route === "/admin/api/community" && req.method === "GET") {
        await admin();
        return json(200, {
          profiles: await service.all(
            "SELECT p.id,p.name,p.author,p.game,p.hidden,p.created_at,p.description,p.hardware,count(r.user_id) reports,group_concat(r.reason, char(10)) report_reasons FROM community_profiles p LEFT JOIN community_reports r ON r.profile_id=p.id GROUP BY p.id ORDER BY reports DESC,p.created_at DESC LIMIT 100",
          ),
          batches: await service.all(
            "SELECT * FROM key_batches ORDER BY created_at DESC LIMIT 100",
          ),
        });
      }
      if (route === "/admin/api/overview" && req.method === "GET") {
        await admin();
        const offset = Number(url.searchParams.get("offset") || 0),
          user = url.searchParams.get("user") || "";
        if (
          !Number.isInteger(offset) ||
          offset < 0 ||
          offset > 1000000 ||
          (user && !/^\d{16,22}$/.test(user))
        )
          fail("INVALID_REQUEST", 400);
        return json(200, await service.overview(offset, user));
      }
      if (req.method !== "POST") fail("NOT_FOUND", 404);
      if (
        req.headers.get("content-type")?.split(";")[0].trim() !==
        "application/json"
      )
        fail("INVALID_CONTENT_TYPE", 415);
      if (
        req.headers.has("origin") &&
        req.headers.get("origin") !== config.origin
      )
        fail("INVALID_ORIGIN", 403);
      const { raw, body } = await readBody(req),
        headers = Object.fromEntries(req.headers);
      if (route === "/admin/api/login") {
        if (req.headers.get("origin") !== config.origin)
          fail("CSRF_REJECTED", 403);
        await service.limit("admin-login:" + ip, 5, 15 * 60000);
        await service.limit("admin-global", 25, 15 * 60000);
        // The browser derives scrypt(N=32768,r=8,p=1,64 bytes). The Worker
        // stores only SHA256(derived bytes), so password stretching stays off
        // the 10ms free Worker CPU budget. This is a TLS password credential,
        // not a zero-knowledge protocol; never log or persist passwordProof.
        if (
          typeof body.passwordProof !== "string" ||
          !/^[a-f0-9]{128}$/.test(body.passwordProof) ||
          !equal(
            hash(Buffer.from(body.passwordProof, "hex")),
            config.passwordVerifier,
          ) ||
          !checkTotp(config.totpSecret, body.totp, now())
        ) {
          await service.audit("ADMIN_LOGIN_FAILED", { ip });
          fail("ADMIN_LOGIN_FAILED", 401);
        }
        await service.consumeNonce(
          "admin-totp:" + hash(body.totp),
          90000,
          "ADMIN_LOGIN_FAILED",
        );
        const value = token();
        await env.DB.batch([
          service.q(
            "INSERT INTO admin_sessions VALUES (?,?)",
            hash(value),
            now() + 3600000,
          ),
          service.auditStatement("ADMIN_LOGIN_SUCCESS", { ip }),
        ]);
        return json(
          200,
          { csrf: keyedHash(config.pepper, "csrf:" + value) },
          {
            "Set-Cookie": `${cookieName}=${value}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600`,
          },
        );
      }
      if (route.startsWith("/admin/api/")) {
        const a = await admin();
        if (
          headers.origin !== config.origin ||
          !equal(headers["x-csrf-token"] || "", a.csrf)
        )
          fail("CSRF_REJECTED", 403);
        await service.limit("admin-write:" + hash(a.cookie), 60, 60000);
        if (route === "/admin/api/logout") {
          await service.run(
            "DELETE FROM admin_sessions WHERE token_hash=?",
            hash(a.cookie),
          );
          return json(
            200,
            { success: true },
            {
              "Set-Cookie": `${cookieName}=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
            },
          );
        }
        if (route === "/admin/api/batch")
          return json(200, await createKeyBatch(service, body));
        if (route === "/admin/api/bulk")
          return json(200, await bulkLicences(service, body));
        if (route === "/admin/api/moderate") {
          if (typeof body.id !== "string" || typeof body.hidden !== "boolean")
            fail("INVALID_REQUEST", 400);
          await env.DB.batch([
            service.q(
              "UPDATE community_profiles SET hidden=? WHERE id=?",
              Number(body.hidden),
              body.id,
            ),
            service.auditStatement(
              "PROFILE_MODERATED",
              {},
              { id: body.id, hidden: body.hidden },
            ),
          ]);
          return json(200, { success: true });
        }
        if (route === "/admin/api/action")
          return json(200, await service.adminAction(body));
        fail("NOT_FOUND", 404);
      }
      if (route === "/v1/login")
        return json(200, await service.login(body, raw, headers, ip));
      if (
        ![
          "/v1/validate",
          "/v1/refresh",
          "/v1/logout",
          "/v1/feedback",
          "/v1/security-event",
          "/v1/community",
        ].includes(route)
      )
        fail("NOT_FOUND", 404);
      const a = await service.authorize(route, body, raw, headers, ip, {
        refresh: route === "/v1/refresh",
        checkRole: route !== "/v1/logout",
      });
      if (route === "/v1/community")
        return json(200, await communityRequest(service, body, a));
      if (route === "/v1/logout") {
        await service.revokeSession(a.session.session_id);
        return json(200, { success: true });
      }
      if (route === "/v1/feedback") {
        await service.limit("feedback:" + a.context.discord_id, 1, 60000);
        if (!config.feedbackWebhook) fail("FEEDBACK_NOT_CONFIGURED", 503);
        if (
          !["Bug", "Suggestion", "Other"].includes(body.category) ||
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
        return json(200, { success: true });
      }
      if (route === "/v1/security-event") {
        if (
          !["TAMPER_CHECK_FAILED", "UPDATE_VERIFICATION_FAILED"].includes(
            body.event,
          )
        )
          fail("INVALID_REQUEST", 400);
        await service.limit(
          "security-event:" + a.context.discord_id,
          2,
          15 * 60000,
        );
        await service.audit(body.event, a.context, {
          source: "client-reported; not independent attestation",
        });
        await service.flag(body.event, a.context);
        return json(200, { success: true });
      }
      return json(200, a.result);
    } catch (e) {
      return json(
        e.status || 503,
        {
          allowed: false,
          reason: e.reason || "SERVICE_UNAVAILABLE",
          ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}),
        },
        e.retryAfter ? { "Retry-After": String(e.retryAfter) } : {},
      );
    }
  };
}
export default {
  fetch: createHandler(),
  async scheduled(_event, env, ctx) {
    const config = loadConfig(env);
    ctx.waitUntil(new Entitlements(config, env.DB).prune());
  },
};
