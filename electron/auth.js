import { accessPolicy } from "../shared/access-policy.js";
import { accountView } from "../shared/account.js";
import { callbackPage } from "./callbackPage.js";
import { app, safeStorage, shell } from "electron";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import os from "node:os";
import { createEntitlementClient } from "./core/entitlement-client.js";
import { createDeviceIdentity } from "./device-identity.js";
import { atomicWrite } from "./core/files.js";

export const ROLE_CHECK_INTERVAL = 60_000;
const ATTEMPT_LIFETIME = 5 * 60_000;
const errorWithStatus = (message, status) =>
  Object.assign(new Error(message), { status });

// Preserve the system-browser Discord/loopback flow. The backend alone authorizes access.
export function createAuth(config, getWindow, dependencies = {}) {
  const policy = accessPolicy(config);
  const scopes = policy.requireDiscordRole
    ? ["identify", "guilds.members.read"]
    : ["identify"];
  const client = createEntitlementClient({
    config,
    device: dependencies.device || createDeviceIdentity(),
    version: app.getVersion(),
    windowsUser: os.userInfo().username,
    ...dependencies,
  });
  let session = null,
    verifiedAt = 0,
    pending = null,
    receiver = null;
  let restorePromise = null,
    validationPromise = null,
    accessPromise = null,
    revision = 0;
  let monitor = null,
    blockedUntil = 0,
    transientFailures = 0,
    metadataCheckedAt = 0;
  let accessStatus = { state: "signed-out", message: "", retryAt: 0 };
  function publishStatus(value) {
    accessStatus = value;
    notify("discord-auth-status", value);
  }
  function cooldownError() {
    return Object.assign(
      errorWithStatus(
        `Discord verification is paused. Retry in ${Math.max(1, Math.ceil((blockedUntil - Date.now()) / 1000))} seconds.`,
        429,
      ),
      { retryAt: blockedUntil },
    );
  }
  function stopMonitor() {
    clearTimeout(monitor);
    monitor = null;
  }
  function scheduleMonitor(delay = ROLE_CHECK_INTERVAL) {
    stopMonitor();
    monitor = setTimeout(
      async () => {
        monitor = null;
        try {
          await checkAccess(true);
        } catch {
          /* Transient errors pause changes; confirmed revocation signs out. */
        }
      },
      Math.max(1000, delay),
    );
    monitor.unref?.();
  }
  async function checkAccess(force = false) {
    if (blockedUntil > Date.now()) throw cooldownError();
    if (accessPromise) return accessPromise;
    accessPromise = (async () => {
      const before = revision;
      try {
        if (
          !force &&
          session &&
          verifiedAt &&
          Date.now() - verifiedAt < ROLE_CHECK_INTERVAL &&
          session.expiresAt > Date.now()
        )
          return;
        await validate();
        if (before === revision) scheduleMonitor();
      } catch (error) {
        if (before === revision) {
          if ([401, 403].includes(error.status)) {
            verifiedAt = 0;
            stopMonitor();
            publishStatus({
              state: "signed-out",
              message: error.message,
              retryAt: 0,
            });
            notify("discord-auth-required", error.message);
          } else {
            transientFailures++;
            blockedUntil = Math.max(
              blockedUntil,
              Date.now() +
                Math.min(
                  300_000,
                  15_000 * 2 ** Math.min(transientFailures - 1, 5),
                ),
            );
            publishStatus({
              state: "retrying",
              message: error.message,
              retryAt: blockedUntil,
            });
            if (session) scheduleMonitor(blockedUntil - Date.now());
          }
        }
        throw error;
      }
    })();
    try {
      return await accessPromise;
    } finally {
      accessPromise = null;
    }
  }
  const sessionFile = () =>
    path.join(app.getPath("documents"), ".nellqyy-optimizer", "session.bin");
  const notify = (channel, data) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send(channel, data);
  };

  function settings() {
    for (const key of policy.requireDiscordRole
      ? ["clientId", "guildId", "requiredRoleId"]
      : ["clientId"]) {
      if (!/^\d{16,22}$/.test(config[key] || ""))
        throw new Error(
          `Set the public ${key} in desktop-config.json. No bot token is needed.`,
        );
    }
    const redirect = new URL(config.redirectUri);
    if (redirect.href !== "http://127.0.0.1:52425/callback") {
      throw new Error(
        "Use http://127.0.0.1:52425/callback as the redirect URI in desktop-config.json and Discord OAuth2 settings.",
      );
    }
    return redirect;
  }

  async function verifyToken(accessToken, known = null, licenceKey = "") {
    try {
      return known
        ? await client.validate(known)
        : await client.login(accessToken, licenceKey);
    } catch (error) {
      if (error.retryAt) blockedUntil = Math.max(blockedUntil, error.retryAt);
      throw error;
    }
  }

  function save(value) {
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" &&
        safeStorage.getSelectedStorageBackend() === "basic_text")
    ) {
      throw new Error(
        "Secure session storage is unavailable. Windows encryption is required to remember your login.",
      );
    }
    atomicWrite(
      sessionFile(),
      safeStorage.encryptString(JSON.stringify(value)),
    );
    if (process.platform === "win32")
      execFile(
        "attrib.exe",
        ["+h", path.dirname(sessionFile())],
        { windowsHide: true },
        () => {},
      );
  }

  function clearSaved() {
    stopMonitor();
    session = null;
    verifiedAt = 0;
    metadataCheckedAt = 0;
    publishStatus({ state: "signed-out", message: "", retryAt: 0 });
    fs.rmSync(sessionFile(), { force: true });
  }

  async function validate() {
    if (validationPromise) return validationPromise;
    const current = session,
      attemptRevision = revision;
    if (!current) throw errorWithStatus("Sign in with Discord first.", 401);
    validationPromise = (async () => {
      try {
        const checked = await verifyToken(current.accessToken, current);
        if (attemptRevision !== revision)
          throw new Error("Sign-in was cancelled.");
        // Refresh the encrypted file only when its contents actually change.
        if (JSON.stringify(checked) !== JSON.stringify(current)) save(checked);
        session = checked;
        verifiedAt = Date.now();
        blockedUntil = 0;
        transientFailures = 0;
        publishStatus({
          state: "verified",
          message: "Server access verified.",
          retryAt: 0,
        });
        return checked.user;
      } catch (error) {
        if (attemptRevision === revision && [401, 403].includes(error.status))
          clearSaved();
        throw error;
      }
    })();
    try {
      return await validationPromise;
    } finally {
      validationPromise = null;
    }
  }

  async function restore() {
    if (blockedUntil > Date.now())
      return {
        user: null,
        error: cooldownError().message,
        retryAt: blockedUntil,
      };
    if (restorePromise) return restorePromise;
    restorePromise = (async () => {
      if (!session) {
        if (!fs.existsSync(sessionFile())) return { user: null };
        try {
          session = JSON.parse(
            safeStorage.decryptString(fs.readFileSync(sessionFile())),
          );
        } catch {
          clearSaved();
          return {
            user: null,
            error:
              "Saved login could not be opened. Sign in again on this Windows account.",
          };
        }
      }
      try {
        await checkAccess(true);
        return { user: session.user };
      } catch (error) {
        return { user: null, error: error.message, retryAt: blockedUntil };
      }
    })();
    try {
      return await restorePromise;
    } finally {
      restorePromise = null;
    }
  }

  function closeReceiver() {
    if (!receiver) return;
    const previous = receiver;
    receiver = null;
    previous.close();
    previous.closeIdleConnections?.();
  }
  function cancelAttempt() {
    if (pending) clearTimeout(pending.timer);
    pending = null;
    closeReceiver();
  }

  async function start(payload = {}) {
    client.endpoint();
    const licenceKey = policy.requireLicence ? payload.licenceKey || "" : "";
    if (typeof licenceKey !== "string" || licenceKey.length > 100)
      throw Error("Invalid licence key.");
    if (blockedUntil > Date.now()) throw cooldownError();
    const redirect = settings();
    // Serialize button double-clicks; a valid current attempt is replaced only
    // after the local listener has opened or failed.
    if (pending?.starting) return { success: true };
    cancelAttempt();
    const attempt = {
      state: crypto.randomBytes(32).toString("hex"),
      expires: Date.now() + ATTEMPT_LIFETIME,
      revision: ++revision,
      starting: true,
      consumed: false,
      timer: null,
      licenceKey,
    };
    pending = attempt;
    try {
      await listen(redirect);
      if (pending !== attempt) throw new Error("Sign-in was cancelled.");
      attempt.starting = false;
      attempt.timer = setTimeout(() => {
        if (pending !== attempt) return;
        revision++;
        cancelAttempt();
        notify(
          "discord-auth-error",
          "Discord sign-in timed out. Click Continue with Discord to try again.",
        );
      }, ATTEMPT_LIFETIME);
      attempt.timer.unref?.();
      const url = new URL("https://discord.com/oauth2/authorize");
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirect.href,
        response_type: "token",
        scope: scopes.join(" "),
        state: attempt.state,
      }).toString();
      await shell.openExternal(url.href);
      return { success: true };
    } catch (error) {
      if (pending === attempt) cancelAttempt();
      throw error;
    }
  }

  function listen(redirect) {
    return new Promise((resolve, reject) => {
      const local = http.createServer((req, res) => {
        handleCallback(req, res, redirect).catch(() => {
          if (!res.headersSent)
            reply(res, 500, {
              success: false,
              error: "Sign-in failed. Retry from the app.",
            });
          else res.end();
        });
      });
      receiver = local;
      local.requestTimeout = 10_000;
      local.headersTimeout = 10_000;
      local.keepAliveTimeout = 1000;
      local.on("error", () => {
        if (receiver === local) receiver = null;
        reject(
          new Error(
            "The local Discord callback port 52425 is unavailable. Close any other optimizer instance, then retry.",
          ),
        );
      });
      local.listen(Number(redirect.port), "127.0.0.1", resolve);
    });
  }

  async function handleCallback(req, res, redirect) {
    if (req.headers.host !== redirect.host)
      return reply(res, 400, {
        success: false,
        error: "Invalid callback host.",
      });
    if (req.method === "GET" && req.url === "/callback") {
      if (!pending || pending.expires < Date.now())
        return reply(res, 400, {
          success: false,
          error: "Start sign-in from the optimizer first.",
        });
      const nonce = crypto.randomBytes(24).toString("base64");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
      });
      return res.end(callbackPage(nonce));
    }
    if (req.method !== "POST" || req.url !== "/complete")
      return reply(res, 404, { success: false, error: "Not found." });
    // Some browsers omit Origin for same-origin fetches. Fetch Metadata is
    // browser-controlled; never use this fallback for a mismatching Origin.
    const sameOrigin =
      req.headers.origin === redirect.origin ||
      (req.headers.origin === undefined &&
        req.headers["sec-fetch-site"] === "same-origin");
    if (
      !sameOrigin ||
      req.headers["content-type"]?.split(";")[0] !== "application/json"
    ) {
      return reply(res, 403, {
        success: false,
        error: "Invalid callback origin.",
      });
    }
    let body = "",
      size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192)
        return reply(res, 413, {
          success: false,
          error: "Callback is too large.",
        });
      body += chunk.toString("utf8");
    }
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return reply(res, 400, { success: false, error: "Invalid callback." });
    }
    const attempt = pending;
    if (
      !attempt ||
      attempt.consumed ||
      attempt.expires < Date.now() ||
      typeof payload.state !== "string" ||
      payload.state !== attempt.state
    ) {
      return reply(res, 400, {
        success: false,
        error:
          "This sign-in request expired or could not be verified. Retry from the app.",
      });
    }
    attempt.consumed = true;
    try {
      if (payload.error)
        throw new Error("Discord sign-in was cancelled. You can try again.");
      if (payload.tokenType?.toLowerCase() !== "bearer")
        throw new Error("Discord did not return a supported login token.");
      const checked = await verifyToken(
        payload.accessToken,
        null,
        attempt.licenceKey,
      );
      if (pending !== attempt || revision !== attempt.revision) {
        await client.logout(checked).catch(() => {});
        throw new Error("Sign-in was cancelled.");
      }
      save(checked);
      session = checked;
      verifiedAt = Date.now();
      blockedUntil = 0;
      transientFailures = 0;
      publishStatus({
        state: "verified",
        message: "Server access verified.",
        retryAt: 0,
      });
      scheduleMonitor();
      notify("discord-auth-success", checked.user); // Never send OAuth tokens to the renderer.
      reply(res, 200, { success: true });
      const win = getWindow();
      if (win && !win.isDestroyed()) {
        if (win.isMinimized?.()) win.restore();
        win.show();
        win.focus();
      }
    } catch (error) {
      if (pending === attempt) notify("discord-auth-error", error.message);
      reply(res, 400, { success: false, error: error.message });
    } finally {
      if (pending === attempt) cancelAttempt();
    }
  }

  return {
    restore,
    start,
    async account() {
      await checkAccess(true);
      return accountView(session, verifiedAt);
    },
    minimumVersion: () => client.minimumVersion(),
    status: () => ({ ...accessStatus, retryAt: blockedUntil }),
    async logout() {
      revision++;
      cancelAttempt();
      const previous = session;
      clearSaved();
      try {
        await client.logout(previous);
        return { success: true };
      } catch {
        return {
          success: false,
          error:
            "Signed out locally. The server could not be reached to revoke this session; contact support to revoke it remotely.",
        };
      }
    },
    // All callers share a short-lived membership check and any pending request.
    assertAuthorized: () => checkAccess(true),
    async community(payload) {
      if (blockedUntil > Date.now()) throw cooldownError();
      if (!session || session.expiresAt <= Date.now() + 30000)
        await checkAccess();
      const before = revision;
      try {
        return await client.request("/v1/community", payload, session);
      } catch (error) {
        if (before === revision) {
          if (
            [401, 403].includes(error.status) &&
            [
              "INVALID_SESSION",
              "SESSION_REVOKED",
              "SESSION_EXPIRED",
              "ROLE_MISSING",
              "LICENSE_REVOKED",
              "LICENSE_EXPIRED",
              "ACCOUNT_DISABLED",
              "DEVICE_MISMATCH",
              "DISCORD_LOGIN_EXPIRED",
            ].includes(error.reason)
          )
            clearSaved();
          else if (
            error.status === 429 ||
            error.reason === "PROVIDER_UNAVAILABLE"
          ) {
            blockedUntil = Math.max(
              blockedUntil,
              error.retryAt || Date.now() + 60000,
            );
            publishStatus({
              state: "retrying",
              message: error.message,
              retryAt: blockedUntil,
            });
            scheduleMonitor(blockedUntil - Date.now());
          }
        }
        throw error;
      }
    },
    async sendFeedback(payload) {
      await checkAccess(true);
      return client.feedback(session, payload);
    },
    async reportSecurityEvent(event) {
      if (session)
        await client.request("/v1/security-event", { event }, session);
    },
    // Read-only tools use the last successful check; the main-process monitor
    // locks the UI and clears this cache if Discord cannot verify access.
    async assertSession() {
      await checkAccess();
    },
    stop() {
      revision++;
      stopMonitor();
      cancelAttempt();
    },
  };
}

function reply(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(value));
}
