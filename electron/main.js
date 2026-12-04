import { registerBackground } from "./background.js";
import {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  clipboard,
  dialog,
} from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createReleaseServices } from "./release-services.js";
import { registerOptimizerIpc, isOptimizerBusy } from "./optimizerIpc.js";
import { createAuth } from "./auth.js";
import { createLocalAuth } from "./core/local-auth.js";
import { accessPolicy, standalone } from "../shared/access-policy.js";
import { PROCESS_NAMES } from "./core/processes.js";
import { parseCrosshair } from "../shared/crosshair.js";
import { createTrayController } from "./tray.js";
import { createSettings } from "./settings.js";
import { Presence, PRODUCT_NAME } from "./presence.js";
const dir = path.dirname(fileURLToPath(import.meta.url));
const isDev = !app.isPackaged && process.env.NODE_ENV === "development";
import { validateIpcPayload } from "./core/ipc-input.js";
import startup from "./core/startup.cjs";
export async function startDesktop({
  log = () => {},
  fatal = (error) => {
    throw error;
  },
  smokeDir,
} = {}) {
  let window = null,
    auth = null,
    presence = null,
    preferences = null,
    quitting = false,
    showRequested = false,
    trayController = null,
    services = null;
  const communityLinks = JSON.parse(
    fs.readFileSync(path.join(dir, "../shared/community-links.json"), "utf8"),
  );
  const supportLinks = JSON.parse(
    fs.readFileSync(path.join(dir, "../shared/support-links.json"), "utf8"),
  );
  const fileUrl = pathToFileURL(path.join(dir, "../dist/index.html")).href;
  if (!app.requestSingleInstanceLock()) {
    log("Another instance is already running; requested its window.");
    app.quit();
  } else {
    app.on("second-instance", () => {
      showRequested = true;
      trayController?.show();
    });
    app.on("window-all-closed", () => app.quit());
    app.on("before-quit", () => {
      quitting = true;
      trayController?.stop();
      services?.stop();
      auth?.stop();
      presence?.stop();
    });
    await app.whenReady();
    log("Electron ready; initializing desktop services.");
    {
      preferences = createSettings();
      const config = JSON.parse(
        fs.readFileSync(path.join(dir, "../desktop-config.json"), "utf8"),
      );
      const local = standalone(accessPolicy(config));
      presence = new Presence(config.clientId, config.presenceAsset);
      auth = local
        ? createLocalAuth(app.getVersion())
        : createAuth(config, () => window);
      const handle = (name, fn) =>
        ipcMain.handle(name, (event, payload) => {
          const url = event.senderFrame?.url || "";
          if (
            !window ||
            event.sender !== window.webContents ||
            event.senderFrame !== event.sender.mainFrame ||
            !(isDev
              ? url.startsWith("http://localhost:3000/")
              : url === fileUrl)
          )
            throw new Error("Untrusted caller.");
          validateIpcPayload(payload);
          return fn(event, payload);
        });
      registerBackground(handle);
      handle("auth-account", () => auth.account());
      handle("community-request", (_e, p) => auth.community(p));
      handle("auth-restore", (_event, payload) =>
        smokeDir
          ? { user: null }
          : !local && payload?.startup && !preferences.get().autoLogin
            ? { user: null }
            : auth.restore(),
      );
      handle("auth-status", () => auth.status());
      handle("auth-check", () => auth.assertAuthorized());
      handle("auth-start", (_event, payload) => {
        if (smokeDir)
          throw Error("Sign-in is disabled during the startup test.");
        return auth.start(payload);
      });
      handle("auth-logout", () => auth.logout());
      handle("presence-status", () => presence.info());
      handle("presence-reconnect", () => {
        if (preferences.get().richPresence) presence.reconnect();
        return presence.info();
      });
      handle("settings-get", () => ({
        settings: preferences.get(),
        version: app.getVersion(),
        startupAvailable: process.platform === "win32" && app.isPackaged,
      }));
      handle("settings-set", async (_event, patch) => {
        const old = preferences.get();
        try {
          if (typeof patch?.minimizeToTray === "boolean")
            trayController.setEnabled(patch.minimizeToTray);
          const result = await preferences.set(patch);
          if (result.richPresence) presence.start();
          else presence.stop();
          services?.schedule();
          return result;
        } catch (error) {
          trayController.setEnabled(old.minimizeToTray);
          throw error;
        }
      });
      handle("app-quit", () => {
        quitting = true;
        app.quit();
      });
      handle("open-support-link", async (_event, payload) => {
        const link = supportLinks.find((item) => item.id === payload?.id);
        if (!link) throw new Error("Unknown support link.");
        await shell.openExternal(link.url);
        return { success: true };
      });
      handle("copy-crosshair", async (_event, payload) => {
        await auth.assertSession();
        const parsed = parseCrosshair(payload?.code);
        clipboard.writeText(parsed.code);
        return { success: true };
      });
      handle("open-community-link", async (_event, payload) => {
        const link = communityLinks.find((item) => item.id === payload?.id);
        if (!link?.url || !link.url.startsWith("https://"))
          throw new Error("Community link is not configured.");
        await shell.openExternal(link.url);
        return { success: true };
      });
      services = createReleaseServices({
        config,
        handle,
        auth,
        getWindow: () => window,
        getPreferences: () => preferences.get(),
        isBusy: isOptimizerBusy,
      });
      registerOptimizerIpc({
        handle: (name, fn) =>
          handle(name, async (event, payload) => {
            await auth.assertSession();
            return fn(event, payload);
          }),
        assertAuthorized: () => auth.assertAuthorized(),
        presence,
      });
      window = new BrowserWindow({
        show: false,
        backgroundColor: "#0d1118",
        title: PRODUCT_NAME,
        width: 1280,
        height: 860,
        minWidth: 900,
        minHeight: 650,
        autoHideMenuBar: true,
        icon: path.join(dir, "../logo/icon.png"),
        webPreferences: {
          preload: path.join(dir, "preload.cjs"),
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          devTools: isDev,
        },
      });
      trayController = createTrayController(
        window,
        path.join(dir, "../logo/icon.png"),
        () => {
          quitting = true;
          app.quit();
        },
      );
      try {
        if (preferences.get().minimizeToTray) trayController.setEnabled(true);
      } catch (error) {
        console.error("System tray unavailable:", error.message);
      }
      // Manual launches always open a window; only scheduled --autostart may begin in the tray.
      if (
        !smokeDir &&
        !(
          !showRequested &&
          startup.shouldStartHidden(preferences.get(), process.argv) &&
          trayController.hide()
        )
      )
        trayController.show();
      window.webContents.on(
        "render-process-gone",
        (_event, details) =>
          !quitting &&
          fatal(
            new Error(
              "The display process exited: " +
                details.reason +
                " (code " +
                details.exitCode +
                ").",
            ),
            "display startup",
          ),
      );
      window.webContents.on("preload-error", (_event, _file, error) =>
        fatal(error, "desktop bridge"),
      );
      log("Window created; loading the interface.");
      window.webContents.on("page-title-updated", (event) => {
        event.preventDefault();
        window.setTitle(PRODUCT_NAME);
      });
      window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      window.webContents.on("will-navigate", (e) => e.preventDefault());
      window.webContents.session.setPermissionRequestHandler(
        (_wc, _permission, callback) => callback(false),
      );
      await (isDev
        ? window.loadURL("http://localhost:3000")
        : window.loadFile(path.join(dir, "../dist/index.html")));
      log("Interface loaded.");
      if (smokeDir) {
        const result = await window.webContents.executeJavaScript(
          `(async()=>{if(!window.nellqyy)throw Error('Desktop preload bridge is missing');const settings=await window.nellqyy.invoke('settings-get');for(let i=0;i<50;i++){if(document.getElementById('root')?.childElementCount)return {version:settings.version,bridge:true,rendered:true};await new Promise(r=>setTimeout(r,100));}throw Error('The interface did not render');})()`,
        );
        fs.writeFileSync(
          path.join(smokeDir, "smoke-result.json"),
          JSON.stringify(result),
        );
        log("Startup smoke test passed.");
        app.quit();
        return;
      }
      if (preferences.get().richPresence) presence.start();
      if (preferences.get().autoCheckUpdates) void services.check();
    }
  }
}
