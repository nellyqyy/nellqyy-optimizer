import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url),
  { verifyRelease } = require("../scripts/verify-release.cjs");
test("release verification rejects missing, stale and mismatched update artifacts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-release-"));
  try {
    assert.throws(() => verifyRelease(dir, "0.9.0"), /not generated/);
    const name = "Setup.exe";
    fs.writeFileSync(path.join(dir, name), "fixture");
    fs.writeFileSync(path.join(dir, name + ".blockmap"), "fixture");
    const digest = crypto
      .createHash("sha512")
      .update("fixture")
      .digest("base64");
    fs.writeFileSync(
      path.join(dir, "latest.yml"),
      `version: 0.9.0\nfiles:\n  - url: Setup.exe\n    sha512: ${digest}\n    size: 7\n`,
    );
    assert.equal(verifyRelease(dir, "0.9.0").version, "0.9.0");
    assert.throws(() => verifyRelease(dir, "0.10.0"), /stale/);
    fs.writeFileSync(path.join(dir, name), "modified");
    assert.throws(() => verifyRelease(dir, "0.9.0"), /hash/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
