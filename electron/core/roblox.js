import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { atomicWrite, decodeFile, replaceXmlQuality, hash } from "./files.js";
export function readRobloxSettings(file) {
  if (!fs.existsSync(file))
    throw Error(
      "Roblox desktop settings were not found. Open Roblox once, choose a graphics quality, then close it.",
    );
  const bytes = fs.readFileSync(file),
    source = decodeFile(bytes);
  const matches = [
    ...source.text.matchAll(
      /<(int|token)\s+name="SavedQualityLevel"\s*>(\d+)<\/\1>/g,
    ),
  ];
  if (matches.length !== 1)
    throw Error(
      "SavedQualityLevel was not found uniquely. No settings were changed.",
    );
  return {
    file,
    bytes,
    source,
    quality: Number(matches[0][2]),
    hash: hash(bytes),
  };
}
export function createRobloxEditor({ file, backupRoot, loadState, saveState }) {
  const key = "roblox-editor";
  const assertFree = (state) => {
    if (
      state["roblox-quality"]?.enabled ||
      state["roblox-quality"]?.status === "pending"
    )
      throw Error(
        "Turn off the Roblox low-quality tweak before using this editor.",
      );
    if (state[key]?.status === "pending")
      throw Error(
        "A graphics edit was interrupted. Review its backup before making another change.",
      );
  };
  return {
    read() {
      const data = readRobloxSettings(file);
      return {
        quality: data.quality,
        hash: data.hash,
        file,
        canRestore: !!loadState()[key]?.enabled,
      };
    },
    save({ quality, expectedHash }, log = () => {}) {
      if (!Number.isInteger(quality) || quality < 1 || quality > 10)
        throw Error("Choose a whole graphics quality level from 1 to 10.");
      const state = loadState();
      assertFree(state);
      const data = readRobloxSettings(file);
      if (expectedHash !== data.hash)
        throw Error(
          "Roblox settings changed since loading. Refresh before saving.",
        );
      if (data.quality === quality)
        return "Graphics quality is already set to that level. Nothing changed.";
      const old = state[key];
      if (old?.enabled && old.afterHash !== data.hash)
        throw Error(
          "Roblox changed the file since your last edit. Restore manually from backups to preserve newer settings.",
        );
      const output = data.source.encode(
        replaceXmlQuality(data.source.text, quality),
      );
      const record = old?.enabled
        ? { ...old }
        : {
            enabled: false,
            backup: path.join(
              backupRoot,
              `roblox-graphics-${crypto.randomUUID()}.xml`,
            ),
            file,
            beforeHash: data.hash,
          };
      if (!old?.enabled) {
        atomicWrite(record.backup, data.bytes);
        log("Original Roblox settings backed up.");
      }
      record.status = "pending";
      record.afterHash = hash(output);
      state[key] = record;
      saveState(state);
      atomicWrite(file, output);
      if (hash(fs.readFileSync(file)) !== record.afterHash)
        throw Error(
          "Graphics settings could not be verified. Review the backup before retrying.",
        );
      record.enabled = true;
      record.status = "applied";
      saveState(state);
      return `Roblox graphics quality ${quality} saved and verified. Start Roblox to use it.`;
    },
    restore(log = () => {}) {
      const state = loadState();
      assertFree(state);
      const record = state[key];
      if (!record?.enabled)
        throw Error("There is no graphics-editor change to undo.");
      if (hash(fs.readFileSync(file)) !== record.afterHash)
        throw Error(
          "The settings file changed after your edit. Open backups and restore manually to keep newer settings.",
        );
      const backup = fs.readFileSync(record.backup);
      if (hash(backup) !== record.beforeHash)
        throw Error("The original backup could not be verified.");
      record.status = "pending";
      saveState(state);
      atomicWrite(file, backup);
      if (hash(fs.readFileSync(file)) !== record.beforeHash)
        throw Error("Restore verification failed. Review the original backup.");
      record.enabled = false;
      record.status = "restored";
      saveState(state);
      log("Original settings restored and verified.");
      return "Roblox graphics settings restored.";
    },
  };
}
