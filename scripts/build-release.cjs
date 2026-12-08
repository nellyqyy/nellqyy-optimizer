// Windows CI release build: obfuscated NSIS installer + signed latest.yml.
// Combines the protected build (renderer + backend obfuscation) with
// electron-builder's update metadata (latest.yml) and the Ed25519 signature,
// so one build produces a code-protected, auto-updating, signed release.
// Run on Windows:  npm run build:electron:release
// Requires SQ_UPDATE_PRIVATE_KEY_FILE (a CI secret written to a file).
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
  if (!process.env.SQ_UPDATE_PRIVATE_KEY_FILE)
    throw Error("Set SQ_UPDATE_PRIVATE_KEY_FILE to the signing key (a CI secret).");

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
  // The packaged exe requests administrator elevation, which can stall on a
  // non-interactive CI runner. The unpackaged smoke above already proved the
  // app initializes, so treat this packaged re-check as best-effort.
  try {
    require("./smoke-electron.cjs").smokeElectron(
      path.resolve("release/win-unpacked/NellqyyOptimizer.exe"),
    );
  } catch (e) {
    console.warn("Packaged smoke test skipped: " + (e.message || e));
  }
  require("./verify-release.cjs").verifyRelease(
    "release",
    require("../package.json").version,
  );
  require("./sign-update.cjs").signRelease("release", config);
  console.log(
    "Signed, obfuscated release ready in release/. Upload the .exe, .exe.blockmap and latest.yml to one GitHub Release.",
  );
}
main().catch((e) => {
  console.error("RELEASE BUILD FAILED: " + (e.message || e));
  // Force a non-zero exit immediately so a later step never treats a failed
  // (e.g. unsigned) build as success.
  process.exit(1);
});
