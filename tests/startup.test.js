import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import * as moduleHooks from "node:module";
import startup from "../electron/core/startup.cjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-startup-test-"));
const appVersion = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;
function appAt(folder) {
  return {
    getPath: () => folder,
    setPath: (name, p) => {
      assert.ok(fs.statSync(p).isDirectory());
      assert.equal(name, "userData");
    },
    getVersion: () => appVersion,
  };
}
test("fresh installs create the data directory before registering it with Electron", () => {
  const folder = path.join(root, "fresh");
  assert.equal(fs.existsSync(path.join(folder, "nellqyy-optimizer")), false);
  assert.equal(
    startup.configureUserData(appAt(folder)),
    path.join(folder, "nellqyy-optimizer"),
  );
});
test("existing backups take precedence and settings are preserved byte-for-byte", () => {
  const folder = path.join(root, "existing");
  fs.mkdirSync(path.join(folder, "nellqyy-optimizer"), { recursive: true });
  const saved = path.join(
    folder,
    "NellqyyOptimizer",
    "optimization-backups",
    "state.json",
  );
  fs.mkdirSync(path.dirname(saved), { recursive: true });
  fs.writeFileSync(saved, '{"preserve":true}');
  assert.equal(
    startup.configureUserData(appAt(folder)),
    path.join(folder, "NellqyyOptimizer"),
  );
  assert.equal(fs.readFileSync(saved, "utf8"), '{"preserve":true}');
});
test("manual launches remain visible even when start-in-tray is saved", () => {
  const settings = { startInTray: true, minimizeToTray: true };
  assert.equal(startup.shouldStartHidden(settings, ["app.exe"]), false);
  assert.equal(
    startup.shouldStartHidden(settings, ["app.exe", "--autostart"]),
    true,
  );
  assert.equal(
    startup.shouldStartHidden({ ...settings, minimizeToTray: false }, [
      "--autostart",
    ]),
    false,
  );
});
test("startup errors create a redacted local log and one visible error, then release the process", () => {
  const boxes = [],
    exits = [];
  const app = {
    ...appAt(path.join(root, "log")),
    exit: (code) => exits.push(code),
  };
  const report = startup.createStartupReporter({
    app,
    dialog: { showErrorBox: (...args) => boxes.push(args) },
  });
  report.fatal(Error("access_token=secret123 could not start"));
  report.fatal(Error("secondary error"));
  assert.deepEqual(exits, [1]);
  assert.equal(boxes.length, 1);
  assert.match(boxes[0][1], /startup.log/);
  assert.doesNotMatch(fs.readFileSync(report.logFile, "utf8"), /secret123/);
});
test("packaged entry installs failure handlers before loading main code and package uses that entry", () => {
  const pkg = JSON.parse(
    fs.readFileSync(new URL("../package.json", import.meta.url)),
  );
  assert.equal(pkg.main, "electron/bootstrap.cjs");
  const source = fs.readFileSync(
    new URL("../electron/bootstrap.cjs", import.meta.url),
    "utf8",
  );
  const listeners = [],
    failures = [];
  vm.runInNewContext(source, {
    require: (id) =>
      id === "electron"
        ? { app: {}, dialog: {} }
        : {
            configureUserData() {
              throw Error("folder denied");
            },
            createStartupReporter: () => ({
              log() {},
              fatal: (e, stage) => failures.push([e.message, stage]),
            }),
          },
    process: { argv: ["app.exe"], on: (name) => listeners.push(name) },
  });
  assert.deepEqual(listeners, ["uncaughtException", "unhandledRejection"]);
  assert.deepEqual(failures, [["folder denied", "data-folder initialization"]]);
});

// Exercise the real desktop initializer with only OS-facing Electron/updater APIs mocked.
globalThis.sxqBoot = null;
const electronSource = `import {EventEmitter} from 'node:events';
const current=()=>globalThis.sxqBoot;
export const app={get isPackaged(){return true},getPath:n=>current().paths[n],getVersion:()=> '${appVersion}',requestSingleInstanceLock:()=>current().lock,on:(name,fn)=>current().events.on(name,fn),whenReady:async()=>{},quit:()=>{current().events.emit('before-quit');current().quit=true},exit:()=>{current().quit=true}};
export class BrowserWindow extends EventEmitter{constructor(options){super();this.options=options;this.visible=false;this.webContents=new EventEmitter();Object.assign(this.webContents,{setWindowOpenHandler(){},session:{setPermissionRequestHandler(){}},send(){},executeJavaScript:async()=>({version:'${appVersion}',bridge:true,rendered:true})});current().windows.push(this);}isDestroyed(){return false}isVisible(){return this.visible}isMinimized(){return false}setSkipTaskbar(){}show(){this.visible=true;this.emit('show')}hide(){this.visible=false}focus(){}setTitle(){}async loadFile(){if(current().loadError)throw Error('ERR_FILE_NOT_FOUND');}async loadURL(){return this.loadFile()}}
export const ipcMain={handle:(name,fn)=>{if(current().handlers.has(name))throw Error('Duplicate IPC '+name);current().handlers.set(name,fn)}};
export const shell={};export const clipboard={};export const dialog={};export const safeStorage={};
export class Tray extends EventEmitter{setToolTip(){}setContextMenu(){}destroy(){}}
export const Menu={buildFromTemplate:x=>x};export const nativeImage={createFromPath:()=>({isEmpty:()=>false,resize:()=>({})})};`;
if (typeof moduleHooks.registerHooks === "function") {
  const hooks = moduleHooks.registerHooks({
    resolve(id, context, next) {
      if (id === "electron")
        return {
          shortCircuit: true,
          url: "data:text/javascript," + encodeURIComponent(electronSource),
        };
      if (id === "electron-updater")
        return {
          shortCircuit: true,
          url:
            "data:text/javascript," +
            encodeURIComponent(
              "export default {autoUpdater:{setFeedURL(){},on(){}}};",
            ),
        };
      return next(id, context);
    },
  });
  const { startDesktop } = await import("../electron/main.js");
  hooks.deregister();
  const { EventEmitter } = await import("node:events");
  function setup(name) {
    const folder = path.join(root, name);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(
      path.join(folder, "app-settings.json"),
      JSON.stringify({
        richPresence: false,
        autoCheckUpdates: false,
        startInTray: true,
        minimizeToTray: true,
      }),
    );
    globalThis.sxqBoot = {
      paths: {
        userData: folder,
        appData: folder,
        documents: folder,
        home: folder,
      },
      lock: true,
      handlers: new Map(),
      windows: [],
      events: new EventEmitter(),
      quit: false,
    };
    return globalThis.sxqBoot;
  }
  test("actual desktop initialization registers IPC and shows a manual launch without ready-to-show", async () => {
    const state = setup("normal");
    await startDesktop();
    assert.equal(state.windows.length, 1);
    assert.equal(state.windows[0].visible, true);
    assert.ok(state.handlers.has("auth-start"));
    assert.ok(state.handlers.has("game-gpu-toggle"));
    assert.ok(state.handlers.has("settings-get"));
    state.events.emit("before-quit");
  });
  test("actual desktop initialization rejects load failures instead of leaving an unobserved promise", async () => {
    const state = setup("bad-load");
    state.loadError = true;
    await assert.rejects(startDesktop(), /ERR_FILE_NOT_FOUND/);
    state.events.emit("before-quit");
  });
  test("startup smoke mode verifies the bridge result, stays hidden and exits without restoring a real session", async () => {
    const state = setup("smoke");
    await startDesktop({ smokeDir: state.paths.userData });
    assert.equal(state.windows[0].visible, false);
    assert.equal(state.quit, true);
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(path.join(state.paths.userData, "smoke-result.json")),
      ),
      { version: appVersion, bridge: true, rendered: true },
    );
  });
  test("second instance exits rather than creating another hidden window", async () => {
    const state = setup("second");
    state.lock = false;
    await startDesktop();
    assert.equal(state.windows.length, 0);
    assert.equal(state.quit, true);
  });
} else {
  test(
    "main-module integration requires Node 22.15+; Windows build also runs real Electron",
    { skip: true },
    () => {},
  );
}
test.after(() => {
  delete globalThis.sxqBoot;
  fs.rmSync(root, { recursive: true, force: true });
});
