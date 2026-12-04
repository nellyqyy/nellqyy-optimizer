import fs from "node:fs";
import { hash } from "./files.js";
// Never discard a backup when an interrupted write may have changed the file.
export function fileRecovery(record) {
  if (!record.file || !fs.existsSync(record.file)) return "manual";
  const current = hash(fs.readFileSync(record.file));
  if (record.beforeHash && current === record.beforeHash) return "unchanged";
  if (record.afterHash && current === record.afterHash) return "applied";
  return "manual";
}
export function selectIniSetting(entries, item) {
  const matches = entries.filter((e) =>
    item.keys.some((k) => k.toLowerCase() === e.key.toLowerCase()),
  );
  // Prefer the known setting section when another section reuses the same name.
  const sections =
    item.id === "siege-fps-cap"
      ? ["display", "display_settings"]
      : item.id === "siege-vsync"
        ? ["display", "display_settings"]
        : item.id === "siege-night-audio"
          ? ["audio"]
          : ["input"];
  for (const section of sections) {
    const rows = matches.filter((e) => e.section.toLowerCase() === section);
    if (rows.length === 1) return rows;
    if (rows.length > 1)
      throw Error(
        `More than one matching setting in [${section}]. Check your GameSettings.ini for duplicate entries.`,
      );
  }
  if (matches.length === 1) return matches;
  if (!matches.length)
    throw Error(
      `${item.keys.join(" / ")} is missing from this profile. Open Siege once, save its settings and exit, then refresh profiles. This game version may not expose this setting.`,
    );
  throw Error(
    "This setting appears in multiple sections. Choose the correct Siege profile or edit the setting in game.",
  );
}
export function fileError(error) {
  if (["EACCES", "EPERM"].includes(error.code))
    return "Windows blocked the file write. Close the game, check whether GameSettings.ini is read-only, and allow the optimizer through Controlled Folder Access if Windows blocked it. No backup should be deleted.";
  if (error.code === "EBUSY")
    return "The settings file is in use. Close the game and other settings editors, then retry.";
  return error.message;
}
