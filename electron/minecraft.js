import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { app, dialog } from "electron";
import { atomicWrite, hash } from "./core/files.js";
import { requireClosed } from "./core/processes.js";
export const MC_RANGES = {
  renderDistance: [2, 32],
  simulationDistance: [2, 32],
  maxFps: [10, 260],
  graphicsMode: [0, 2],
  particles: [0, 2],
};
export function patchMinecraft(text, values) {
  let output = text;
  for (const [key, value] of Object.entries(values)) {
    const range = MC_RANGES[key];
    if (
      !range ||
      !Number.isInteger(value) ||
      value < range[0] ||
      value > range[1]
    )
      throw Error("Invalid Minecraft setting.");
    let count = 0;
    output = output.replace(
      new RegExp(`^(${key}:)[^\\r\\n]*`, "gm"),
      (_m, p) => {
        count++;
        return p + value;
      },
    );
    if (count !== 1)
      throw Error(`${key} is missing or duplicated. Set it in game first.`);
  }
  return output;
}
export function registerMinecraft({
  handle,
  operation,
  root,
  loadState,
  saveState,
}) {
  const selection = path.join(
    app.getPath("userData"),
    "minecraft-profile.json",
  );
  let file = path.join(
    process.env.APPDATA || app.getPath("appData") || app.getPath("userData"),
    ".minecraft",
    "options.txt",
  );
  try {
    file = JSON.parse(fs.readFileSync(selection)).file;
  } catch {}
  function read() {
    if (!fs.existsSync(file))
      throw Error(
        "Select the options.txt inside your Minecraft Java instance. Launch that instance once first.",
      );
    const bytes = fs.readFileSync(file),
      text = bytes.toString("utf8"),
      values = {};
    for (const k of Object.keys(MC_RANGES)) {
      const matches = [
        ...text.matchAll(new RegExp(`^${k}:([^\\r\\n]+)`, "gm")),
      ];
      if (matches.length === 1 && Number.isFinite(Number(matches[0][1])))
        values[k] = Number(matches[0][1]);
    }
    return {
      file,
      hash: hash(bytes),
      values,
      canRestore:
        !!loadState()["minecraft-editor"]?.enabled &&
        loadState()["minecraft-editor"].file === file,
    };
  }
  handle("minecraft-read", read);
  handle("minecraft-select", async () => {
    const r = await dialog.showOpenDialog({
      title: "Choose Minecraft Java options.txt",
      properties: ["openFile"],
      filters: [{ name: "Minecraft options", extensions: ["txt"] }],
    });
    if (r.canceled) return { canceled: true };
    const chosen = r.filePaths[0];
    if (path.basename(chosen).toLowerCase() !== "options.txt")
      throw Error("Choose the options.txt file, not a world or launcher file.");
    file = chosen;
    atomicWrite(selection, JSON.stringify({ file }));
    return read();
  });
  operation("minecraft-save", async ({ values, expectedHash }, log) => {
    const selected = file;
    await requireClosed("minecraft");
    if (selected !== file)
      throw Error("Profile selection changed. Reload before saving.");
    const info = read();
    if (info.hash !== expectedHash)
      throw Error("Minecraft settings changed. Reload before saving.");
    const state = loadState(),
      old = state["minecraft-editor"];
    if (old?.status === "pending")
      throw Error("An interrupted write needs manual recovery from backups.");
    if (old?.enabled && (old.file !== file || old.afterHash !== info.hash))
      throw Error(
        "Restore the previous Minecraft edit or review its backup before editing another file.",
      );
    const bytes = fs.readFileSync(file),
      output = Buffer.from(patchMinecraft(bytes.toString("utf8"), values));
    if (bytes.equals(output)) return "No settings changed.";
    const record = old?.enabled
      ? { ...old }
      : {
          file,
          backup: path.join(root(), `minecraft-${crypto.randomUUID()}.txt`),
          beforeHash: info.hash,
        };
    if (!old?.enabled) atomicWrite(record.backup, bytes);
    record.status = "pending";
    record.afterHash = hash(output);
    state["minecraft-editor"] = record;
    saveState(state);
    atomicWrite(file, output);
    if (hash(fs.readFileSync(file)) !== record.afterHash)
      throw Error("Minecraft write verification failed.");
    record.enabled = true;
    record.status = "applied";
    saveState(state);
    log("Saved and verified Minecraft options.txt.");
    return "Launch this Java instance to use the saved settings.";
  });
  operation("minecraft-restore", async () => {
    await requireClosed("minecraft");
    const state = loadState(),
      record = state["minecraft-editor"];
    if (!record?.enabled) throw Error("No Minecraft edit to restore.");
    if (record.file !== file)
      throw Error(
        "Select the original edited Minecraft profile before restoring.",
      );
    if (hash(fs.readFileSync(record.file)) !== record.afterHash)
      throw Error(
        "Minecraft settings changed outside this edit. Restore manually from the backup.",
      );
    const bytes = fs.readFileSync(record.backup);
    if (hash(bytes) !== record.beforeHash)
      throw Error("Backup integrity check failed.");
    atomicWrite(record.file, bytes);
    if (hash(fs.readFileSync(record.file)) !== record.beforeHash)
      throw Error("Restore verification failed.");
    record.enabled = false;
    record.status = "restored";
    saveState(state);
    return "Original Minecraft settings restored.";
  });
}
