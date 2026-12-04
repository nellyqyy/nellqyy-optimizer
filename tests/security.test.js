import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import signatures from "../shared/update-manifest.cjs";
import { SignedGitHubProvider } from "../electron/signed-updates.js";
import { validateIpcPayload } from "../electron/core/ipc-input.js";
const keys = crypto.generateKeyPairSync("ed25519"),
  pem = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
function manifest() {
  const info = {
    version: "1.4.3",
    path: "Setup-1.4.3.exe",
    sha512: crypto.randomBytes(64).toString("base64"),
    files: [],
  };
  info.files = [{ url: info.path, size: 200000, sha512: info.sha512 }];
  info.sqSignature = crypto
    .sign(null, signatures.canonical(info), keys.privateKey)
    .toString("base64");
  return info;
}
test("Ed25519 manifests accept authentic releases and reject modified metadata, key, missing signature and web installers", () => {
  const info = manifest();
  assert.equal(signatures.verify(info, pem), true);
  for (const mutate of [
    (m) => (m.version = "1.4.9"),
    (m) => (m.files[0].url = "attack.exe"),
    (m) => m.files[0].size++,
    (m) => (m.files[0].sha512 = crypto.randomBytes(64).toString("base64")),
    (m) => delete m.sqSignature,
    (m) => (m.minimumSystemVersion = "99.0"),
    (m) => (m.stagingPercentage = 0),
    (m) => (m.packages = { x64: { path: "attack.exe" } }),
    (m) => (m.path = "attack.exe"),
  ]) {
    const changed = structuredClone(info);
    mutate(changed);
    assert.throws(() => signatures.verify(changed, pem), /verification failed/);
  }
  const other = crypto
    .generateKeyPairSync("ed25519")
    .publicKey.export({ type: "spki", format: "pem" });
  assert.throws(() => signatures.verify(info, other));
});
test("custom provider verifies its actual parsed manifest before resolving any installer URL", () => {
  let failure = 0;
  const p = new SignedGitHubProvider(
    {
      owner: "owner",
      repo: "repo",
      manifestPublicKey: pem,
      onVerificationFailure: () => failure++,
    },
    { channel: null },
    { executor: {}, platform: "win32" },
  );
  const info = { ...manifest(), tag: "v1.4.3" };
  assert.equal(p.verify(info), info);
  const files = p.resolveFiles(info);
  assert.equal(files[0].url.protocol, "https:");
  assert.equal(files[0].url.hostname, "github.com");
  info.files[0].size++;
  assert.throws(() => p.resolveFiles(info), /signature/);
  assert.equal(failure, 1);
});
test("IPC rejects oversized, nested, prototype, non-finite and non-data payloads", () => {
  validateIpcPayload({ id: "siege-fps", value: 240 });
  for (const bad of [
    { text: "x".repeat(65537) },
    JSON.parse('{"__proto__":{"x":1}}'),
    { value: Infinity },
    () => {},
    new Date(),
  ])
    assert.throws(() => validateIpcPayload(bad));
  let value = {};
  for (let i = 0; i < 15; i++) value = { value };
  assert.throws(() => validateIpcPayload(value));
});
