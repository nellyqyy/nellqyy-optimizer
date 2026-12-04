import { app, dialog, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { atomicWrite, hash } from "./core/files.js";
import { runPowerShell, requireSuccess } from "./core/powershell.js";
import {
  gameExecutables,
  validateGameExe,
  gpuReadScript,
  gpuWriteScript,
  createGpuControl,
  backgroundListScript,
  backgroundCloseScript,
} from "./core/game-windows.js";
export function registerGameWindows({
  handle,
  operation,
  loadState,
  saveState,
  isBusy = () => false,
}) {
  const selectionPath = () =>
    path.join(app.getPath("userData"), "game-windows-executables.json");
  const selections = () =>
    fs.existsSync(selectionPath())
      ? JSON.parse(fs.readFileSync(selectionPath(), "utf8"))
      : {};
  const checkGame = (game) => {
    if (!Object.hasOwn(gameExecutables, game)) throw Error("Unknown game.");
  };
  const selected = (game) => {
    checkGame(game);
    const file = selections()[game];
    return file ? validateGameExe(game, file) : "";
  };
  const control = (file, log = () => {}) =>
    createGpuControl({
      key: "game-gpu-" + hash(file.toLowerCase()).slice(0, 24),
      read: async () =>
        JSON.parse(
          requireSuccess(
            await runPowerShell(gpuReadScript(file), () => {}, 15000),
          ),
        ),
      write: async (before, after) =>
        requireSuccess(
          await runPowerShell(gpuWriteScript(file, before, after), log, 15000),
        ),
      loadState,
      saveState,
    });
  const status = async (game) => {
    const file = selected(game);
    return {
      file,
      windows11:
        process.platform === "win32" &&
        Number(os.release().split(".")[2]) >= 22000,
      ...(file
        ? await control(file).status()
        : { enabled: false, recoverable: false, alreadyHigh: false }),
    };
  };
  handle("game-windows-status", (_e, p) => status(p?.game));
  handle("game-windows-select", async (_e, p) => {
    checkGame(p?.game);
    if (isBusy()) throw Error("Wait for the current operation to finish.");
    const old = selected(p.game);
    if (old) {
      const s = await control(old).status();
      if (s.enabled || s.recoverable)
        throw Error(
          "Restore the GPU preference before choosing a different executable.",
        );
    }
    const result = await dialog.showOpenDialog({
      title: "Choose the game executable (not the launcher)",
      properties: ["openFile"],
      filters: [{ name: "Windows executable", extensions: ["exe"] }],
    });
    if (result.canceled) return { canceled: true };
    if (isBusy() || selected(p.game) !== old)
      throw Error(
        "An operation or selection changed. Choose the executable again.",
      );
    if (old) {
      const current = await control(old).status();
      if (current.enabled || current.recoverable)
        throw Error("Restore the GPU preference before switching executables.");
    }
    if (isBusy()) throw Error("Wait for the current operation to finish.");
    const file = validateGameExe(p.game, result.filePaths[0]);
    if (!fs.statSync(file).isFile()) throw Error("Choose an executable file.");
    const saved = selections();
    saved[p.game] = file;
    atomicWrite(selectionPath(), JSON.stringify(saved, null, 2));
    return status(p.game);
  });
  operation("game-gpu-toggle", async (p, log) => {
    const file = selected(p?.game);
    if (!file || p.file !== file)
      throw Error("Select the game executable and refresh before applying.");
    if (p.enabled && !fs.existsSync(file))
      throw Error("The selected executable no longer exists.");
    log("Saving the original per-game graphics preference before writing.");
    return control(file, log).toggle(p.enabled);
  });
  handle("game-windowed-settings", async (_e, p) => {
    if (
      process.platform !== "win32" ||
      Number(os.release().split(".")[2]) < 22000
    )
      throw Error("This option requires Windows 11.");
    if (["cod", "wardogs", "bodycam"].includes(p?.game))
      throw Error(
        "CoD HQ uses DX12; the DX10/11 windowed-game option does not apply.",
      );
    const file = selected(p?.game);
    if (!file || p.file !== file)
      throw Error("Choose the game executable first.");
    await shell.openExternal("ms-settings:display-advancedgraphics");
    return {
      message:
        "Windows Graphics settings opened. Select or add " +
        file +
        ", then review Optimizations for windowed games. Windows 11 and compatible DX10/11 windowed games only. No setting was changed automatically.",
    };
  });
  handle("background-apps-read", async () =>
    JSON.parse(
      requireSuccess(
        await runPowerShell(backgroundListScript(), () => {}, 15000),
      ),
    ),
  );
  operation("background-apps-close", (p, log) =>
    runPowerShell(
      backgroundCloseScript(p?.items, p?.confirmed),
      log,
      15000,
    ).then(requireSuccess),
  );
}
