import { serverAccessPolicy, standalone } from "../shared/access-policy.js";
import { decode32, version } from "./security.js";
export function loadConfig(env = process.env) {
  const get = (k) => {
    if (!env[k] || /^(replace|placeholder|your_)/i.test(env[k]))
      throw Error(`Set ${k} in the server environment.`);
    return env[k];
  };
  const origin = new URL(get("PUBLIC_ORIGIN"));
  if (
    origin.protocol !== "https:" ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password
  )
    throw Error("PUBLIC_ORIGIN must be an HTTPS origin.");
  const policy = serverAccessPolicy(env);
  if (standalone(policy))
    throw Error("No licensing backend is needed in standalone mode.");
  const roleLifetime =
    policy.requireLicence &&
    policy.requireDiscordRole &&
    env.ROLE_LIFETIME_MIGRATION === "true";
  const ids = {
    clientId: get("DISCORD_CLIENT_ID"),
    guildId: policy.requireDiscordRole ? get("DISCORD_GUILD_ID") : "",
    requiredRoleId: policy.requireDiscordRole
      ? get("DISCORD_REQUIRED_ROLE_ID")
      : "",
    lifetimeRoleId: roleLifetime ? get("DISCORD_LIFETIME_ROLE_ID") : "",
  };
  for (const v of Object.values(ids))
    if (v && !/^\d{16,22}$/.test(v)) throw Error("Invalid Discord ID");
  const encryptionKey = Buffer.from(get("TOKEN_ENCRYPTION_KEY"), "hex"),
    pepper = get("HASH_PEPPER");
  if (encryptionKey.length !== 32 || !/^\w{64,}$/.test(pepper))
    throw Error("Use generated independent 32-byte hex server keys.");
  const passwordHash = get("ADMIN_PASSWORD_HASH");
  if (!/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(passwordHash))
    throw Error("Run npm run admin:credentials to generate the password hash.");
  const totpSecret = get("ADMIN_TOTP_SECRET");
  if (decode32(totpSecret).length < 20)
    throw Error("Admin TOTP secret must contain at least 160 bits.");
  const minimumVersion = env.MINIMUM_VERSION || "1.4.2";
  version(minimumVersion);
  const webhook = (k) => {
    const v = env[k] || "";
    if (v && !/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(v))
      throw Error(`Invalid ${k}`);
    return v;
  };
  const retentionDays = Number(env.AUDIT_RETENTION_DAYS || 90);
  if (
    !Number.isInteger(retentionDays) ||
    retentionDays < 7 ||
    retentionDays > 365
  )
    throw Error("AUDIT_RETENTION_DAYS must be 7–365.");
  return {
    ...ids,
    ...policy,
    origin: origin.origin,
    encryptionKey,
    pepper,
    passwordHash,
    totpSecret,
    minimumVersion,
    retentionDays,
    roleLifetime,
    securityWebhook: webhook("SECURITY_WEBHOOK_URL"),
    feedbackWebhook: webhook("FEEDBACK_WEBHOOK_URL"),
    trustProxy: env.TRUST_LOOPBACK_PROXY === "true",
    database: env.DATABASE_PATH || "./data/entitlements.sqlite",
    port: Number(env.PORT || 8787),
  };
}
