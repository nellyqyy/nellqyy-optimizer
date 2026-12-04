const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const yaml = require("js-yaml");
function verifyRelease(dir, version) {
  const manifest = path.join(dir, "latest.yml");
  if (!fs.existsSync(manifest))
    throw Error(
      "latest.yml was not generated. Run npm run build:electron on Windows with updates.owner and updates.repo configured. npm run build only creates the UI.",
    );
  const info = yaml.load(fs.readFileSync(manifest, "utf8"));
  if (info.version !== version)
    throw Error("latest.yml is stale: version does not match package.json.");
  if (!Array.isArray(info.files) || !info.files.length)
    throw Error("latest.yml has no installer files.");
  for (const entry of info.files) {
    const name = decodeURIComponent(entry.url || "");
    if (path.basename(name) !== name || !name.endsWith(".exe"))
      throw Error("Unexpected update asset filename.");
    const installer = path.join(dir, name);
    if (!fs.existsSync(installer))
      throw Error("Installer referenced by latest.yml is missing.");
    const digest = crypto
      .createHash("sha512")
      .update(fs.readFileSync(installer))
      .digest("base64");
    if (digest !== entry.sha512)
      throw Error(
        "Installer hash differs from latest.yml. Rebuild instead of editing the manifest.",
      );
    if (entry.size != null && entry.size !== fs.statSync(installer).size)
      throw Error("Installer size does not match latest.yml.");
    if (!fs.existsSync(installer + ".blockmap"))
      throw Error("Installer blockmap is missing. Rebuild the release.");
  }
  return info;
}
module.exports = { verifyRelease };
if (require.main === module) {
  try {
    const pkg = require("../package.json");
    const info = verifyRelease(
      path.resolve(__dirname, "../release"),
      pkg.version,
    );
    require("../shared/update-manifest.cjs").verify(
      info,
      require("../desktop-config.json").updates.manifestPublicKey,
    );
    console.log(
      `Verified ${info.version}: upload latest.yml, the matching .exe and .exe.blockmap to one published GitHub Release.`,
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
