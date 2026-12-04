import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const project = path.dirname(root);
export const configFile = path.join(root, "wrangler.json");
export const readConfig = () => JSON.parse(fs.readFileSync(configFile, "utf8"));
export const writeConfig = (c) =>
  fs.writeFileSync(configFile, JSON.stringify(c, null, 2) + "\n");
export function cli(args, { input, capture = false, quiet = false } = {}) {
  const r = spawnSync(
    process.execPath,
    [path.join(root, "node_modules/wrangler/bin/wrangler.js"), ...args],
    {
      cwd: root,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      encoding: "utf8",
      input,
      stdio: input !== undefined || capture || quiet ? "pipe" : "inherit",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  if (r.error || r.status !== 0) {
    if (!quiet && r.stderr) process.stderr.write(r.stderr);
    throw Error(
      `Cloudflare command failed: ${args.slice(0, 2).join(" ")}. No desktop configuration was changed.`,
    );
  }
  return r.stdout || "";
}
export function parseJsonOutput(output) {
  const start = output.indexOf("["),
    end = output.lastIndexOf("]");
  if (start >= 0 && end >= start)
    return JSON.parse(output.slice(start, end + 1));
  return JSON.parse(output);
}
export function useDesktopOrigin(origin) {
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw Error("Use only the HTTPS origin, without /admin.");
  const p = path.join(project, "desktop-config.json"),
    config = JSON.parse(fs.readFileSync(p, "utf8"));
  const vars = readConfig().vars;
  config.clientId = vars.DISCORD_CLIENT_ID;
  config.guildId = vars.DISCORD_GUILD_ID || "";
  config.requiredRoleId = vars.DISCORD_REQUIRED_ROLE_ID || "";
  config.access = {
    requireLicence: vars.REQUIRE_LICENCE !== "false",
    requireDiscordRole: vars.REQUIRE_DISCORD_ROLE !== "false",
  };
  config.entitlement.url = url.origin;
  fs.writeFileSync(p, JSON.stringify(config, null, 2) + "\n");
}
export async function healthy(origin) {
  let r;
  try {
    r = await fetch(origin + "/health", {
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw Error(
      "The Worker was deployed but its health check could not be reached. Wait a moment, then run npm run deploy.",
    );
  }
  if (!r.ok || (await r.json()).ok !== true)
    throw Error(
      "Worker health check failed. Check the secrets and D1 migration before rebuilding the EXE.",
    );
}
