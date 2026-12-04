import { serverAccessPolicy, standalone } from "../../shared/access-policy.js";
import { decode32, version } from "../../server/security.js";
export function loadConfig(env) {
  const get = (k) => {
    const v = env[k];
    if (typeof v !== "string" || !v || /^(replace|placeholder|your_)/i.test(v))
      throw Error(`Missing ${k}`);
    return v;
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
    throw Error("Invalid PUBLIC_ORIGIN");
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
  const key = get("TOKEN_ENCRYPTION_KEY"),
    pepper = get("HASH_PEPPER");
  if (!/^[a-fA-F0-9]{64}$/.test(key) || !/^\w{64,}$/.test(pepper))
    throw Error("Invalid server keys");
  const verifier = get("ADMIN_PASSWORD_VERIFIER");
  if (!/^scrypt-sha256\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(verifier))
    throw Error("Invalid admin verifier");
  const totpSecret = get("ADMIN_TOTP_SECRET");
  if (decode32(totpSecret).length < 20) throw Error("Invalid TOTP secret");
  const minimumVersion = env.MINIMUM_VERSION || "1.4.2";
  version(minimumVersion);
  const retentionDays = Number(env.AUDIT_RETENTION_DAYS || 30);
  if (
    !Number.isInteger(retentionDays) ||
    retentionDays < 7 ||
    retentionDays > 365
  )
    throw Error("Invalid retention");
  const webhook = (k) => {
    const v = env[k] || "";
    if (v && !/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(v))
      throw Error("Invalid webhook");
    return v;
  };
  return {
    ...ids,
    ...policy,
    origin: origin.origin,
    encryptionKey: Buffer.from(key, "hex"),
    pepper,
    passwordSalt: verifier.split("$")[1],
    passwordVerifier: verifier.split("$")[2],
    totpSecret,
    minimumVersion,
    retentionDays,
    roleLifetime,
    securityWebhook: webhook("SECURITY_WEBHOOK_URL"),
    feedbackWebhook: webhook("FEEDBACK_WEBHOOK_URL"),
  };
}
