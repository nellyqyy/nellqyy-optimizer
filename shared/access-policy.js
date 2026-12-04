export function accessPolicy(config = {}) {
  const value = config.access;
  if (value === undefined)
    return { requireLicence: true, requireDiscordRole: true };
  if (
    typeof value?.requireLicence !== "boolean" ||
    typeof value?.requireDiscordRole !== "boolean"
  ) {
    throw new Error(
      "Set both access switches to true or false in desktop-config.json.",
    );
  }
  return { ...value };
}

export function serverAccessPolicy(env) {
  function read(name) {
    const value = env[name] ?? "true";
    if (value !== "true" && value !== "false")
      throw new Error(`Invalid ${name}: use true or false.`);
    return value === "true";
  }
  return {
    requireLicence: read("REQUIRE_LICENCE"),
    requireDiscordRole: read("REQUIRE_DISCORD_ROLE"),
  };
}

export const roleOnlyMarker = (id) => `role-only:${id}`;
export const isRoleOnly = (row) =>
  typeof row?.key_hash === "string" && row.key_hash.startsWith("role-only:");
export const standalone = (policy) =>
  !policy.requireLicence && !policy.requireDiscordRole;
