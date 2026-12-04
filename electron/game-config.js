import { registerNewGameTools } from "./newgame-tools.js";
import { registerGameScripts, scriptLock } from "./game-scripts.js";
import { registerSodium } from "./sodium.js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { app, dialog, shell } from "electron";
import { atomicWrite, decodeFile, hash } from "./core/files.js";
import { requireClosed } from "./core/processes.js";
import {
  gameFields,
  locateSetting,
  formatSetting,
  replaceSetting,
  sameConfigValue,
} from "../shared/game-config.js";
const filenames = {
  minecraft: "options.txt",
  rust: "client.cfg",
  warthunder: "config.blk",
  dbd: "GameUserSettings.ini",
  apex: "videoconfig.txt",
  cod: "s.1.0.cod24.txt",
};
export function validGameFilename(game, file) {
  const name = path.basename(file).toLowerCase();
  return game === "cod"
    ? /^s\.1\.0\.cod(?:24|25)\.txt(?:[01])?$/.test(name)
    : name === filenames[game]?.toLowerCase();
}
function discover(game) {
  if (game === "dbd")
    return ["WindowsClient", "WindowsNoEditor", "Windows"].map((dir) =>
      path.join(
        process.env.LOCALAPPDATA || app.getPath("userData"),
        "DeadByDaylight",
        "Saved",
        "Config",
        dir,
        "GameUserSettings.ini",
      ),
    );
  if (game === "apex")
    return [
      path.join(
        app.getPath("home"),
        "Saved Games",
        "Respawn",
        "Apex",
        "local",
        "videoconfig.txt",
      ),
    ];
  if (game === "cod") {
    const dir = path.join(app.getPath("documents"), "Call of Duty", "players");
    try {
      return fs
        .readdirSync(dir)
        .filter((n) => validGameFilename(game, n))
        .map((n) => path.join(dir, n));
    } catch {
      return [];
    }
  }
  if (game === "minecraft")
    return [
      path.join(
        process.env.APPDATA ||
          app.getPath("appData") ||
          app.getPath("userData"),
        ".minecraft",
        "options.txt",
      ),
    ];
  const roots = [
    path.join(
      process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
      "Steam",
    ),
    path.join(process.env.ProgramFiles || "C:\\Program Files", "Steam"),
  ];
  for (const root of [...roots])
    try {
      const vdf = fs.readFileSync(
        path.join(root, "steamapps", "libraryfolders.vdf"),
        "utf8",
      );
      for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g))
        roots.push(m[1].replaceAll("\\\\", "\\"));
    } catch {}
  const files = [...new Set(roots)].map((r) =>
    path.join(
      r,
      "steamapps",
      "common",
      game === "rust" ? "Rust" : "War Thunder",
      ...(game === "rust" ? ["cfg", "client.cfg"] : ["config.blk"]),
    ),
  );
  if (game === "warthunder")
    files.push(
      path.join(
        process.env.LOCALAPPDATA || app.getPath("userData"),
        "WarThunder",
        "config.blk",
      ),
    );
  return files;
}
export function registerGameConfig({
  handle,
  operation,
  root,
  loadState,
  saveState,
}) {
  const prefs = path.join(app.getPath("userData"), "game-config-profiles.json");
  let selected = {};
  try {
    selected = JSON.parse(fs.readFileSync(prefs));
  } catch {}
  const recordId = (game, file, id) =>
    `game-file-${game}-${hash(file.toLowerCase()).slice(0, 16)}-${id}`;
  function getFile(game) {
    if (!filenames[game]) throw Error("Unsupported game.");
    let file = selected[game];
    if (!file && game === "minecraft")
      try {
        file = JSON.parse(
          fs.readFileSync(
            path.join(app.getPath("userData"), "minecraft-profile.json"),
          ),
        ).file;
      } catch {}
    if (!file) {
      const found = discover(game).filter((f) => fs.existsSync(f));
      if (found.length > 1)
        throw Error(
          "Multiple game profiles found. Choose the exact file used by your game.",
        );
      file = found[0];
    }
    if (!file) return "";
    if (typeof file !== "string" || !validGameFilename(game, file))
      throw Error("Choose the game settings file.");
    return file;
  }
  function readFile(game) {
    const file = getFile(game);
    if (!file || !fs.existsSync(file))
      throw Error(
        `Choose your ${filenames[game]}. Start the game once, change a graphics setting and exit first.`,
      );
    if (fs.statSync(file).size > 2 * 1024 * 1024)
      throw Error("Settings file is too large.");
    const bytes = fs.readFileSync(file);
    return { file, bytes, ...decodeFile(bytes) };
  }
  function read(game) {
    let source,
      error = "";
    try {
      source = readFile(game);
    } catch (e) {
      error = e.message;
    }
    const state = loadState();
    const items = gameFields(game).map((item) => {
      let row,
        reason = "";
      try {
        if (!source) throw Error(error);
        row = locateSetting(game, source.text, item);
      } catch (e) {
        reason = e.message;
      }
      const record = source && state[recordId(game, source.file, item.id)];
      const conflict =
        !!record &&
        (record.enabled || record.status === "pending") &&
        !sameConfigValue(row?.raw, record.afterRaw) &&
        !sameConfigValue(row?.raw, record.beforeRaw);
      if (source && scriptLock(state, game, source.file, item.id))
        reason =
          "Restore the owning Windows script profile before editing this setting.";
      return {
        ...item,
        current: row?.value ?? null,
        available: !!row && !reason,
        reason,
        enabled:
          !!record?.enabled && sameConfigValue(row?.raw, record.afterRaw),
        status: conflict ? "conflict" : record?.status || "off",
        recoverable:
          record?.status === "pending" ||
          (!!record?.enabled && sameConfigValue(row?.raw, record.beforeRaw)),
        backup: !!record?.backup,
      };
    });
    let custom = true;
    if (game === "warthunder" && source)
      try {
        custom =
          locateSetting(
            game,
            source.text,
            gameFields(game).find((i) => i.id === "custom-mode"),
          ).value === "custom";
      } catch {
        custom = false;
      }
    return {
      file: source?.file || "",
      hash: source ? hash(source.bytes) : "",
      items,
      error,
      custom,
      legacyMinecraft:
        game === "minecraft" && !!state["minecraft-editor"]?.enabled,
    };
  }
  registerGameScripts({
    handle,
    operation,
    getFile,
    readFile,
    requireClosed,
    root,
    loadState,
    saveState,
    recordId,
  });
  registerNewGameTools({
    handle,
    operation,
    root,
    loadState,
    saveState,
    getFile,
    readFile,
  });
  registerSodium({
    handle,
    operation,
    getProfile: () => getFile("minecraft"),
    requireClosed,
    root,
    loadState,
    saveState,
  });
  handle("game-config-read", (_e, p) => read(p?.game));
  handle("game-config-select", async (_e, p) => {
    const game = p?.game;
    if (!filenames[game]) throw Error("Unsupported game.");
    const r = await dialog.showOpenDialog({
      title: `Choose ${filenames[game]}`,
      properties: ["openFile"],
      filters: [
        {
          name: filenames[game],
          extensions:
            game === "cod"
              ? ["txt", "txt0", "txt1"]
              : [filenames[game].split(".").pop()],
        },
      ],
    });
    if (r.canceled) return { canceled: true };
    const file = r.filePaths[0];
    if (!validGameFilename(game, file))
      throw Error(
        game === "cod"
          ? "Select s.1.0.cod24.txt0/.txt1 or s.1.0.cod25.txt0/.txt1 from Documents\\Call of Duty\\players."
          : `Select ${filenames[game]}.`,
      );
    const previous = selected[game];
    selected[game] = file;
    const result = read(game);
    if (result.error) {
      if (previous) selected[game] = previous;
      else delete selected[game];
      throw Error(result.error);
    }
    if (game === "cod" && !result.items.some((item) => item.current !== null)) {
      if (previous) selected[game] = previous;
      else delete selected[game];
      throw Error(
        "This file has no supported Call of Duty settings. Choose the active s.1.0.cod24/25 .txt, .txt0, or .txt1 profile from Documents\\Call of Duty\\players.",
      );
    }
    atomicWrite(prefs, JSON.stringify(selected));
    return result;
  });
  handle("game-config-folder", async (_e, p) => {
    const file = getFile(p?.game);
    if (!file || !fs.existsSync(file)) throw Error("Choose a profile first.");
    await shell.showItemInFolder(file);
    return { success: true };
  });
  operation(
    "game-config-toggle",
    async ({ game, id, enabled, value, expectedHash, file }, log) => {
      const item = gameFields(game).find((i) => i.id === id);
      if (!item || typeof enabled !== "boolean")
        throw Error("Unknown game setting.");
      if (file !== getFile(game))
        throw Error("Profile changed. Reload before applying.");
      await requireClosed(game, path.dirname(file));
      if (file !== getFile(game))
        throw Error("Profile changed. Reload before applying.");
      const source = readFile(game);
      if (hash(source.bytes) !== expectedHash)
        throw Error("The file changed since loading. Reload before applying.");
      const state = loadState(),
        key = recordId(game, file, id);
      let previous = state[key];
      const row = locateSetting(game, source.text, item);
      if (scriptLock(state, game, file, id))
        throw Error(
          "Restore the Windows script profile that owns this setting first.",
        );
      if (game === "minecraft" && state["minecraft-editor"]?.enabled)
        throw Error(
          "Restore the earlier Minecraft editor change first using the legacy restore button.",
        );
      if (
        previous?.status === "pending" &&
        !sameConfigValue(row.raw, previous.beforeRaw) &&
        !sameConfigValue(row.raw, previous.afterRaw)
      )
        throw Error(
          "Interrupted change conflicts with this file. Review the backup.",
        );
      if (enabled && previous?.enabled) {
        if (!sameConfigValue(row.raw, previous.afterRaw))
          throw Error(
            "This setting changed outside the optimizer. Restore or review its backup.",
          );
        if (row.value.toLowerCase() !== String(value).toLowerCase())
          throw Error("Restore this tweak before applying a different value.");
        return "Already applied.";
      }
      if (game === "warthunder") {
        if (
          id !== "custom-mode" &&
          item.section !== "launcher" &&
          enabled &&
          locateSetting(
            game,
            source.text,
            gameFields(game).find((i) => i.id === "custom-mode"),
          ).value !== "custom"
        )
          throw Error(
            "Apply Custom graphics profile first so the launcher uses individual settings.",
          );
        if (
          id === "custom-mode" &&
          !enabled &&
          Object.values(state).some(
            (r) =>
              r.game === game &&
              r.file === file &&
              r.id !== id &&
              (r.kind === "game-script" ||
                gameFields(game).find((i) => i.id === r.id)?.section !==
                  "launcher") &&
              (r.enabled || r.status === "pending"),
          )
        )
          throw Error(
            "Restore the other War Thunder tweaks before restoring its quality preset.",
          );
      }
      if (!enabled) {
        if (!previous?.enabled && previous?.status !== "pending")
          return "Already off.";
        if (
          !sameConfigValue(row.raw, previous.afterRaw) &&
          !sameConfigValue(row.raw, previous.beforeRaw)
        )
          throw Error(
            "This setting changed outside the optimizer. Review the backup before restoring.",
          );
        const backup = fs.readFileSync(previous.backup);
        if (hash(backup) !== previous.backupHash)
          throw Error("Backup integrity check failed.");
        const output = source.encode(
          replaceSetting(game, source.text, item, previous.beforeRaw),
        );
        atomicWrite(file, output);
        if (!fs.readFileSync(file).equals(output))
          throw Error("Restore verification failed.");
        state[key] = { ...previous, enabled: false, status: "restored" };
        saveState(state);
        log("Original value restored; other settings preserved.");
        return "Restore verified.";
      }
      if (previous?.status === "pending")
        throw Error("Restore the interrupted change before applying again.");
      const afterRaw = formatSetting(game, item, value);
      if (row.value.toLowerCase() === String(value).toLowerCase())
        return "The file already has this value. Nothing was changed; no new tweak was enabled.";
      const output = source.encode(
        replaceSetting(game, source.text, item, afterRaw),
      );
      const backup = path.join(
        root(),
        `${game}-${id}-${crypto.randomUUID()}.bak`,
      );
      atomicWrite(backup, source.bytes);
      const record = {
        game,
        id,
        file,
        backup,
        backupHash: hash(source.bytes),
        beforeRaw: row.raw,
        afterRaw,
        enabled: false,
        status: "pending",
      };
      state[key] = record;
      saveState(state);
      log(`Backed up ${filenames[game]}.`);
      atomicWrite(file, output);
      if (!fs.readFileSync(file).equals(output))
        throw Error(
          "Write verification failed. Use Restore to recover the backup.",
        );
      state[key] = { ...record, enabled: true, status: "applied" };
      saveState(state);
      log(`${item.title}: ${row.value} → ${value}`);
      return "Setting saved and verified. Launch the game to use it.";
    },
  );
}
