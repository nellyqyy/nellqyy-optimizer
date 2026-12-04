import crypto from "node:crypto";
export const token = () => crypto.randomBytes(32).toString("base64url");
export const hash = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
export const keyedHash = (key, value) =>
  crypto.createHmac("sha256", key).update(value).digest("hex");
export function equal(a, b) {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
export function fail(reason, status = 403, retryAfter) {
  throw Object.assign(new Error(reason), { reason, status, retryAfter });
}
export function bounded(value, max = 100, min = 1) {
  if (
    typeof value !== "string" ||
    value.length < min ||
    value.length > max ||
    /[\x00-\x1f]/.test(value)
  )
    fail("INVALID_REQUEST", 400);
  return value;
}
export function version(value) {
  if (typeof value !== "string" || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value))
    fail("UNSUPPORTED_VERSION");
  return value.split(".").map(Number);
}
export function older(value, minimum) {
  const a = version(value),
    b = version(minimum);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}
export function seal(key, value) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([
    iv,
    cipher.update(value, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function unseal(key, value) {
  const b = Buffer.from(value, "base64"),
    d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(
    "utf8",
  );
}
export function verifyProof(publicKey, route, raw, headers, now, db) {
  try {
    const key = crypto.createPublicKey(publicKey);
    if (key.asymmetricKeyType !== "ed25519") fail("DEVICE_MISMATCH");
    const timestamp = headers["x-qx-time"],
      nonce = headers["x-qx-nonce"],
      signature = headers["x-qx-proof"];
    if (
      !/^\d{13}$/.test(timestamp || "") ||
      Math.abs(now - Number(timestamp)) > 60000 ||
      !/^[-\w]{32,64}$/.test(nonce || "") ||
      typeof signature !== "string" ||
      signature.length > 128
    )
      fail("DEVICE_MISMATCH");
    const message = `POST\n${route}\n${timestamp}\n${nonce}\n${hash(raw)}`;
    if (
      !crypto.verify(
        null,
        Buffer.from(message),
        key,
        Buffer.from(signature, "base64url"),
      )
    )
      fail("DEVICE_MISMATCH");
    db.prepare("DELETE FROM nonces WHERE expires < ?").run(now);
    const id = hash(publicKey + "\n" + nonce);
    if (db.prepare("SELECT 1 FROM nonces WHERE id=?").get(id))
      fail("INVALID_SESSION", 401);
    db.prepare("INSERT INTO nonces VALUES (?,?)").run(id, now + 120000);
  } catch (e) {
    if (e.reason) throw e;
    fail("DEVICE_MISMATCH");
  }
}
export function passwordHash(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt$${salt}$${crypto.scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex")}`;
}
export function passwordOK(password, encoded) {
  if (typeof password !== "string" || password.length > 256) return false;
  const [kind, salt, digest] = encoded.split("$");
  if (kind !== "scrypt") return false;
  return equal(
    crypto
      .scryptSync(password, salt, 64, {
        N: 32768,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024,
      })
      .toString("hex"),
    digest,
  );
}
export function decode32(text) {
  let bits = "";
  for (const c of text.toUpperCase().replace(/=+$/, "")) {
    const i = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);
    if (i < 0) throw Error("Invalid TOTP secret");
    bits += i.toString(2).padStart(5, "0");
  }
  return Buffer.from((bits.match(/.{8}/g) || []).map((v) => parseInt(v, 2)));
}
export function totp(secret, time) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(Math.floor(time / 30000)));
  const h = crypto.createHmac("sha1", decode32(secret)).update(b).digest(),
    o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, "0");
}
export function checkTotp(secret, value, now) {
  return (
    /^\d{6}$/.test(value || "") &&
    [-1, 0, 1].some((i) => equal(value, totp(secret, now + i * 30000)))
  );
}
