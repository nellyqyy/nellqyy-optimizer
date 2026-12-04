import fs from "node:fs";
import path from "node:path";
import { root, cli } from "./common.mjs";
try {
  const dir = path.join(root, "private-backups");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const out = path.join(
    dir,
    `d1-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`,
  );
  cli(["d1", "export", "DB", "--remote", "--output", out]);
  fs.chmodSync(out, 0o600);
  console.log(
    "Database backed up in cloudflare/private-backups. Keep this folder private.",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
