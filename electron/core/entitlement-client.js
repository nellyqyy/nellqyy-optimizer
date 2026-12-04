import crypto from "node:crypto";
const messages = {
  STATE_CHANGED: "Access changed during verification. Please try again.",
  SERVICE_UNAVAILABLE:
    "The licensing service is temporarily unavailable. Your saved login has been kept; changes are paused.",
  ROLE_MISSING:
    "Your required Discord access role is missing. Contact support.",
  LICENSE_REQUIRED:
    "Enter your licence key, or contact support about lifetime access.",
  LICENSE_INVALID: "That licence key was not found.",
  LICENSE_EXPIRED: "Your licence has expired. Contact support to renew it.",
  LICENSE_REVOKED: "Your licence was revoked or disabled. Contact support.",
  DEVICE_LIMIT:
    "This licence already has its allowed devices. Ask support for a device reset.",
  DEVICE_MISMATCH:
    "This device binding changed or could not be verified. Ask support for a device reset.",
  SESSION_REVOKED:
    "Your session was revoked. Sign in again or contact support.",
  SESSION_EXPIRED: "Your saved session expired. Continue with Discord again.",
  INVALID_SESSION:
    "Your saved session is no longer valid. Continue with Discord again.",
  DISCORD_LOGIN_EXPIRED:
    "Your Discord login expired. Continue with Discord again.",
  ACCOUNT_DISABLED: "Your account is disabled. Contact support.",
  UNSUPPORTED_VERSION:
    "This app version is no longer supported. Install the latest update.",
  INVALID_DISTRIBUTION:
    "This installation’s licence identifier could not be verified. Contact support.",
  RATE_LIMITED: "Verification is paused. Wait before retrying.",
  DISCORD_RATE_LIMITED:
    "Discord verification is rate limited. Your login has been kept.",
  PROVIDER_UNAVAILABLE:
    "Discord verification is temporarily unavailable. Your login has been kept.",
  FEEDBACK_NOT_CONFIGURED: "The publisher has not configured feedback yet.",
  DELIVERY_UNAVAILABLE:
    "Feedback delivery is temporarily unavailable. Try again later.",
};
export function createEntitlementClient({
  config,
  device,
  version,
  windowsUser,
  fetcher = fetch,
  now = Date.now,
}) {
  function endpoint() {
    let url;
    try {
      url = new URL(config.entitlement?.url);
    } catch {
      throw Error(
        "The publisher must configure the licensing HTTPS address before releasing this build.",
      );
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      url.hostname.endsWith(".example.com")
    )
      throw Error(
        "Configure a real HTTPS licensing origin in desktop-config.json.",
      );
    return url.origin;
  }
  async function request(
    route,
    extra = {},
    session = null,
    { refresh = false } = {},
  ) {
    const base = endpoint(),
      d = await device();
    const body = {
      ...extra,
      deviceHash: d.deviceHash,
      appVersion: version,
      buildId: config.entitlement.buildId,
      windowsUser,
      distributionId: session?.distributionId,
      ...(route === "/v1/login" ? { publicKey: d.publicKey } : {}),
    };
    const raw = JSON.stringify(body),
      timestamp = String(now()),
      nonce = crypto.randomBytes(24).toString("base64url");
    const proof = crypto
      .sign(
        null,
        Buffer.from(
          `POST\n${route}\n${timestamp}\n${nonce}\n${crypto.createHash("sha256").update(raw).digest("hex")}`,
        ),
        d.privateKey,
      )
      .toString("base64url");
    let r;
    try {
      r = await fetcher(base + route, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
        headers: {
          "Content-Type": "application/json",
          "X-Qx-Time": timestamp,
          "X-Qx-Nonce": nonce,
          "X-Qx-Proof": proof,
          ...(session
            ? {
                Authorization: `Bearer ${refresh ? session.refreshToken : session.session}`,
              }
            : {}),
        },
        body: raw,
      });
    } catch {
      throw Error(
        "Could not reach the licensing service. Your saved login has been kept; changes are paused.",
      );
    }
    let b;
    try {
      b = await r.json();
    } catch {
      throw Error(
        "The licensing service returned an invalid response. Try again later.",
      );
    }
    if (!r.ok || b.allowed === false)
      throw Object.assign(
        Error(
          messages[b.reason] ||
            "The licensing service could not authorize this request.",
        ),
        {
          status: r.status,
          reason: b.reason,
          retryAt: b.retryAfter
            ? now() + Math.min(3600, b.retryAfter) * 1000
            : 0,
        },
      );
    return b;
  }
  function checked(r, old = {}) {
    if (
      r.allowed !== true ||
      typeof r.user?.id !== "string" ||
      typeof r.distributionId !== "string" ||
      !Number.isFinite(r.expiresAt) ||
      r.expiresAt <= now()
    )
      throw Error("Invalid licensing response. Access remains paused.");
    const result = { ...old, ...r, version: 3 };
    if (
      !/^[-\w]{43}$/.test(result.session || "") ||
      !/^[-\w]{43}$/.test(result.refreshToken || "")
    )
      throw Error("Invalid licensing session.");
    return result;
  }
  return {
    endpoint,
    request,
    async minimumVersion() {
      let r;
      try {
        r = await fetcher(endpoint() + "/v1/policy", {
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        throw Error(
          "Could not check the minimum supported update version. Retry later.",
        );
      }
      const b = await r.json();
      if (!r.ok || !/^\d+\.\d+\.\d+$/.test(b.minimumVersion || ""))
        throw Error("Invalid update version policy.");
      return b.minimumVersion;
    },
    async login(discordToken, licenceKey) {
      return checked(
        await request("/v1/login", {
          discordToken,
          ...(licenceKey ? { licenceKey } : {}),
        }),
      );
    },
    async validate(session) {
      if (session.version !== 3)
        throw Object.assign(
          Error(
            "Security update: continue with Discord once to replace your old saved login.",
          ),
          { status: 401 },
        );
      const refresh = session.expiresAt <= now() + 30000;
      return checked(
        await request(refresh ? "/v1/refresh" : "/v1/validate", {}, session, {
          refresh,
        }),
        session,
      );
    },
    async logout(session) {
      if (session?.version === 3) {
        if (session.expiresAt <= now() + 30000)
          session = await this.validate(session);
        await request("/v1/logout", {}, session);
      }
    },
    async feedback(session, payload) {
      return request("/v1/feedback", payload, session);
    },
  };
}
