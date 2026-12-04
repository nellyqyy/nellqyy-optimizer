export function publicLicence(row) {
  if (!row) return null;
  return {
    type: row.licence_type,
    status: row.status,
    source: row.key_hash?.startsWith("role-only:")
      ? "role-only"
      : row.key_hash === null
        ? "lifetime-role"
        : "issued-licence",
    expiresAt: row.expires_at,
    activatedAt: row.activated_at,
    deviceLimit: row.device_limit,
  };
}
export function accountView(session, verifiedAt) {
  const l = session?.licence;
  return {
    user: session?.user
      ? {
          id: String(session.user.id),
          username: String(session.user.username || "").slice(0, 80),
          displayName: String(
            session.user.displayName || session.user.username || "",
          ).slice(0, 80),
          avatar: safeDiscordAvatar(session.user.avatar),
        }
      : null,
    verifiedAt,
    licence:
      l && ["lifetime", "weekly", "monthly"].includes(l.type)
        ? {
            type: l.type,
            status: l.status,
            source: ["lifetime-role", "issued-licence", "role-only"].includes(
              l.source,
            )
              ? l.source
              : "unknown",
            expiresAt: Number.isFinite(l.expiresAt) ? l.expiresAt : null,
            activatedAt: Number.isFinite(l.activatedAt) ? l.activatedAt : null,
            deviceLimit: Number.isInteger(l.deviceLimit) ? l.deviceLimit : null,
          }
        : null,
  };
}
export function safeDiscordAvatar(value) {
  return typeof value === "string" &&
    /^https:\/\/cdn\.discordapp\.com\/(?:avatars\/\d{16,22}\/(?:a_)?[a-f0-9]{32}\.(?:png|gif|webp)(?:\?size=\d+)?|embed\/avatars\/\d{1,2}\.png)$/.test(
      value,
    )
    ? value
    : null;
}
