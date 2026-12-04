import games from "./season-games.json" with { type: "json" };
export const seasonIds = games.map((g) => g.id);
export const seasonGame = (id) => {
  const g = games.find((g) => g.id === id);
  if (!g) throw Error("Unknown game.");
  return g;
};
export function seasonChanges(game, changes) {
  const g = seasonGame(game);
  if (!Array.isArray(changes) || !changes.length || changes.length > 40)
    throw Error("Choose at least one setting.");
  const seen = new Set();
  return changes.map((e) => {
    const f = g.fields.find((f) => f.id === e?.id);
    if (
      !f ||
      seen.has(e.id) ||
      Object.keys(e).some((k) => !["id", "value"].includes(k)) ||
      typeof e.value !== "string" ||
      !f.values.includes(e.value)
    )
      throw Error("Unsupported setting or value.");
    seen.add(e.id);
    return { id: e.id, value: e.value };
  });
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Locate scalar JSON tokens without reformatting, dropping unknown fields, or accepting duplicate keys.
export function jsonSlots(text) {
  JSON.parse(text);
  let at = 0;
  const out = new Map();
  const ws = () => {
    while (/\s/.test(text[at] || "!")) at++;
  };
  const str = () => {
    const start = at++;
    while (at < text.length) {
      if (text[at] === "\\") at += 2;
      else if (text[at++] === '"') break;
    }
    return JSON.parse(text.slice(start, at));
  };
  function val(route) {
    ws();
    const start = at;
    if (text[at] === "{") {
      at++;
      ws();
      const keys = new Set();
      while (text[at] !== "}") {
        const k = str();
        if (keys.has(k)) throw Error("Duplicate JSON key.");
        keys.add(k);
        ws();
        at++;
        val([...route, k]);
        ws();
        if (text[at] !== ",") break;
        at++;
        ws();
      }
      at++;
    } else if (text[at] === "[") {
      at++;
      ws();
      let n = 0;
      while (text[at] !== "]") {
        val([...route, String(n++)]);
        ws();
        if (text[at] !== ",") break;
        at++;
      }
      at++;
    } else if (text[at] === '"') str();
    else while (at < text.length && !/[\s,}\]]/.test(text[at])) at++;
    if (route.length === 1) {
      const raw = text.slice(start, at),
        v = JSON.parse(raw);
      if (["string", "number", "boolean"].includes(typeof v))
        out.set(route[0], { start, end: at, value: String(v), type: typeof v });
    }
  }
  val([]);
  return out;
}
export function locateSeason(game, text, field) {
  const format = seasonGame(game).format;
  let pattern;
  if (format === "json") {
    const row = jsonSlots(text).get(field.key);
    if (!row) throw Error("Setting absent in this game version.");
    return row;
  }
  if (format === "xml") {
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
      throw Error("Unsupported XML declaration.");
    pattern = `(<${esc(field.key)}>)([^<>]*)(</${esc(field.key)}>)`;
  } else if (format === "kv")
    pattern = `^(\\s*"${esc(field.key)}"\\s+")([^"\\r\\n]*)("[^\\r\\n]*)$`;
  else if (format === "cod26")
    pattern = `^(\\s*${esc(field.key)}@\\d+;\\d+;\\d+\\s*=\\s*)([^\\r\\n]*?)([ \\t]*(?://[^\\r\\n]*)?)$`;
  else
    pattern = `^(\\s*${esc(field.key)}[ \\t]*=[ \\t]*)([^\\r\\n]*?)([ \\t]*)$`;
  const searchable =
    format === "xml"
      ? text.replace(/<!--[\s\S]*?-->/g, (m) => " ".repeat(m.length))
      : text;
  const matches = [...searchable.matchAll(new RegExp(pattern, "gm"))];
  if (matches.length !== 1)
    throw Error("Setting missing or duplicated in this file.");
  const m = matches[0];
  return {
    start: m.index + m[1].length,
    end: m.index + m[1].length + m[2].length,
    value: m[2].trim(),
    type: "text",
  };
}
export function patchSeason(game, text, changes, { restore = false } = {}) {
  const g = seasonGame(game);
  if (!restore) seasonChanges(game, changes);
  for (const e of changes) {
    const f = g.fields.find((f) => f.id === e.id);
    if (!f) throw Error("Unsupported setting.");
    const row = locateSeason(game, text, f);
    let value = e.value;
    if (row.type === "string") value = JSON.stringify(value);
    if (row.type === "number" && !Number.isFinite(Number(value)))
      throw Error("Wrong numeric type.");
    if (row.type === "boolean" && !["true", "false"].includes(value))
      throw Error("Wrong boolean type.");
    text = text.slice(0, row.start) + value + text.slice(row.end);
  }
  if (g.format === "json") JSON.parse(text);
  return text;
}
export function assertSeasonFile(game, text, file) {
  const g = seasonGame(game),
    name = file.replaceAll("\\", "/").split("/").pop();
  if (
    g.format === "registry" ||
    name.toLowerCase() !== g.filename.toLowerCase()
  )
    throw Error("Choose " + g.filename + " from this game’s settings folder.");
  const checks = {
    eldenring: /<config>\s*<ScreenMode>/,
    mw4: /^\s*CapFps@\d+;\d+;\d+\s*=/m,
    fc27: /^\s*RESOLUTIONWIDTH\s*=/m,
    dota2: /"(?:video\.cfg|VideoConfig|video)"/i,
    tarkov: /"DisplaySettings"\s*:/,
  };
  if (!checks[game].test(text))
    throw Error("This is not a recognized " + g.name + " configuration.");
  if (g.format === "json") jsonSlots(text);
}
