import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import profiles from "../shared/game-scripts.json" with { type: "json" };
import {
  gameFields,
  locateSetting,
  formatSetting,
  replaceSetting,
  sameConfigValue,
} from "../shared/game-config.js";
import { hash, atomicWrite } from "./core/files.js";
import { writeWithPowerShell } from "./core/script-write.js";
export function scriptLock(state, game, file, id) {
  return Object.values(state).find(
    (r) =>
      r.kind === "game-script" &&
      r.game === game &&
      r.file === file &&
      (r.enabled || r.status === "pending") &&
      r.edits?.some((e) => e.id === id),
  );
}
export function registerGameScripts({
  handle,
  operation,
  getFile,
  readFile,
  requireClosed,
  root,
  loadState,
  saveState,
  recordId,
  write = writeWithPowerShell,
}) {
  const key = (g, f, id) =>
    "script-" + g + "-" + hash(f.toLowerCase()).slice(0, 16) + "-" + id;
  const read = (game) => {
    let source,
      error = "";
    try {
      source = readFile(game);
    } catch (e) {
      error = e.message;
    }
    const state = loadState();
    return {
      file: source?.file || "",
      hash: source ? hash(source.bytes) : "",
      error,
      items: profiles
        .filter((p) => p.game === game)
        .map((p) => {
          let reason = error;
          const r = source && state[key(game, source.file, p.id)];
          if (source)
            try {
              for (const id of Object.keys(p.changes)) {
                const field = gameFields(game).find((i) => i.id === id);
                locateSetting(game, source.text, field);
                if (!r?.enabled && r?.status !== "pending") {
                  const single = state[recordId(game, source.file, id)],
                    group = scriptLock(state, game, source.file, id);
                  if (single?.enabled || single?.status === "pending" || group)
                    throw Error(
                      "Restore the existing " +
                        field.title +
                        " change before using this overlapping profile.",
                    );
                }
              }
            } catch (e) {
              reason = e.message;
            }
          const matches = r?.edits?.every((e) => {
            try {
              return sameConfigValue(
                locateSetting(
                  game,
                  source.text,
                  gameFields(game).find((i) => i.id === e.id),
                ).raw,
                e.afterRaw,
              );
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
          };
        }),
    };
  };
  handle("game-scripts-read", (_e, p) => read(p?.game));
  operation(
    "game-script-toggle",
    async ({ game, id, enabled, file, expectedHash }, log) => {
      const p = profiles.find((p) => p.game === game && p.id === id);
      if (!p || typeof enabled !== "boolean")
        throw Error("Unknown performance script.");
      if (file !== getFile(game))
        throw Error("Profile changed. Reload before applying.");
      await requireClosed(game, path.dirname(file));
      if (file !== getFile(game)) throw Error("Profile changed.");
      const s = readFile(game);
      if (hash(s.bytes) !== expectedHash)
        throw Error("Game file changed. Reload before applying.");
      const state = loadState(),
        k = key(game, file, id),
        previous = state[k];
      let record,
        text = s.text;
      if (enabled) {
        if (previous?.enabled || previous?.status === "pending")
          throw Error("Restore this script before reapplying.");
        if (game === "minecraft" && state["minecraft-editor"]?.enabled)
          throw Error("Restore the earlier Minecraft editor first.");
        const edits = [];
        for (const [fieldId, value] of Object.entries(p.changes)) {
          const item = gameFields(game).find((i) => i.id === fieldId),
            row = locateSetting(game, text, item);
          const owned = state[recordId(game, file, fieldId)];
          if (
            owned?.enabled ||
            owned?.status === "pending" ||
            scriptLock(state, game, file, fieldId)
          )
            throw Error(
              `Restore the existing ${item.title} change before applying this profile.`,
            );
          if (p.caps?.includes(fieldId)) {
            if (!Number.isFinite(Number(row.value)))
              throw Error("Unrecognized numeric value for " + item.title);
            if (Number(row.value) <= Number(value)) continue;
          }
          const afterRaw = formatSetting(game, item, value);
          if (!sameConfigValue(row.raw, afterRaw)) {
            edits.push({ id: fieldId, beforeRaw: row.raw, afterRaw });
            text = replaceSetting(game, text, item, afterRaw);
          }
        }
        if (!edits.length)
          return {
            status: "unchanged",
            message:
              "All values already match. No new change was made; the script stays off.",
          };
        // Restoring a captured quality preset could override unrelated active graphics tweaks.
        if (
          game === "warthunder" &&
          edits.some((e) => e.id === "custom-mode") &&
          Object.values(state).some(
            (r) =>
              r.game === game &&
              r.file === file &&
              (r.enabled || r.status === "pending") &&
              r.kind !== "game-script" &&
              gameFields(game).find((i) => i.id === r.id)?.section !==
                "launcher",
          )
        )
          throw Error(
            "Restore active War Thunder graphics tweaks before changing its quality preset.",
          );
        const backup = path.join(root(), `${id}-${crypto.randomUUID()}.bak`);
        atomicWrite(backup, s.bytes);
        record = {
          kind: "game-script",
          game,
          id,
          file,
          backup,
          backupHash: hash(s.bytes),
          edits,
          enabled: false,
          status: "pending",
        };
      } else {
        if (!previous?.enabled && previous?.status !== "pending")
          return "Already off.";
        if (hash(fs.readFileSync(previous.backup)) !== previous.backupHash)
          throw Error("Backup integrity check failed.");
        record = { ...previous, status: "pending" };
        if (
          game === "warthunder" &&
          record.edits.some((e) => e.id === "custom-mode") &&
          Object.entries(state).some(
            ([rk, r]) =>
              rk !== k &&
              r.game === game &&
              r.file === file &&
              (r.enabled || r.status === "pending") &&
              (r.kind === "game-script" ||
                gameFields(game).find((i) => i.id === r.id)?.section !==
                  "launcher"),
          )
        )
          throw Error(
            "Restore other active War Thunder graphics changes before restoring its quality preset.",
          );
        for (const e of record.edits) {
          const item = gameFields(game).find((i) => i.id === e.id),
            row = locateSetting(game, text, item);
          if (
            !sameConfigValue(row.raw, e.afterRaw) &&
            !sameConfigValue(row.raw, e.beforeRaw)
          )
            throw Error(
              `${item.title} changed outside this script. Review the backup.`,
            );
          text = replaceSetting(game, text, item, e.beforeRaw);
        }
      }
      state[k] = record;
      saveState(state);
      log("Original file backed up; pending recovery record saved.");
      await write(file, hash(s.bytes), s.encode(text), log);
      if (!fs.readFileSync(file).equals(s.encode(text)))
        throw Error("Verification failed. Restore the saved script profile.");
      state[k] = {
        ...record,
        enabled,
        status: enabled ? "applied" : "restored",
      };
      saveState(state);
      for (const e of record.edits)
        log(
          `${gameFields(game).find((i) => i.id === e.id).title}: ${enabled ? e.beforeRaw : e.afterRaw} → ${enabled ? e.afterRaw : e.beforeRaw}`,
        );
      return enabled
        ? "Game-specific script applied and verified. Launch the game to compare performance."
        : "Script values restored and verified; unrelated settings preserved.";
    },
  );
}
