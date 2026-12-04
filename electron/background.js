import { app, dialog } from "electron";
import fs from "node:fs";
import path from "node:path";
import { atomicWrite } from "./core/files.js";
export function imageMime(b) {
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (/^GIF8[79]a$/.test(b.subarray(0, 6).toString())) return "image/gif";
  if (
    b.subarray(0, 4).toString() === "RIFF" &&
    b.subarray(8, 12).toString() === "WEBP"
  )
    return "image/webp";
  throw Error("Choose PNG, JPEG, GIF or WebP. SVG is not supported.");
}
export function registerBackground(handle) {
  const file = () =>
    path.join(app.getPath("userData"), "appearance", "background.bin");
  let picking = false;
  const read = () => {
    if (!fs.existsSync(file())) return { dataUrl: null };
    const b = fs.readFileSync(file());
    if (b.length > 15 * 1024 * 1024) throw Error("Background exceeds 15 MB.");
    return { dataUrl: `data:${imageMime(b)};base64,${b.toString("base64")}` };
  };
  handle("background-get", read);
  handle("background-remove", () => {
    if (picking) throw Error("Finish choosing an image first.");
    fs.rmSync(file(), { force: true });
    return { dataUrl: null };
  });
  handle("background-choose", async () => {
    if (picking) throw Error("An image picker is already open.");
    picking = true;
    try {
      const r = await dialog.showOpenDialog({
        title: "Choose your library background",
        properties: ["openFile"],
        filters: [
          {
            name: "Background image",
            extensions: ["png", "jpg", "jpeg", "gif", "webp"],
          },
        ],
      });
      if (r.canceled) return { canceled: true };
      const s = fs.lstatSync(r.filePaths[0]);
      if (!s.isFile() || s.isSymbolicLink() || s.size > 15 * 1024 * 1024)
        throw Error("Choose a regular image under 15 MB.");
      const b = fs.readFileSync(r.filePaths[0]);
      imageMime(b);
      atomicWrite(file(), b);
      return read();
    } finally {
      picking = false;
    }
  });
}
