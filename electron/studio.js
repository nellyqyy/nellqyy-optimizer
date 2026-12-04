import { app, dialog, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  studioGame,
  studioFilenames,
  launchModes,
} from "../shared/studio-profiles.js";
import {
  validateLocation,
  readStudio,
  changeStudio,
} from "./core/studio-config.js";
import { atomicWrite, decodeFile, hash } from "./core/files.js";
import { noLinks } from "./core/app-cache.js";
import { requireClosed } from "./core/processes.js";
import { writeWithPowerShell } from "./core/script-write.js";
export function registerStudio({
  handle,
  operation,
  root,
  loadState,
  saveState,
  isBusy,
  ensureClosed = requireClosed,
  write = writeWithPowerShell,
}) {
  const prefs = () => path.join(app.getPath("userData"), "studio-files.json"),
    saved = () =>
      fs.existsSync(prefs())
        ? JSON.parse(fs.readFileSync(prefs(), "utf8"))
        : {};
  function read(id, file) {
    validateLocation(
      id,
      file,
      [
        app.getPath("documents"),
        process.env.LOCALAPPDATA,
        process.env.ProgramFiles,
        process.env["ProgramFiles(x86)"],
      ].filter(Boolean),
    );
    noLinks(file);
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.nlink !== 1 || st.size > 4 * 1024 * 1024)
      throw Error("Select a regular game settings file under 4 MB.");
    const bytes = fs.readFileSync(file),
      src = decodeFile(bytes);
    if (!src.encode(src.text).equals(bytes))
      throw Error("Unsupported text encoding.");
    return {
      ...src,
      bytes,
      file,
      hash: hash(bytes),
      items: readStudio(id, src.text),
    };
  }
  const key = (id) => "studio-profile-" + id;
  function status(id) {
    studioGame(id);
    const record = loadState()[key(id)],
      file = saved()[id] || "";
    let snap;
    try {
      if (file) snap = read(id, file);
    } catch (e) {
      return { file, items: [], error: e.message, restore: !!record };
    }
    return {
      file,
      hash: snap?.hash,
      items: snap?.items || [],
      restore: !!record,
      applied:
        record?.status === "applied" && snap?.hash === record?.after
          ? record?.changes || []
          : [],
    };
  }
  handle("studio-read", (_e, p) => status(p.id));
  handle("studio-select", async (_e, p) => {
    const id = p.id;
    studioGame(id);
    if (!studioFilenames(id).length || isBusy() || loadState()[key(id)])
      throw Error("Restore the current profile before choosing another file.");
    const r = await dialog.showOpenDialog({
      title: "Select " + studioFilenames(id).join(" or "),
      properties: ["openFile"],
    });
    if (r.canceled) return { canceled: true };
    const f = r.filePaths[0];
    if (isBusy() || loadState()[key(id)])
      throw Error("Selection changed. Try again.");
    if (!read(id, f).items.some((i) => i.current !== null))
      throw Error("No recognised settings in this file.");
    atomicWrite(prefs(), JSON.stringify({ ...saved(), [id]: f }));
    return status(id);
  });
  operation("studio-change", async (p, log) => {
    studioGame(p.id);
    await ensureClosed(p.id);
    if (p.restore !== undefined && typeof p.restore !== "boolean")
      throw Error("Invalid restore request.");
    const file = saved()[p.id];
    if (!file || file !== p.file)
      throw Error("Select and review your local profile.");
    const s = read(p.id, file),
      state = loadState(),
      k = key(p.id),
      rec = state[k];
    if (s.hash !== p.expectedHash)
      throw Error("File changed. Refresh before applying.");
    let output;
    if (p.restore === true) {
      if (!rec || rec.file !== file) throw Error("No backup for this profile.");
      if (s.hash !== rec.after && s.hash !== rec.before)
        throw Error(
          "The game or another tool changed this file. Restore manually from Backups to preserve newer changes.",
        );
      output = fs.readFileSync(rec.backup);
      if (hash(output) !== rec.before)
        throw Error("Backup integrity check failed.");
    } else {
      if (rec)
        throw Error("Restore this profile before applying another comparison.");
      output = s.encode(changeStudio(p.id, s.text, p.changes));
      if (output.equals(s.bytes))
        return {
          status: "unchanged",
          message: "The selected values already match.",
        };
      const backup = path.join(
        root(),
        "studio-" + p.id + "-" + crypto.randomUUID() + ".bak",
      );
      atomicWrite(backup, s.bytes);
      state[k] = {
        file,
        backup,
        before: s.hash,
        after: hash(output),
        game: p.id,
        enabled: false,
        status: "pending",
        changes: p.changes.map(({ key, value }) => ({ key, value })),
      };
      saveState(state);
      log("Original file backed up.");
    }
    if (!output.equals(s.bytes)) await write(file, s.hash, output, log);
    if (!fs.readFileSync(file).equals(output))
      throw Error("Write verification failed; backup retained.");
    if (p.restore) {
      delete state[k];
    } else {
      state[k].status = "applied";
      state[k].enabled = true;
    }
    saveState(state);
    return p.restore
      ? "Original file restored and verified."
      : "Selected values saved and verified. Restart the game.";
  });
  handle("studio-launch", async (_e, p) => {
    const g = studioGame(p.id),
      m = launchModes(p.id).find((x) => x.id === p.mode);
    if (!m) throw Error("Unknown launch profile.");
    await shell.openExternal(
      m.args
        ? "steam://run/" + g.steamId + "//" + encodeURIComponent(m.args) + "/"
        : "steam://rungameid/" + g.steamId,
    );
    return { message: "Launch request sent to Steam." };
  });
}
