import { validateNextShared } from "../shared/config-code.js";
import { app, dialog, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import profiles from "../shared/next-profiles.json" with { type: "json" };
import { atomicWrite, decodeFile, hash } from "./core/files.js";
import {
  locateNext,
  patchNext,
  assertNextIdentity,
  effectiveEdits,
} from "./core/next-config.js";
import { writeWithPowerShell } from "./core/script-write.js";
import { requireClosed as ensureClosed } from "./core/processes.js";
export function regularFile(file) {
  let p = path.resolve(file);
  for (;;) {
    if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink())
      throw Error("Linked files or folders are not supported.");
    const parent = path.dirname(p);
    if (p === parent) break;
    p = parent;
  }
  const s = fs.statSync(file);
  if (!s.isFile() || s.size > 4 * 1024 * 1024)
    throw Error("Choose a regular configuration file under 4 MB.");
}
export function registerNextGames({
  handle,
  operation,
  root,
  loadState,
  saveState,
  isBusy,
  requireClosed = ensureClosed,
  write = writeWithPowerShell,
}) {
  const selectionPath = () =>
      path.join(app.getPath("userData"), "next-game-profiles.json"),
    selections = () =>
      fs.existsSync(selectionPath())
        ? JSON.parse(fs.readFileSync(selectionPath(), "utf8"))
        : {};
  const selected = (game) => {
    if (!profiles.some((p) => p.game === game)) throw Error("Unknown game.");
    return selections()[game] || "";
  };
  const readFile = (game) => {
    const file = selected(game);
    if (!file)
      throw Error("Choose your game configuration to check available scripts.");
    regularFile(file);
    const bytes = fs.readFileSync(file),
      decoded = decodeFile(bytes);
    assertNextIdentity(game, decoded.text, file);
    return { file, bytes, ...decoded };
  };
  const key = (g, f, id) =>
    "next-" + g + "-" + hash(f.toLowerCase()).slice(0, 16) + "-" + id;
  const locks = (state, file, id, edits) =>
    Object.values(state).some(
      (r) =>
        r.kind === "next-game" &&
        r.file === file &&
        r.id !== id &&
        (r.enabled || r.status === "pending") &&
        r.edits.some((e) =>
          edits.some((x) => x.key === e.key && x.section === e.section),
        ),
    );
  const read = (game) => {
    let s,
      error = "";
    try {
      s = readFile(game);
    } catch (e) {
      error = e.message;
    }
    const state = loadState();
    return {
      file: s?.file || selected(game),
      hash: s ? hash(s.bytes) : "",
      error,
      items: profiles
        .filter((p) => p.game === game)
        .map((p) => {
          let reason = error;
          const r = s && state[key(game, s.file, p.id)];
          if (s)
            try {
              if (
                locks(
                  state,
                  s.file,
                  p.id,
                  effectiveEdits(game, s.text, p.edits),
                )
              )
                throw Error("Restore the overlapping preset first.");
            } catch (e) {
              reason = e.message;
            }
          const matches =
            !!s &&
            r?.edits?.every((e) => {
              try {
                return locateNext(game, s.text, e).value === e.value;
              } catch {
                return false;
              }
            });
          return {
            ...p,
            available: !reason,
            reason,
            enabled: !!r?.enabled && !!matches,
            recoverable: r?.status === "pending" || (!!r?.enabled && !matches),
            current: s
              ? p.edits.map((e) => {
                  try {
                    return {
                      key: e.key,
                      value: locateNext(game, s.text, e).value,
                      target: effectiveEdits(game, s.text, [e])[0].value,
                    };
                  } catch {
                    return {
                      key: e.key,
                      value: "Unavailable",
                      target: e.value,
                    };
                  }
                })
              : [],
          };
        }),
    };
  };
  handle("next-game-read", (_e, p) => read(p?.game));
  handle("next-game-select", async (_e, p) => {
    const old = selected(p?.game);
    if (isBusy()) throw Error("Wait for the current operation.");
    const result = await dialog.showOpenDialog({
      title: "Choose " + p.game + " configuration",
      properties: ["openFile"],
      filters: [
        {
          name: "Game configuration",
          extensions: ["ini", "txt", "vcfg", "DayZProfile", "profile"],
        },
      ],
    });
    if (result.canceled) return { canceled: true };
    if (isBusy() || selected(p.game) !== old)
      throw Error("Selection changed. Try again.");
    const file = result.filePaths[0];
    regularFile(file);
    assertNextIdentity(p.game, decodeFile(fs.readFileSync(file)).text, file);
    atomicWrite(
      selectionPath(),
      JSON.stringify({ ...selections(), [p.game]: file }),
    );
    return read(p.game);
  });
  handle("next-game-folder", (_e, p) => {
    shell.showItemInFolder(readFile(p?.game).file);
    return { success: true };
  });
  operation("next-game-toggle", async (p, log) => {
    const profile = profiles.find((x) => x.game === p.game && x.id === p.id);
    if (!profile || typeof p.enabled !== "boolean")
      throw Error("Unknown script.");
    await requireClosed(p.game);
    const s = readFile(p.game);
    if (s.file !== p.file || hash(s.bytes) !== p.expectedHash)
      throw Error("The selected file changed. Refresh before applying.");
    const state = loadState(),
      k = key(p.game, s.file, p.id),
      prior = state[k];
    let record, text;
    if (p.enabled) {
      if (prior?.enabled || prior?.status === "pending")
        throw Error("Restore this script before reapplying.");
      const requested = p.sharedEdits
        ? validateNextShared(p.game, { id: p.id, edits: p.sharedEdits }).edits
        : null;
      const edits = effectiveEdits(p.game, s.text, profile.edits).map((e, i) =>
        requested ? { ...e, value: requested[i].value } : e,
      );
      if (locks(state, s.file, p.id, edits))
        throw Error("Restore overlapping presets first.");
      if (edits.every((e) => e.before === e.value))
        return {
          status: "unchanged",
          message:
            "These values already match or are lower. No change made; the script stays off.",
        };
      text = patchNext(p.game, s.text, edits);
      const backup = path.join(
        root(),
        `next-${p.game}-${crypto.randomUUID()}.bak`,
      );
      atomicWrite(backup, s.bytes);
      record = {
        kind: "next-game",
        game: p.game,
        id: p.id,
        file: s.file,
        edits,
        backup,
        backupHash: hash(s.bytes),
        enabled: false,
        status: "pending",
      };
    } else {
      if (!prior?.enabled && prior?.status !== "pending")
        return { status: "unchanged", message: "Already off." };
      if (hash(fs.readFileSync(prior.backup)) !== prior.backupHash)
        throw Error("Backup integrity check failed.");
      for (const e of prior.edits) {
        const value = locateNext(p.game, s.text, e).value;
        if (value !== e.value && value !== e.before)
          throw Error(
            `${e.key} changed outside the optimizer. Review your backup before restoring.`,
          );
      }
      text = patchNext(
        p.game,
        s.text,
        prior.edits.map((e) => ({ ...e, value: e.before })),
      );
      record = { ...prior, status: "pending" };
    }
    state[k] = record;
    saveState(state);
    log("Original values backed up. Writing selected settings…");
    await write(s.file, hash(s.bytes), s.encode(text), log);
    if (!fs.readFileSync(s.file).equals(s.encode(text)))
      throw Error("File verification failed; recovery record retained.");
    state[k] = {
      ...record,
      enabled: p.enabled,
      status: p.enabled ? "applied" : "restored",
    };
    saveState(state);
    for (const e of record.edits)
      log(
        `${e.key}: ${p.enabled ? e.before : e.value} → ${p.enabled ? e.value : e.before}`,
      );
    return p.enabled
      ? "Changes written and verified. Launch the game and compare the same scene."
      : "Original values restored; unrelated settings preserved.";
  });
}
