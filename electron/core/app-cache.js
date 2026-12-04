import fs from "node:fs";
import path from "node:path";
import added from "../../shared/studio-apps.json" with { type: "json" };
export const appProcesses = {
  ...Object.fromEntries(added.map((a) => [a.id, a.exe])),
  aftereffects: [
    "AfterFX",
    "aerender",
    "Adobe Premiere Pro",
    "Adobe Media Encoder",
  ],
  premiere: [
    "Adobe Premiere Pro",
    "Adobe Media Encoder",
    "AfterFX",
    "aerender",
  ],
  capcut: ["CapCut"],
  discord: ["Discord", "DiscordCanary", "DiscordPTB"],
  spotify: ["Spotify"],
  brave: ["brave"],
  chrome: ["chrome"],
};
export function noLinks(file) {
  let p = path.resolve(file);
  for (;;) {
    if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink())
      throw Error("Linked cache folders are not supported.");
    const parent = path.dirname(p);
    if (parent === p) break;
    p = parent;
  }
}
export function cacheCandidates(id, { roaming, local }) {
  if (!Object.hasOwn(appProcesses, id)) throw Error("Unknown app.");
  if (["aftereffects", "premiere"].includes(id))
    return ["Media Cache", "Media Cache Files"].map((n) =>
      path.join(roaming, "Adobe", "Common", n),
    );
  if (id === "capcut")
    return ["GPUCache", "Code Cache"].map((n) =>
      path.join(local, "CapCut", "User Data", n),
    );
  if (id === "spotify")
    return ["Cache", "Code Cache", "GPUCache"].flatMap((n) => [
      path.join(local, "Spotify", "Browser", n),
      path.join(roaming, "Spotify", "Browser", n),
    ]);
  if (id === "discord")
    return ["Cache", "Code Cache", "GPUCache"].map((n) =>
      path.join(roaming, "discord", n),
    );
  if (id === "chrome" || id === "brave") {
    const base =
      id === "chrome"
        ? path.join(local, "Google", "Chrome", "User Data")
        : path.join(local, "BraveSoftware", "Brave-Browser", "User Data");
    noLinks(base);
    if (!fs.existsSync(base)) return [];
    return fs
      .readdirSync(base, { withFileTypes: true })
      .filter(
        (d) =>
          d.isDirectory() &&
          !d.isSymbolicLink() &&
          /^(Default|Profile \d+)$/.test(d.name),
      )
      .flatMap((d) =>
        ["Cache", "Code Cache", "GPUCache"].map((n) =>
          path.join(base, d.name, n),
        ),
      );
  }
  return [];
}
export function cacheInventory(id, roots) {
  return cacheCandidates(id, roots).filter((f) => {
    noLinks(f);
    return fs.existsSync(f) && fs.statSync(f).isDirectory();
  });
}
