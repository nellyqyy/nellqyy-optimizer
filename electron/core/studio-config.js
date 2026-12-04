import { jsonSlots } from "../../shared/season-config.js";
import path from "node:path";
import {
  studioGame,
  studioFields,
  studioFilenames,
} from "../../shared/studio-profiles.js";
export function validateLocation(id, file, homes) {
  const g = studioGame(id);
  const relative = homes
    .map((h) => path.relative(h, file))
    .find(
      (s) =>
        s &&
        !s.startsWith(".." + path.sep) &&
        s !== ".." &&
        !path.isAbsolute(s),
    );
  if (
    !relative ||
    !studioFilenames(id).some(
      (f) => f.toLowerCase() === path.basename(file).toLowerCase(),
    ) ||
    !relative
      .split(path.sep)
      .slice(0, -1)
      .some((s) => g.roots.some((r) => r.toLowerCase() === s.toLowerCase()))
  )
    throw Error(
      "Choose the supported settings file inside this game’s own folder.",
    );
  return file;
}
const regexEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function slot(id, text, f) {
  const engine = studioGame(id).engine,
    found = [];
  let section = "",
    offset = 0;
  if (engine === "terraria") {
    const r = jsonSlots(text).get(f.key);
    return r?.type === "boolean" ? { start: r.start, value: r.value } : null;
  }
  for (const line of text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g) || []) {
    const raw = line.replace(/[\r\n]+$/, "");
    const sec = raw.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sec) section = sec[1];
    const k = regexEscape(f.key);
    const re =
      engine === "truck"
        ? new RegExp("^(\\s*uset\\s+" + k + '\\s+")(\\d+(?:\\.\\d+)?)("\\s*)$')
        : engine === "terraria"
          ? new RegExp('^(\\s*"' + k + '"\\s*:\\s*)(true|false)(\\s*,?\\s*)$')
          : new RegExp(
              "^(\\s*" + k + "\\s*=\\s*)(\\d+(?:\\.\\d+)?)(\\s*(?:[;#].*)?)$",
              "i",
            );
    if (!f.section || section.toLowerCase() === f.section.toLowerCase()) {
      const m = raw.match(re);
      if (m) found.push({ start: offset + m[1].length, value: m[2] });
    }
    offset += line.length;
  }
  if (found.length !== 1) return null;
  if (
    engine === "terraria" &&
    String(JSON.parse(text)[f.key]) !== found[0].value
  )
    return null;
  return found[0];
}
export function readStudio(id, text) {
  return studioFields(id).map((f) => ({
    ...f,
    current: slot(id, text, f)?.value ?? null,
  }));
}
export function changeStudio(id, text, changes) {
  if (
    !Array.isArray(changes) ||
    !changes.length ||
    changes.length > 8 ||
    new Set(changes.map((c) => c?.key)).size !== changes.length
  )
    throw Error("Review at least one distinct setting.");
  for (const c of changes) {
    const f = studioFields(id).find((f) => f.key === c?.key);
    if (!f || !f.values.includes(c.value))
      throw Error("Unsupported setting or value.");
    const at = slot(id, text, f);
    if (!at) throw Error("This setting is missing or ambiguous in your file.");
    text =
      text.slice(0, at.start) +
      c.value +
      text.slice(at.start + at.value.length);
  }
  return text;
}
