import { fail } from "./security.js";
export function createDiscord(config, fetcher = fetch) {
  let blockedUntil = 0;
  // Workers rejects redirect:'error'. Manual mode keeps credentials on Discord;
  // non-2xx responses (including redirects) are rejected below.
  async function request(route, token) {
    if (blockedUntil > Date.now())
      fail(
        "DISCORD_RATE_LIMITED",
        429,
        Math.ceil((blockedUntil - Date.now()) / 1000),
      );
    let r;
    try {
      r = await fetcher("https://discord.com/api/v10" + route, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      fail("PROVIDER_UNAVAILABLE", 503);
    }
    if (r.status === 429) {
      let b = {};
      try {
        b = await r.json();
      } catch {}
      const delay = Math.min(
        3600,
        Math.max(
          1,
          Number(b.retry_after) || Number(r.headers.get("retry-after")) || 60,
        ),
      );
      blockedUntil = Date.now() + delay * 1000;
      fail("DISCORD_RATE_LIMITED", 429, Math.ceil(delay));
    }
    if (r.status === 401) fail("DISCORD_LOGIN_EXPIRED", 401);
    if ([403, 404].includes(r.status)) return null;
    if (!r.ok) fail("PROVIDER_UNAVAILABLE", 503);
    return r.json();
  }
  return async (token) => {
    const a = await request("/oauth2/@me", token);
    if (
      !a ||
      a.application?.id !== config.clientId ||
      !(
        config.requireDiscordRole === false
          ? ["identify"]
          : ["identify", "guilds.members.read"]
      ).every((s) => a.scopes?.includes(s)) ||
      !a.user?.id ||
      Date.parse(a.expires) <= Date.now()
    )
      fail("INVALID_DISCORD_LOGIN", 401);
    const member =
      config.requireDiscordRole === false
        ? null
        : await request(`/users/@me/guilds/${config.guildId}/member`, token);
    if (member?.user?.id && member.user.id !== a.user.id)
      fail("INVALID_DISCORD_LOGIN", 401);
    return {
      user: {
        id: a.user.id,
        username: a.user.username,
        displayName: a.user.global_name || a.user.username,
        avatar: a.user.avatar
          ? `https://cdn.discordapp.com/avatars/${a.user.id}/${a.user.avatar}.png`
          : "https://cdn.discordapp.com/embed/avatars/0.png",
      },
      expiresAt: Date.parse(a.expires),
      roleActive:
        config.requireDiscordRole === false ||
        !!member?.roles?.includes(config.requiredRoleId),
      lifetimeEligible: !!member?.roles?.includes(config.lifetimeRoleId),
    };
  };
}
export async function deliverWebhook(url, payload, fetcher = fetch) {
  if (!url) return;
  const response = await fetcher(url + "?wait=true", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) fail("DELIVERY_UNAVAILABLE", 503);
}
export function securityAlert(config) {
  return (data) =>
    deliverWebhook(config.securityWebhook, {
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: `Optimizer security: ${data.event}`,
          description: Object.entries(data)
            .map(
              ([k, v]) =>
                `${k}: ${String(v ?? "unknown")
                  .replace(/[\r\n`]/g, " ")
                  .slice(0, 180)}`,
            )
            .join("\n"),
          color: 15105570,
        },
      ],
    });
}
