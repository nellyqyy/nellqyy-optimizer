// Builds the Windows NSIS installer with renderer + backend obfuscation.
// Run on Windows:  npm run build:electron:protected
const path = require("node:path");
const P = path.resolve(__dirname, "..");
const { build, Platform, Arch } = require("electron-builder");
const { obfuscateRenderer, obfuscateBackend } = require("./obfuscate.cjs");

async function main() {
  require("./check-desktop.cjs").checkDesktop();
  if (process.platform !== "win32")
    throw new Error("Build the installer on Windows (npm run build first, then this).");
  obfuscateRenderer(P); // dist/ is produced by the preceding `vite build`
  require("./prepare-runtime.cjs").prepareRuntime(P);
  obfuscateBackend(P);
  require("./smoke-electron.cjs").smokeElectron();
  await build({
    targets: Platform.WINDOWS.createTarget(["nsis"], Arch.x64),
    publish: "never",
    config: { publish: null },
  });
  await require("./verify-package.cjs").verifyPackage(path.resolve("release/win-unpacked"));
  require("./smoke-electron.cjs").smokeElectron(
    path.resolve("release/win-unpacked/NellqyyOptimizer.exe"),
  );
  console.log("Protected installer is ready in release/.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
