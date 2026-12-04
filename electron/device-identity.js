import { windowsDeviceHash } from "./core/windows-device-hash.js";
import { app, safeStorage } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { atomicWrite } from "./core/files.js";
const exec = promisify(execFile);
export function createDeviceIdentity() {
  let pending;
  return () =>
    pending ||
    (pending = (async () => {
      if (process.platform !== "win32")
        throw Error("Licensing requires the Windows desktop app.");
      if (!safeStorage.isEncryptionAvailable())
        throw Error("Windows secure storage is unavailable.");
      const { stdout } = await exec(
        path.join(
          process.env.SystemRoot || "C:\\Windows",
          "System32",
          "reg.exe",
        ),
        [
          "query",
          "HKLM\\SOFTWARE\\Microsoft\\Cryptography",
          "/v",
          "MachineGuid",
          "/reg:64",
        ],
        { windowsHide: true, timeout: 10000 },
      );
      const deviceHash = windowsDeviceHash(stdout);
      const file = path.join(app.getPath("userData"), "device-key.bin");
      let pair;
      if (fs.existsSync(file)) {
        try {
          pair = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
          const publicKey = crypto
            .createPublicKey(pair.privateKey)
            .export({ type: "spki", format: "pem" })
            .toString();
          if (publicKey !== pair.publicKey) throw Error();
        } catch {
          throw Error(
            "The device key could not be unlocked. Contact support for a device reset.",
          );
        }
      } else {
        const keys = crypto.generateKeyPairSync("ed25519");
        pair = {
          privateKey: keys.privateKey
            .export({ type: "pkcs8", format: "pem" })
            .toString(),
          publicKey: keys.publicKey
            .export({ type: "spki", format: "pem" })
            .toString(),
        };
        atomicWrite(file, safeStorage.encryptString(JSON.stringify(pair)));
      }
      return { ...pair, deviceHash };
    })().catch((e) => {
      pending = null;
      throw e;
    }));
}
