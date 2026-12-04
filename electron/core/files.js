import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
export const hash = (b) => crypto.createHash("sha256").update(b).digest("hex");
export function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, data, { mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
export function decodeFile(b) {
  if (b[0] === 255 && b[1] === 254)
    return {
      text: b.subarray(2).toString("utf16le"),
      encode: (t) =>
        Buffer.concat([Buffer.from([255, 254]), Buffer.from(t, "utf16le")]),
    };
  const bom = b[0] === 239 && b[1] === 187 && b[2] === 191;
  return {
    text: b.subarray(bom ? 3 : 0).toString("utf8"),
    encode: (t) =>
      Buffer.concat([
        bom ? Buffer.from([239, 187, 191]) : Buffer.alloc(0),
        Buffer.from(t),
      ]),
  };
}
export function iniEntries(text) {
  let section = "";
  const entries = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.match(/^\s*\[([^\]]+)\]/);
    if (s) {
      section = s[1].trim();
      continue;
    }
    const m = line.match(/^\s*([^;#=\s][^=]*?)\s*=\s*([^;#]*?)(\s*[;#].*)?$/);
    if (m) entries.push({ section, key: m[1].trim(), value: m[2].trim() });
  }
  return entries;
}
// Only replace uniquely identified existing entries; preserve all unrelated bytes/lines.
export function patchIni(text, edits) {
  const wanted = new Map(
    edits.map((e) => [`${e.section.toLowerCase()}\0${e.key.toLowerCase()}`, e]),
  );
  const counts = new Map();
  let section = "";
  const result = text.replace(/[^\r\n]+/g, (line) => {
    const s = line.match(/^\s*\[([^\]]+)\]/);
    if (s) {
      section = s[1].trim().toLowerCase();
      return line;
    }
    const m = line.match(/^(\s*([^;#=\s][^=]*?)\s*=\s*)([^;#]*?)(\s*[;#].*)?$/);
    if (!m) return line;
    const id = `${section}\0${m[2].trim().toLowerCase()}`,
      e = wanted.get(id);
    if (!e) return line;
    counts.set(id, (counts.get(id) || 0) + 1);
    return m[1] + e.value + (m[4] || "");
  });
  for (const id of wanted.keys())
    if (counts.get(id) !== 1)
      throw new Error(
        `Setting missing or duplicated: ${id.replace("\0", " / ")}`,
      );
  return result;
}
export function replaceXmlQuality(text, value) {
  let count = 0;
  const next = text.replace(
    /(<(?:int|token)\s+name="SavedQualityLevel"\s*>)(\d+)(<\/(?:int|token)>)/g,
    (_m, a, _b, c) => {
      count++;
      return `${a}${value}${c}`;
    },
  );
  if (count !== 1)
    throw new Error(
      "SavedQualityLevel was not found uniquely. Launch Roblox and choose a graphics quality first.",
    );
  return next;
}
