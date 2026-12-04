import { app, dialog, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  seasonGame,
  seasonChanges,
  locateSeason,
  patchSeason,
  assertSeasonFile,
} from "../shared/season-config.js";
import { atomicWrite, decodeFile, hash } from "./core/files.js";
import { regularFile } from "./next-games.js";
import { requireClosed } from "./core/processes.js";
import { writeWithPowerShell } from "./core/script-write.js";
import { runPowerShell, requireSuccess, psQuote } from "./core/powershell.js";
const reg =
  "HKCU:\\Software\\Sucker Punch Productions\\Ghost of Tsushima DIRECTOR'S CUT\\Graphics";
export function registerSeasonGames({
  handle,
  operation,
  root,
  loadState,
  saveState,
  isBusy,
  requireClosed: ensureClosed = requireClosed,
  write = writeWithPowerShell,
}) {
  const selection = () =>
    path.join(app.getPath("userData"), "season-profiles.json");
  const selections = () =>
    fs.existsSync(selection())
      ? JSON.parse(fs.readFileSync(selection(), "utf8"))
      : {};
  const getFile = (game) => {
    seasonGame(game);
    const file = selections()[game];
    if (!file) throw Error("Choose your active configuration first.");
    regularFile(file);
    const bytes = fs.readFileSync(file),
      source = decodeFile(bytes);
    assertSeasonFile(game, source.text, file);
    return { file, bytes, ...source };
  };
  const readRegistry = async () =>
    JSON.parse(
      requireSuccess(
        await runPowerShell(`$key=Get-Item -LiteralPath ${psQuote(reg)} -ErrorAction Stop
$out=@{};foreach($name in @('AsyncCompute','NormalizedGammaDecodingPower')){if($key.GetValueNames() -contains $name -and $key.GetValueKind($name) -eq 'DWord'){$out[$name]=[string]$key.GetValue($name)}};ConvertTo-Json -InputObject $out -Compress`),
      ),
    );
  async function source(game) {
    if (game === "tsushima") {
      const values = await readRegistry();
      return { file: reg, values, hash: hash(JSON.stringify(values)) };
    }
    const s = getFile(game);
    return { ...s, hash: hash(s.bytes) };
  }
  const recordKey = (game, file) =>
    "season-" + game + "-" + hash(file.toLowerCase()).slice(0, 20);
  async function read(game) {
    const g = seasonGame(game);
    let s,
      error = "";
    try {
      s = await source(game);
    } catch (e) {
      error = e.message;
    }
    const r = s ? loadState()[recordKey(game, s.file)] : null;
    return {
      game,
      file: s?.file || selections()[game] || "",
      hash: s?.hash || "",
      error,
      recoverable: r?.status === "pending",
      items: g.fields.map((f) => {
        let current,
          reason = error;
        try {
          if (s) {
            current =
              game === "tsushima"
                ? s.values[f.id]
                : locateSeason(game, s.text, f).value;
            if (current === undefined || !f.values.includes(current))
              throw Error("Not supported by this version or current value.");
          }
        } catch (e) {
          reason = e.message;
        }
        return {
          ...f,
          current,
          available: !reason,
          reason,
          enabled:
            !!r?.edits?.some((e) => e.id === f.id && e.after === current) &&
            r?.status === "applied",
        };
      }),
    };
  }
  handle("season-read", (_e, p) => read(p?.game));
  handle("season-select", async (_e, p) => {
    const g = seasonGame(p?.game);
    if (g.format === "registry") return read(g.id);
    if (isBusy()) throw Error("Wait for the running operation.");
    const result = await dialog.showOpenDialog({
      title: "Choose " + g.filename,
      properties: ["openFile"],
      filters: [
        {
          name: g.name + " configuration",
          extensions: [g.filename.split(".").at(-1)],
        },
      ],
    });
    if (result.canceled) return { canceled: true };
    if (isBusy()) throw Error("Wait for the running operation.");
    const file = result.filePaths[0];
    regularFile(file);
    assertSeasonFile(g.id, decodeFile(fs.readFileSync(file)).text, file);
    atomicWrite(selection(), JSON.stringify({ ...selections(), [g.id]: file }));
    return read(g.id);
  });
  handle("season-folder", (_e, p) => {
    shell.showItemInFolder(getFile(p.game).file);
    return { success: true };
  });
  operation("season-apply", async (p, log) => {
    const g = seasonGame(p.game);
    if (p.restore !== undefined && typeof p.restore !== "boolean")
      throw Error("Invalid restore request.");
    await ensureClosed(g.id);
    const s = await source(g.id);
    if (s.file !== p.file || s.hash !== p.expectedHash)
      throw Error("Configuration changed. Refresh and review it again.");
    const state = loadState(),
      key = recordKey(g.id, s.file),
      old = state[key];
    let edits;
    if (p.restore === true) {
      if (!old?.edits?.length || old.status === "restored")
        return "Nothing to restore.";
      if (
        !old.backup ||
        !fs.existsSync(old.backup) ||
        hash(fs.readFileSync(old.backup)) !== old.backupHash
      )
        throw Error(
          "Backup integrity check failed. Keep the file unchanged and contact support.",
        );
      edits = old.edits.map((e) => ({ id: e.id, value: e.before }));
      for (const e of old.edits) {
        const current =
          g.format === "registry"
            ? s.values[e.id]
            : locateSeason(
                g.id,
                s.text,
                g.fields.find((f) => f.id === e.id),
              ).value;
        if (current !== e.after && current !== e.before)
          throw Error(
            "A setting changed outside the optimizer. Review your backup before restoring.",
          );
      }
    } else {
      if (old?.status === "pending")
        throw Error("Recover the previous operation first.");
      edits = seasonChanges(g.id, p.changes);
      if (
        g.id === "eldenring" &&
        edits.some((e) => e.id !== "QualitySetting")
      ) {
        const mode = g.fields.find((f) => f.id === "QualitySetting");
        let value;
        try {
          value = locateSeason(g.id, s.text, mode).value;
        } catch {}
        if (
          value &&
          (edits.find((e) => e.id === "QualitySetting")?.value ?? value) !==
            "CUSTOM"
        )
          throw Error(
            "Stage Custom quality mode alongside individual graphics changes.",
          );
      }
    }
    if (!p.restore) {
      const changed = edits.some(
        (e) =>
          (g.format === "registry"
            ? s.values[e.id]
            : locateSeason(
                g.id,
                s.text,
                g.fields.find((f) => f.id === e.id),
              ).value) !== e.value,
      );
      if (!changed)
        return "Selected settings already match. Nothing was changed.";
    }
    const current = (id) =>
      g.format === "registry"
        ? s.values[id]
        : locateSeason(
            g.id,
            s.text,
            g.fields.find((f) => f.id === id),
          ).value;
    const combined = new Map(
      (old?.status === "applied" ? old.edits : []).map((e) => [e.id, e]),
    );
    for (const e of edits) {
      if (current(e.id) === undefined) throw Error("Setting is unavailable.");
      combined.set(e.id, {
        id: e.id,
        before: combined.get(e.id)?.before ?? current(e.id),
        after: e.value,
      });
    }
    fs.mkdirSync(root(), { recursive: true });
    const backup = path.join(
      root(),
      "season-" + g.id + "-" + crypto.randomUUID() + ".bak",
    );
    atomicWrite(
      backup,
      g.format === "registry" ? JSON.stringify(s.values) : s.bytes,
    );
    const record = {
      kind: "season",
      game: g.id,
      file: s.file,
      backup,
      backupHash: hash(fs.readFileSync(backup)),
      edits: p.restore ? old.edits : [...combined.values()],
      status: "pending",
    };
    state[key] = record;
    saveState(state);
    log("Backup saved. Applying " + edits.length + " selected setting(s)…");
    if (g.format === "registry") {
      const script =
        `$key=Get-Item -LiteralPath ${psQuote(reg)}\n` +
        edits
          .map(
            (e) =>
              `if($key.GetValueKind(${psQuote(e.id)}) -ne 'DWord' -or [string]$key.GetValue(${psQuote(e.id)}) -ne ${psQuote(current(e.id))}){throw 'Registry value changed; recover before retrying.'}\n`,
          )
          .join("") +
        edits
          .map(
            (e) =>
              `Set-ItemProperty -LiteralPath ${psQuote(reg)} -Name ${psQuote(e.id)} -Value ${Number(e.value)}\n`,
          )
          .join("");
      requireSuccess(await runPowerShell(script, log));
      const values = await readRegistry();
      if (edits.some((e) => values[e.id] !== e.value))
        throw Error("Registry verification failed; use Recover.");
    } else {
      const output = s.encode(
        patchSeason(g.id, s.text, edits, { restore: !!p.restore }),
      );
      await write(s.file, s.hash, output, log);
      if (!fs.readFileSync(s.file).equals(output))
        throw Error("File verification failed; recover before retrying.");
    }
    state[key] = {
      ...record,
      status: p.restore ? "restored" : "applied",
      enabled: !p.restore,
    };
    saveState(state);
    return p.restore
      ? "Original settings restored and verified."
      : "Settings written and verified. Restart the game to use them.";
  });
}
