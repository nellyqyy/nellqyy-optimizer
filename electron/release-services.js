import fs from "node:fs";
import path from "node:path";
import { app, clipboard, shell, dialog } from "electron";
import updater from "electron-updater";
import { atomicWrite } from "./core/files.js";
import manifestRules from "../shared/update-manifest.cjs";
import { SignedGitHubProvider } from "./signed-updates.js";
import resources from "../shared/resources.json" with { type: "json" };
import games from "../shared/game-library.json" with { type: "json" };
export function updateFailure(error) {
  const message = String(error?.message || error || "");
  if (
    /SQ_UPDATE_SIGNATURE|manifest signature/i.test(message + " " + error?.code)
  )
    return "The update manifest could not be verified. Nothing was installed. Contact support or retry after the publisher fixes the release.";
  if (
    /latest\.yml|ERR_UPDATER_CHANNEL_FILE_NOT_FOUND|404|No published versions|Unable to find latest version/i.test(
      message,
    )
  )
    return "No public update release is available. The publisher must upload latest.yml, the matching installer and blockmap as assets of a published GitHub Release.";
  if (/sha512|checksum|ERR_UPDATER_CHECKSUM_MISMATCH/i.test(message))
    return "Update integrity check failed. The installer and latest.yml must come from the same build. Nothing was installed.";
  return "Update check or download failed. Check your connection and retry later.";
}
export function createReleaseServices({
  config,
  handle,
  auth,
  getWindow,
  getPreferences,
  isBusy,
}) {
  const { autoUpdater } = updater;
  let update = {
      state: "unconfigured",
      message: "The publisher has not connected a release repository yet.",
    },
    checking = false,
    sending = false;
  const retryFile = path.join(app.getPath("userData"), "feedback-retry.json");
  let retryAt = 0;
  try {
    retryAt = JSON.parse(fs.readFileSync(retryFile)).retryAt || 0;
  } catch {}
  function setUpdate(state, message, extra = {}) {
    update = { state, message, ...extra };
    getWindow()?.webContents.send("update-status", update);
  }
  const release = config.updates;
  const configured =
    release &&
    /^[\w.-]{1,100}$/.test(release.owner) &&
    /^[\w.-]{1,100}$/.test(release.repo);
  if (configured) {
    autoUpdater.autoDownload = getPreferences().autoDownloadUpdates !== false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.setFeedURL({
      provider: "custom",
      updateProvider: SignedGitHubProvider,
      owner: release.owner,
      repo: release.repo,
      manifestPublicKey: release.manifestPublicKey,
      minimumVersion: () => auth.minimumVersion(),
      onVerificationFailure: () => {
        void auth
          .reportSecurityEvent?.("UPDATE_VERIFICATION_FAILED")
          .catch(() => {});
      },
    });
    setUpdate("idle", "Ready to check for updates.");
    autoUpdater.on("checking-for-update", () =>
      setUpdate("checking", "Checking for a new release…"),
    );
    autoUpdater.on("update-available", (i) =>
      setUpdate(
        autoUpdater.autoDownload ? "downloading" : "available",
        autoUpdater.autoDownload
          ? `Downloading ${i.version}…`
          : `Version ${i.version} is available to download.`,
        { version: i.version },
      ),
    );
    autoUpdater.on("download-progress", (p) =>
      setUpdate("downloading", "Downloading update…", {
        percent: Math.round(p.percent),
      }),
    );
    autoUpdater.on("update-not-available", () =>
      setUpdate("current", "You have the latest published release."),
    );
    autoUpdater.on("update-downloaded", (i) =>
      setUpdate(
        "ready",
        `Version ${i.version} is ready. Restart when your work is saved.`,
        { version: i.version },
      ),
    );
    autoUpdater.on("error", (e) => setUpdate("error", updateFailure(e)));
  }
  async function check() {
    if (!configured) return update;
    if (!app.isPackaged) {
      setUpdate("development", "Install a packaged build to test updates.");
      return update;
    }
    if (checking || ["ready", "downloading"].includes(update.state))
      return update;
    checking = true;
    autoUpdater.autoDownload = getPreferences().autoDownloadUpdates !== false;
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      setUpdate("error", updateFailure(e));
    } finally {
      checking = false;
    }
    return update;
  }
  handle("update-download", async () => {
    if (update.state !== "available")
      throw Error("Check for an available update first.");
    setUpdate("downloading", "Downloading update…");
    try {
      await autoUpdater.downloadUpdate();
    } catch (e) {
      setUpdate("error", updateFailure(e));
    }
    return update;
  });
  handle("update-status", () => update);
  handle("update-check", check);
  handle("update-install", async () => {
    if (update.state !== "ready") throw Error("No downloaded update is ready.");
    if (isBusy()) throw Error("Wait for the current operation to finish.");
    if (
      auth.minimumVersion &&
      !manifestRules.atLeast(update.version, await auth.minimumVersion())
    )
      throw Error(
        "This downloaded update is below the minimum supported version. Check for a newer release.",
      );
    if (isBusy()) throw Error("Wait for the current operation to finish.");
    autoUpdater.quitAndInstall(false, true);
    return { success: true };
  });
  handle("copy-text", (_e, p) => {
    if (typeof p?.text !== "string" || p.text.length > 30000)
      throw Error("Invalid clipboard text.");
    clipboard.writeText(p.text);
    return { success: true };
  });
  handle("export-text", async (_e, p) => {
    if (
      typeof p?.text !== "string" ||
      p.text.length > 30000 ||
      !/^[-a-zA-Z0-9_]{1,70}\.(txt|json|cfg)$/.test(p?.name || "")
    )
      throw Error("Invalid export.");
    const r = await dialog.showSaveDialog(getWindow(), { defaultPath: p.name });
    if (r.canceled) return { canceled: true };
    atomicWrite(r.filePath, p.text);
    return { success: true };
  });
  handle("open-resource", async (_e, p) => {
    const r = resources.find((r) => r.id === p?.id);
    if (!r) throw Error("Unknown resource.");
    await shell.openExternal(r.url);
    return { success: true };
  });
  handle("launch-game", async (_e, p) => {
    await auth.assertSession();
    const g = games.find((g) => g.id === p?.id);
    if (!g?.steamId) throw Error("Open this game from your launcher.");
    await shell.openExternal(`steam://rungameid/${g.steamId}`);
    return { success: true };
  });
  handle("feedback-send", async (_e, p) => {
    await auth.assertSession();
    if (sending || retryAt > Date.now())
      throw Error(
        `Wait ${Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))} seconds before sending again.`,
      );
    if (
      typeof p?.message !== "string" ||
      p.message.trim().length < 10 ||
      p.message.length > 2500 ||
      !["Bug", "Suggestion", "Other"].includes(p.category) ||
      typeof p.game !== "string" ||
      p.game.length > 40
    )
      throw Error(
        "Choose a category and enter a report between 10 and 2500 characters.",
      );
    sending = true;
    try {
      const result = await auth.sendFeedback(p);
      retryAt = Date.now() + 60000;
      atomicWrite(retryFile, JSON.stringify({ retryAt }));
      return result;
    } finally {
      sending = false;
    }
  });
  let timer = null;
  function schedule() {
    clearTimeout(timer);
    if (configured && getPreferences().autoCheckUpdates) {
      timer = setTimeout(
        () => {
          void check();
          schedule();
        },
        4 * 60 * 60 * 1000,
      );
      timer.unref();
    }
  }
  schedule();
  return {
    check,
    schedule,
    stop() {
      clearTimeout(timer);
    },
  };
}
