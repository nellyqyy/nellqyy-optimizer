const crypto = require("node:crypto");
function invalid() {
  throw Object.assign(
    Error(
      "Update manifest signature verification failed. Nothing was installed.",
    ),
    { code: "SQ_UPDATE_SIGNATURE_INVALID" },
  );
}
function canonical(info) {
  if (
    !info ||
    typeof info !== "object" ||
    !/^\d+\.\d+\.\d+$/.test(info.version || "") ||
    !Array.isArray(info.files) ||
    info.files.length !== 1 ||
    info.packages != null
  )
    invalid();
  const files = info.files.map((f) => {
    if (
      typeof f.url !== "string" ||
      !/^[-\w.%]+\.exe$/.test(f.url) ||
      !Number.isSafeInteger(f.size) ||
      f.size < 1 ||
      typeof f.sha512 !== "string" ||
      Buffer.from(f.sha512, "base64").length !== 64
    )
      invalid();
    return { url: f.url, size: f.size, sha512: f.sha512 };
  });
  if (
    (info.path != null && info.path !== files[0].url) ||
    (info.sha512 != null && info.sha512 !== files[0].sha512)
  )
    invalid();
  if (
    info.minimumSystemVersion != null &&
    (typeof info.minimumSystemVersion !== "string" ||
      !/^\d+(\.\d+){1,3}$/.test(info.minimumSystemVersion))
  )
    invalid();
  if (
    info.stagingPercentage != null &&
    (!Number.isFinite(info.stagingPercentage) ||
      info.stagingPercentage < 0 ||
      info.stagingPercentage > 100)
  )
    invalid();
  return Buffer.from(
    JSON.stringify({
      schema: "silent-qxck-update-v1",
      version: info.version,
      files,
      minimumSystemVersion: info.minimumSystemVersion ?? null,
      stagingPercentage: info.stagingPercentage ?? null,
    }),
  );
}
function publicKey(pem) {
  try {
    const key = crypto.createPublicKey(pem);
    if (key.asymmetricKeyType !== "ed25519") invalid();
    return key;
  } catch {
    invalid();
  }
}
function verify(info, pem) {
  try {
    if (
      typeof info.sqSignature !== "string" ||
      !crypto.verify(
        null,
        canonical(info),
        publicKey(pem),
        Buffer.from(info.sqSignature, "base64"),
      )
    )
      invalid();
    return true;
  } catch {
    invalid();
  }
}
function atLeast(value, minimum) {
  if (!/^\d+\.\d+\.\d+$/.test(value) || !/^\d+\.\d+\.\d+$/.test(minimum))
    return false;
  const a = value.split(".").map(Number),
    b = minimum.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}
module.exports = { canonical, verify, publicKey, atLeast };
