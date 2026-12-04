import { Tray, Menu, nativeImage } from "electron";
import { PRODUCT_NAME } from "./presence.js";
export function createTrayController(window, iconPath, quit) {
  let tray = null,
    enabled = false;
  function show() {
    if (window.isDestroyed()) return;
    window.setSkipTaskbar(false);
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }
  function ensure() {
    if (tray) return;
    const icon = nativeImage.createFromPath(iconPath);
    if (icon.isEmpty())
      throw Error("The system tray icon could not be loaded.");
    const created = new Tray(icon.resize({ width: 32, height: 32 }));
    try {
      created.setToolTip(PRODUCT_NAME);
      created.setContextMenu(
        Menu.buildFromTemplate([
          { label: "Open optimizer", click: show },
          { type: "separator" },
          { label: "Exit app", click: quit },
        ]),
      );
      created.on("click", show);
      created.on("double-click", show);
      tray = created;
    } catch (error) {
      created.destroy();
      throw error;
    }
  }
  function hide() {
    if (!enabled || !tray || window.isDestroyed()) return false;
    window.setSkipTaskbar(true);
    window.hide();
    return true;
  }
  window.on("minimize", hide);
  window.on("close", (event) => {
    if (hide()) event.preventDefault();
  });
  window.on("show", () => window.setSkipTaskbar(false));
  return {
    show,
    hide,
    setEnabled(value) {
      if (value) {
        ensure();
        enabled = true;
      } else {
        enabled = false;
        if (!window.isDestroyed() && !window.isVisible()) show();
        tray?.destroy();
        tray = null;
      }
    },
    stop() {
      enabled = false;
      tray?.destroy();
      tray = null;
    },
  };
}
