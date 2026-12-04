import { readConfig, cli, useDesktopOrigin, healthy } from "./common.mjs";
try {
  const cfg = readConfig();
  if (
    cfg.d1_databases[0].database_id.startsWith("00000000") ||
    cfg.vars.PUBLIC_ORIGIN.includes("configure-with-")
  )
    throw Error("Run npm run setup first.");
  await import("./build.mjs");
  cli(["d1", "migrations", "apply", "DB", "--remote"]);
  cli(["deploy"]);
  await healthy(cfg.vars.PUBLIC_ORIGIN);
  useDesktopOrigin(cfg.vars.PUBLIC_ORIGIN);
  console.log(
    "Deployed. Your permanent URL and existing Cloudflare secrets are retained.",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
