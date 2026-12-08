// Windows CI release build: obfuscated NSIS installer + update manifest.
// Combines the protected build (renderer + backend obfuscation) with
// electron-builder's update metadata (latest.yml), so one build produces a
// code-protected, auto-updatable release. The signature is applied after the
// build by scripts/sign-update.cjs, which holds the private key off-CI.
// Run on Windows:  npm run build:electron:release
const fs = require("node:fs");
const path = require("node:path");
const P = path.resolve(__dirname, "..");
const { build, Platform, Arch } = require("electron-builder");
const { obfuscateRenderer, obfuscateBackend } = require("./obfuscate.cjs");

async function main() {
  require("./check-desktop.cjs").checkDesktop();
  if (process.platform !== "win32")
    throw new Error("Run the release build on Windows (CI uses windows-latest).");

  const config = JSON.parse(
    fs.readFileSync(path.join(P, "desktop-config.json"), "utf8"),
  );
  const { owner, repo, manifestPublicKey } = config.updates || {};
  if (!owner || !repo || !manifestPublicKey)
    throw Error(
      "updates.owner, updates.repo and manifestPublicKey must be set in desktop-config.json.",
    );
  require("../shared/update-manifest.cjs").publicKey(manifestPublicKey);

  obfuscateRenderer(P); // dist/ produced by the preceding `vite build`
  require("./prepare-runtime.cjs").prepareRuntime(P);
  obfuscateBackend(P);
  require("./smoke-electron.cjs").smokeElectron();

  await build({
    targets: Platform.WINDOWS.createTarget(["nsis"], Arch.x64),
    publish: "never", // CI uploads the assets itself; electron-builder never uploads
    config: {
      // The github provider makes electron-builder emit latest.yml with the
      // right layout for electron-updater; publish:"never" above stops upload.
      publish: { provider: "github", owner, repo, releaseType: "release" },
    },
  });

  await require("./verify-package.cjs").verifyPackage(
    path.resolve("release/win-unpacked"),
  );
  require("./smoke-electron.cjs").smokeElectron(
    path.resolve("release/win-unpacked/NellqyyOptimizer.exe"),
  );
  require("./verify-release.cjs").verifyRelease(
    "release",
    require("../package.json").version,
  );
  console.log(
    "Obfuscated release built in release/. The latest.yml is unsigned here; " +
      "sign it with scripts/sign-update.cjs before it reaches users.",
  );
}
main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
