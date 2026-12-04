import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { loadConfig as oldConfig } from "../../server/config.js";
import {
  root,
  project,
  readConfig,
  writeConfig,
  cli,
  parseJsonOutput,
  useDesktopOrigin,
  healthy,
} from "./common.mjs";
import { exportExisting } from "./migration.mjs";
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (text, fallback = "") =>
  (await rl.question(text + (fallback ? ` [${fallback}]` : "") + ": "))
    .trim()
    .replace(/^"|"$/g, "") || fallback;
try {
  if (Number(process.versions.node.split(".")[0]) !== 24)
    throw Error("Use Node.js 24 for setup.");
  console.log(
    "Free Cloudflare setup. No domain or paid plan required. Keep your original source folder as a backup.",
  );
  console.log(
    "Create/sign in to a free Cloudflare account first. In Workers & Pages, choose your workers.dev subdomain if asked.",
  );
  const candidates = [path.join(project, "server", ".env")];
  const envPath = path.resolve(
    await ask(
      "Path to your ORIGINAL server/.env",
      candidates.find((p) => fs.existsSync(p)) || "",
    ),
  );
  if (!fs.existsSync(envPath) || !fs.statSync(envPath).isFile())
    throw Error(
      "That .env file was not found. Run setup again with its full path.",
    );
  const env = parseEnv(fs.readFileSync(envPath, "utf8"));
  const original = oldConfig(env);
  const cfg = readConfig();
  cfg.vars = {
    ...cfg.vars,
    DISCORD_CLIENT_ID: original.clientId,
    DISCORD_GUILD_ID: original.guildId,
    DISCORD_REQUIRED_ROLE_ID: original.requiredRoleId,
    DISCORD_LIFETIME_ROLE_ID: original.lifetimeRoleId,
    ROLE_LIFETIME_MIGRATION: String(original.roleLifetime),
    REQUIRE_LICENCE: String(original.requireLicence),
    REQUIRE_DISCORD_ROLE: String(original.requireDiscordRole),
    MINIMUM_VERSION: original.minimumVersion,
    AUDIT_RETENTION_DAYS: String(original.retentionDays),
  };
  const [, salt, digest] = env.ADMIN_PASSWORD_HASH.split("$");
  const secrets = {
    ADMIN_PASSWORD_VERIFIER: `scrypt-sha256$${salt}$${createHash("sha256").update(Buffer.from(digest, "hex")).digest("hex")}`,
    ADMIN_TOTP_SECRET: env.ADMIN_TOTP_SECRET,
    TOKEN_ENCRYPTION_KEY: env.TOKEN_ENCRYPTION_KEY,
    HASH_PEPPER: env.HASH_PEPPER,
    ...(env.SECURITY_WEBHOOK_URL
      ? { SECURITY_WEBHOOK_URL: env.SECURITY_WEBHOOK_URL }
      : {}),
    ...(env.FEEDBACK_WEBHOOK_URL
      ? { FEEDBACK_WEBHOOK_URL: env.FEEDBACK_WEBHOOK_URL }
      : {}),
  };
  console.log(
    "Existing password, authenticator and server keys loaded without displaying them.",
  );
  cli(["login"]);
  const databases = parseJsonOutput(
    cli(["d1", "list", "--json"], { capture: true }),
  );
  let database = databases.find(
    (d) => d.name === cfg.d1_databases[0].database_name,
  );
  if (!database) {
    cli([
      "d1",
      "create",
      cfg.d1_databases[0].database_name,
      "--location",
      "weur",
      "--update-config=false",
    ]);
    database = parseJsonOutput(
      cli(["d1", "list", "--json"], { capture: true }),
    ).find((d) => d.name === cfg.d1_databases[0].database_name);
  }
  if (!database?.uuid) throw Error("Could not find the D1 database ID.");
  cfg.d1_databases[0].database_id = database.uuid;
  writeConfig(cfg);
  cli(["d1", "migrations", "apply", "DB", "--remote"]);
  const dbPath = path.resolve(
    path.dirname(envPath),
    env.DATABASE_PATH || "./data/entitlements.sqlite",
  );
  if (fs.existsSync(dbPath)) {
    const answer = await ask(
      "Import licences and customers from your old database? Stop the old server first (yes/no)",
      "yes",
    );
    if (answer.toLowerCase() === "yes") {
      const results = parseJsonOutput(
        cli(
          [
            "d1",
            "execute",
            "DB",
            "--remote",
            "--json",
            "--command",
            "SELECT (SELECT count(*) FROM users)+(SELECT count(*) FROM licences)+(SELECT count(*) FROM settings) AS n",
          ],
          { capture: true },
        ),
      );
      if (results[0]?.results?.[0]?.n !== 0)
        console.log(
          "D1 already has records. Import skipped to avoid replacing live data.",
        );
      else {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sq-migrate-"));
        const file = path.join(tmp, "licences.sql");
        try {
          const count = exportExisting(dbPath, file);
          if (count) {
            cli(["d1", "execute", "DB", "--remote", "--file", file, "--yes"], {
              quiet: true,
            });
            console.log(
              `Imported ${count} records. Users will sign in again; licence dates and restrictions are preserved.`,
            );
          }
        } finally {
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }
    }
  }
  await import("./build.mjs");
  // First deployment is fail-closed until all secrets and the origin are set.
  console.log("Deploying Worker…");
  const output = cli(["deploy"], { capture: true });
  const urls = output.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/g) || [];
  let origin = urls.find((u) => new URL(u).hostname.startsWith(cfg.name + "."));
  if (!origin)
    origin = await ask(
      "Paste the Worker URL from Cloudflare Workers & Pages (without /admin)",
    );
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    !url.hostname.endsWith(".workers.dev")
  )
    throw Error("Enter your HTTPS workers.dev origin.");
  cfg.vars.PUBLIC_ORIGIN = url.origin;
  writeConfig(cfg);
  console.log("Uploading secrets securely…");
  cli(["secret", "bulk"], { input: JSON.stringify(secrets), quiet: true });
  cli(["deploy"]);
  await healthy(url.origin);
  useDesktopOrigin(url.origin);
  console.log(
    `\nReady: ${url.origin}/admin\nUse your existing password and authenticator.\nYour desktop-config.json now points to this Worker. Keep your existing update-signing key.\nNext: return to the project folder and build the Windows installer. No local server, Caddy or tunnel is needed.`,
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  rl.close();
}
