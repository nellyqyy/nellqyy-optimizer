import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import catalog from "../shared/sodium-tweaks.json" with { type: "json" };
import { atomicWrite, decodeFile, hash } from "./core/files.js";
import { jsonBoolean, patchJsonBoolean } from "./core/json-scalar.js";
export function registerSodium({
  handle,
  operation,
  getProfile,
  requireClosed,
  root,
  loadState,
  saveState,
}) {
  function source() {
    const profile = getProfile();
    if (!profile) throw Error("Choose your Minecraft options.txt first.");
    const file = path.join(
      path.dirname(profile),
      "config",
      "sodium-options.json",
    );
    if (!fs.existsSync(file))
      throw Error(
        "Sodium config not found in this instance. Install a compatible Sodium version, launch once and exit.",
      );
    if (fs.statSync(file).size > 1024 * 1024)
      throw Error("Sodium config is too large.");
    const bytes = fs.readFileSync(file);
    return { profile, file, bytes, ...decodeFile(bytes) };
  }
  const recordId = (file, id) =>
    "sodium-" + hash(file.toLowerCase()).slice(0, 16) + "-" + id;
  function read() {
    let src,
      error = "";
    try {
      src = source();
    } catch (e) {
      error = e.message;
    }
    const state = loadState();
    return {
      file: src?.file || "",
      profile: src?.profile || getProfile(),
      hash: src ? hash(src.bytes) : "",
      error,
      items: catalog.map((item) => {
        let value,
          reason = error;
        try {
          if (src) value = jsonBoolean(src.text, "performance", item.key).value;
        } catch (e) {
          reason = e.message;
        }
        const rec = src && state[recordId(src.file, item.id)];
        return {
          ...item,
          current: value,
          available: typeof value === "boolean",
          reason,
          enabled: !!rec?.enabled && value === true,
          recoverable:
            rec?.status === "pending" ||
            (!!rec?.enabled && value === rec.before),
          status: rec?.status || "off",
        };
      }),
    };
  }
  handle("sodium-read", read);
  operation(
    "sodium-toggle",
    async ({ id, enabled, expectedHash, profile }, log) => {
      const item = catalog.find((i) => i.id === id);
      if (!item || typeof enabled !== "boolean")
        throw Error("Unknown Sodium option.");
      if (profile !== getProfile())
        throw Error("Minecraft instance changed. Reload first.");
      await requireClosed("minecraft");
      const src = source();
      if (src.profile !== profile || hash(src.bytes) !== expectedHash)
        throw Error("Config changed. Reload before applying.");
      const current = jsonBoolean(src.text, "performance", item.key).value,
        state = loadState(),
        key = recordId(src.file, id),
        previous = state[key];
      let next, record;
      if (enabled) {
        if (previous?.status === "pending")
          throw Error("Recover the interrupted change first.");
        if (previous?.enabled) {
          if (!current)
            throw Error(
              "Option changed outside the optimizer. Restore before reapplying.",
            );
          return "Already applied.";
        }
        if (current)
          return "Sodium already enables this option. No change or new active tweak was recorded.";
        const backup = path.join(
          root(),
          "sodium-" + crypto.randomUUID() + ".bak",
        );
        atomicWrite(backup, src.bytes);
        record = {
          file: src.file,
          id,
          backup,
          backupHash: hash(src.bytes),
          before: current,
          enabled: false,
          status: "pending",
        };
        next = true;
      } else {
        if (!previous?.enabled && previous?.status !== "pending")
          return "Already off.";
        if (hash(fs.readFileSync(previous.backup)) !== previous.backupHash)
          throw Error("Backup integrity check failed.");
        record = { ...previous, status: "pending" };
        next = previous.before;
      }
      const output = src.encode(
        patchJsonBoolean(src.text, "performance", item.key, next),
      );
      state[key] = record;
      saveState(state);
      log("Original Sodium value backed up.");
      atomicWrite(src.file, output);
      if (!fs.readFileSync(src.file).equals(output))
        throw Error(
          "Verification failed. Recover this option before retrying.",
        );
      state[key] = {
        ...record,
        enabled,
        status: enabled ? "applied" : "restored",
      };
      saveState(state);
      log(`${item.title}: ${current} → ${next}`);
      return enabled
        ? "Sodium option saved and verified. Restart Minecraft to use it."
        : "Original Sodium option restored; other options preserved.";
    },
  );
}
