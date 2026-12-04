import crypto from "node:crypto";
import { fail, hash } from "../../server/security.js";
export function proofId(publicKey, route, raw, headers, now) {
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
    if (
      !crypto.verify(
        null,
        Buffer.from(`POST\n${route}\n${timestamp}\n${nonce}\n${hash(raw)}`),
        key,
        Buffer.from(signature, "base64url"),
      )
    )
      fail("DEVICE_MISMATCH");
    return hash(publicKey + "\n" + nonce);
  } catch (e) {
    if (e.reason) throw e;
    fail("DEVICE_MISMATCH");
  }
}
