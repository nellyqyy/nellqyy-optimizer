const fs = require("node:fs");
const path = require("node:path");

async function main() {
  require("./check-desktop.cjs").checkDesktop();
  const config = JSON.parse(fs.readFileSync("desktop-config.json", "utf8"));
  const { accessPolicy, standalone } =
    await import("../shared/access-policy.js");
  const policy = accessPolicy(config);
  const { owner, repo, manifestPublicKey } = config.updates || {};
  const updatesEnabled = Boolean(owner || repo || manifestPublicKey);
  if (updatesEnabled) {
    if (
      !/^[\\w.-]{1,100}$/.test(owner || "") ||
      !/^[\\w.-]{1,100}$/.test(repo || "")
    )
      throw Error("Configure both GitHub update repository fields.");
    require("../shared/update-manifest.cjs").publicKey(manifestPublicKey);
    if (!process.env.SQ_UPDATE_PRIVATE_KEY_FILE)
      throw Error("Set SQ_UPDATE_PRIVATE_KEY_FILE. See KEYS.md.");
  }
  if (!standalone(policy)) {
    let origin;
    try {
      origin = new URL(config.entitlement?.url);
    } catch {}
    if (
      !origin ||
      origin.protocol !== "https:" ||
      origin.pathname !== "/" ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash ||
      /example\\.(com|test|org|net)$/.test(origin.hostname)
    )
      throw Error("Configure a real licensing HTTPS origin. See LICENSING.md.");
    const fields = policy.requireDiscordRole
      ? ["clientId", "guildId", "requiredRoleId"]
      : ["clientId"];
    for (const key of fields)
      if (!/^\\d{16,22}$/.test(config[key] || ""))
        throw Error("Configure " + key);
  }
  if (process.platform !== "win32")
    throw Error(
      "Build the installer on Windows. Use npm run package:qa for cross-platform inspection.",
    );
  require("./prepare-runtime.cjs").prepareRuntime();
  require("./smoke-electron.cjs").smokeElectron();
  const { build, Platform, Arch } = require("electron-builder");
  await build({
    targets: Platform.WINDOWS.createTarget(["nsis"], Arch.x64),
    publish: "never",
    config: {
      publish: updatesEnabled
        ? { provider: "github", owner, repo, releaseType: "release" }
        : null,
    },
  });
  await require("./verify-package.cjs").verifyPackage(
    path.resolve("release/win-unpacked"),
  );
  require("./smoke-electron.cjs").smokeElectron(
    path.resolve("release/win-unpacked/NellqyyOptimizer.exe"),
  );
  if (updatesEnabled) {
    require("./verify-release.cjs").verifyRelease(
      "release",
      require("../package.json").version,
    );
    require("./sign-update.cjs").signRelease("release", config);
    console.log(
      "Signed update assets are ready. Complete live login/update checks before publishing.",
    );
  } else {
    console.log(
      "Installer is ready in release/. Automatic updates are not configured.",
    );
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
