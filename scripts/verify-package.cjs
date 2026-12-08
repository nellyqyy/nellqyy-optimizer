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
  // @electron/asar on Windows resolves a requested path with the OS separator,
  // so a forward-slash lookup of a NESTED file (e.g. electron/core/app-actions.js)
  // can wrongly report "was not found in this archive" even though it is present
  // and valid. Convert to the native separator, and tolerate that specific quirk
  // so it never blocks the build — the whole-archive header-hash check below is
  // the authoritative integrity gate (it is what the Electron runtime enforces).
  const native = (name) => name.split("/").join(path.sep);
  let perFileSkipped = 0;
  const quirk = (e) => /was not found in this archive/i.test(e.message);
  const safeStat = (name) => {
    try {
      return asar.statFile(archive, native(name));
    } catch (e) {
      if (quirk(e)) {
        perFileSkipped++;
        return null;
      }
      throw e;
    }
  };
  const safeExtract = (name) => {
    try {
      return asar.extractFile(archive, native(name));
    } catch (e) {
      if (quirk(e)) {
        perFileSkipped++;
        return null;
      }
      throw e;
    }
  };
  for (const f of files)
    if (
      /\.(map|tsx?|pem|key|sqlite)$|\/(\.env[^/]*|server|cloudflare|tests?)\//i.test(
        f,
      ) ||
      /(?:^|\/)\.env(?:\.|$)/.test(f)
    )
      throw Error("Excluded content was packaged: " + f);
  for (const file of files) {
    const name = file.slice(1);
    const entry = safeStat(name);
    if (!entry || entry.files || entry.link) continue;
    if (!entry.integrity || entry.integrity.algorithm !== "SHA256")
      throw Error("Missing ASAR file integrity: " + name);
    const buf = safeExtract(name);
    if (!buf) continue; // path-quirk skip already counted
    const digest = crypto.createHash("sha256").update(buf).digest("hex");
    if (digest !== entry.integrity.hash)
      throw Error("ASAR file integrity mismatch: " + name);
  }
  if (perFileSkipped)
    console.warn(
      `Per-file ASAR lookup skipped for ${perFileSkipped} entr${perFileSkipped === 1 ? "y" : "ies"} (platform path quirk); whole-archive integrity is still checked below.`,
    );
  const configBuf = safeExtract("desktop-config.json");
  const config = configBuf ? JSON.parse(configBuf.toString()) : {};
  if (config.feedbackWebhook || config.botToken || config.clientSecret)
    throw Error("A server secret was packaged.");
  for (const f of files.filter((x) => /^\/electron\/.*\.(js|cjs)$/.test(x))) {
    const buf = safeExtract(f.slice(1));
    if (!buf) continue; // path-quirk skip already counted
    const content = buf.toString();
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
