import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { registerHooks } from "node:module";
const mock = { trays: [], empty: false };
globalThis.trayTest = mock;
const hook = registerHooks({
  resolve(s, c, next) {
    if (s === "electron")
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(
            `import {EventEmitter} from 'node:events';export class Tray extends EventEmitter{constructor(){super();globalThis.trayTest.trays.push(this);}setToolTip(t){this.title=t;}setContextMenu(menu){this.menu=menu;}destroy(){this.destroyed=true;}}export const Menu={buildFromTemplate:x=>x};export const nativeImage={createFromPath:()=>({isEmpty:()=>globalThis.trayTest.empty,resize:()=>({})})};`,
          ),
      };
    return next(s, c);
  },
});
const { createTrayController } = await import("../electron/tray.js");
hook.deregister();
class Window extends EventEmitter {
  visible = true;
  minimized = false;
  skip = false;
  isDestroyed() {
    return false;
  }
  isVisible() {
    return this.visible;
  }
  isMinimized() {
    return this.minimized;
  }
  restore() {
    this.minimized = false;
  }
  show() {
    this.visible = true;
    this.emit("show");
  }
  hide() {
    this.visible = false;
  }
  focus() {
    this.focused = true;
  }
  setSkipTaskbar(v) {
    this.skip = v;
  }
}
test("tray opt-in hides on minimize/close, restores on icon/menu, and exits after stop", () => {
  const win = new Window();
  let quit = false;
  const controller = createTrayController(win, "icon.png", () => {
    quit = true;
    controller.stop();
  });
  let prevented = false;
  win.emit("close", {
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, false);
  assert.equal(mock.trays.length, 0);
  controller.setEnabled(true);
  const tray = mock.trays.at(-1);
  win.minimized = true;
  win.emit("minimize");
  assert.equal(win.visible, false);
  assert.equal(win.skip, true);
  tray.emit("click");
  assert.equal(win.visible, true);
  assert.equal(win.minimized, false);
  assert.equal(win.skip, false);
  win.emit("close", {
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(win.visible, false);
  tray.menu[0].click();
  assert.equal(win.visible, true);
  win.emit("minimize");
  controller.setEnabled(false);
  assert.equal(win.visible, true);
  assert.equal(tray.destroyed, true);
  controller.setEnabled(true);
  mock.trays.at(-1).menu[2].click();
  assert.equal(quit, true);
  prevented = false;
  win.emit("close", {
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, false);
});
test("failed tray creation never hides the window or intercepts close", () => {
  const win = new Window(),
    controller = createTrayController(win, "missing.png", () => {});
  mock.empty = true;
  try {
    assert.throws(
      () => controller.setEnabled(true),
      /icon could not be loaded/,
    );
    win.emit("minimize");
    assert.equal(win.visible, true);
    let prevented = false;
    win.emit("close", {
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, false);
  } finally {
    mock.empty = false;
    controller.stop();
  }
});

test("start-in-tray uses an available icon, and a disabled tray reports failure so the window can open", () => {
  const win = new Window(),
    controller = createTrayController(win, "icon.png", () => {});
  assert.equal(controller.hide(), false);
  assert.equal(win.visible, true);
  controller.setEnabled(true);
  assert.equal(controller.hide(), true);
  assert.equal(win.visible, false);
  controller.show();
  assert.equal(win.visible, true);
  controller.stop();
  assert.equal(controller.hide(), false);
});
