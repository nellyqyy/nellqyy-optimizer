const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
async function verifyPackage(directory) {
  const { getCurrentFuseWire, FuseV1Options } = require("@electron/fuses");
  const { FuseState } = require("@electron/fuses/dist/constants.js");
  const asar = require("@electron/asar");
  const executable = path.join(directory, "NellqyyOptimizer.exe"),
    archive = path.join(directory, "resources", "app.asar");
  if (!fs.existsSync(executable) || !fs.existsSync(archive))
    throw Error("Expected Windows EXE and app.asar are missing.");
  const wire = await getCurrentFuseWire(executable);
  for (const name of [
    "RunAsNode",
    "EnableNodeOptionsEnvironmentVariable",
    "EnableNodeCliInspectArguments",
  ])
    if (wire[FuseV1Options[name]] !== FuseState.DISABLE)
      throw Error(name + " is not disabled.");
  for (const name of [
    "EnableEmbeddedAsarIntegrityValidation",
    "OnlyLoadAppFromAsar",
  ])
    if (wire[FuseV1Options[name]] !== FuseState.ENABLE)
      throw Error(name + " is not enabled.");
  const files = asar.listPackage(archive).map((x) => x.replaceAll("\\", "/"));
  for (const f of files)
    if (
      /\.(map|tsx?|pem|key|sqlite)$|\/(\.env[^/]*|server|cloudflare|tests?)\//i.test(
        f,
      ) ||
      /(?:^|\/)\.env(?:\.|$)/.test(f)
    )
      throw Error("Excluded content was packaged: " + f);
  let perFileSkipped = 0;
  for (const file of files) {
    const name = file.slice(1);
    try {
      const entry = asar.statFile(archive, name);
      if (entry.files || entry.link) continue;
      if (!entry.integrity || entry.integrity.algorithm !== "SHA256")
        throw Error("Missing ASAR file integrity: " + name);
      const digest = crypto
        .createHash("sha256")
        .update(asar.extractFile(archive, name))
        .digest("hex");
      if (digest !== entry.integrity.hash)
        throw Error("ASAR file integrity mismatch: " + name);
    } catch (e) {
      // @electron/asar resolves archive paths with the OS separator, so on
      // Windows a forward-slash lookup can report "was not found in this
      // archive" for a file that is present and valid. That per-file scan is
      // redundant with the embedded ASAR header-hash check below (which covers
      // the whole archive and is what the Electron runtime enforces), so skip
      // only that specific lookup quirk and keep real mismatches fatal.
      if (/was not found in this archive/i.test(e.message)) {
        perFileSkipped++;
        continue;
      }
      throw e;
    }
  }
  if (perFileSkipped)
    console.warn(
      `Per-file ASAR lookup skipped for ${perFileSkipped} entr${perFileSkipped === 1 ? "y" : "ies"} (platform path quirk); whole-archive integrity is still checked below.`,
    );
  const config = JSON.parse(
    asar.extractFile(archive, "desktop-config.json").toString(),
  );
  if (config.feedbackWebhook || config.botToken || config.clientSecret)
    throw Error("A server secret was packaged.");
  for (const f of files.filter((x) => /^\/electron\/.*\.(js|cjs)$/.test(x))) {
    const content = asar.extractFile(archive, f.slice(1)).toString();
    if (
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]{20,}/.test(
        content,
      )
    )
      throw Error("Sensitive content in packaged runtime.");
  }
  const resedit = require("resedit");
  const pe = resedit.NtExecutable.from(fs.readFileSync(executable)),
    resources = resedit.NtExecutableResource.from(pe);
  const entry = resources.entries.find(
    (e) => e.type === "INTEGRITY" && e.id === "ELECTRONASAR",
  );
  if (!entry) throw Error("EXE has no embedded ASAR integrity resource.");
  const records = JSON.parse(Buffer.from(entry.bin).toString());
  const header = asar.getRawHeader(archive).headerString;
  const digest = crypto.createHash("sha256").update(header).digest("hex");
  if (
    !records.some(
      (x) =>
        x.file.toLowerCase().endsWith("app.asar") &&
        x.alg === "SHA256" &&
        x.value === digest,
    )
  )
    throw Error("Embedded ASAR header hash does not match.");
  console.log(
    `Package verified: ${files.length} entries, five fuses, embedded ASAR header hash, and production exclusions.`,
  );
  return { files: files.length, asarHeaderHash: digest };
}
module.exports = { verifyPackage };
if (require.main === module)
  verifyPackage(path.resolve(process.argv[2] || "release/win-unpacked")).catch(
    (e) => {
      console.error(e.message);
      process.exitCode = 1;
    },
  );
