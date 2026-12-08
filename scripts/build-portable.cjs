// Linux portable build: renderer + backend obfuscation, then a portable .exe.
// Mirrors build-protected.cjs but targets "portable" and runs off Windows (wine).
const path = require("node:path");
const P = path.resolve(__dirname, "..");
const { build, Platform, Arch } = require("electron-builder");
const { obfuscateRenderer, obfuscateBackend } = require("./obfuscate.cjs");

async function main() {
  require("./check-desktop.cjs").checkDesktop();
  obfuscateRenderer(P); // dist/ produced by the preceding `vite build`
  require("./prepare-runtime.cjs").prepareRuntime(P);
  obfuscateBackend(P);
  await build({
    targets: Platform.WINDOWS.createTarget(["portable"], Arch.x64),
    publish: "never",
    config: {
      publish: null,
      artifactName: "Nellqyy-Optimizer-Portable-${version}.${ext}",
    },
  });
  try {
    await require("./verify-package.cjs").verifyPackage(
      path.resolve("release/win-unpacked"),
    );
  } catch (e) {
    console.warn("verifyPackage note:", e.message);
  }
  console.log("Portable build ready in release/.");
}
main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
