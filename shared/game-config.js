import catalog from "./game-tweaks.json" with { type: "json" };
export const gameFields = (game) =>
  catalog.filter((item) => item.game === game);
// Offsets allow changing one scalar while preserving every unrelated byte after re-encoding.
export function configEntries(game, text) {
  if (game === "dbd") {
    let section = "";
    const rows = [];
    for (const m of text.matchAll(/[^\r\n]+/g)) {
      const line = m[0],
        header = line.match(/^\s*\[([^\]]+)\]/);
      if (header) {
        section = header[1];
        continue;
      }
      const entry = line.match(
        /^(\s*([^;#=]+?)\s*=\s*)([^;#]*?)(\s*(?:[;#].*)?)$/,
      );
      if (entry) {
        const raw = entry[3].trim();
        const start = m.index + entry[1].length;
        rows.push({
          section,
          key: entry[2],
          raw,
          value: raw,
          start,
          end: start + raw.length,
        });
      }
    }
    return rows;
  }
  if (game === "apex") {
    if (!/^\s*"VideoConfig"\s*\{/m.test(text))
      throw Error("Expected an Apex VideoConfig profile.");
    const rows = [];
    for (const m of text.matchAll(
      /^[ \t]*"([^"\r\n]+)"[ \t]+("[^"\r\n]*")[ \t]*(?:\/\/[^\r\n]*)?\r?$/gm,
    )) {
      const raw = m[2],
        start =
          m.index +
          m[0].indexOf(raw, m[0].indexOf('"' + m[1] + '"') + m[1].length + 2);
      rows.push({
        section: "VideoConfig",
        key: m[1],
        raw,
        value: raw.slice(1, -1),
        start,
        end: start + raw.length,
      });
    }
    return rows;
  }
  if (game === "cod") {
    const rows = [];
    for (const m of text.matchAll(
      /^[ \t]*([A-Za-z][A-Za-z0-9_]*)@[0-9;]+[ \t]*=[ \t]*([^\r\n]*?)(?:[ \t]*\/\/[^\r\n]*)?\r?$/gm,
    )) {
      const raw = m[2].trim(),
        start =
          m.index +
          m[0].indexOf("=") +
          1 +
          m[0].slice(m[0].indexOf("=") + 1).search(/\S/);
      rows.push({
        section: "",
        key: m[1],
        raw,
        value: raw.replace(/^"|"$/g, ""),
        start,
        end: start + raw.length,
      });
    }
    return rows;
  }
  if (game === "warthunder") {
    const tokens = [];
    const lexer =
      /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|[{}:=;]|[A-Za-z0-9_.+\-]+/gy;
    let pos = 0;
    while (pos < text.length) {
      lexer.lastIndex = pos;
      const m = lexer.exec(text);
      if (!m) throw Error("Unsupported config.blk syntax. No changes made.");
      pos = lexer.lastIndex;
      if (/^\s|^\/\//.test(m[0]) || m[0].startsWith("/*")) continue;
      tokens.push({ value: m[0], start: m.index, end: pos });
    }
    const stack = [],
      rows = [];
    for (let i = 0; i < tokens.length;) {
      const token = tokens[i];
      if (token.value === "}") {
        if (!stack.length) throw Error("Unbalanced config.blk.");
        stack.pop();
        i++;
        continue;
      }
      if (token.value === ";") {
        i++;
        continue;
      }
      if (tokens[i + 1]?.value === "{") {
        stack.push(token.value);
        i += 2;
        continue;
      }
      if (tokens[i + 1]?.value === ":" && tokens[i + 3]?.value === "=") {
        const value = tokens[i + 4];
        if (!value || /^[{}:=;]$/.test(value.value))
          throw Error("Missing config.blk value.");
        rows.push({
          section: stack.join("/"),
          key: token.value,
          type: tokens[i + 2].value,
          value: value.value.replace(/^"|"$/g, ""),
          raw: value.value,
          start: value.start,
          end: value.end,
        });
        i += 5;
        continue;
      }
      throw Error("Unsupported config.blk entry. No changes made.");
    }
    if (stack.length) throw Error("Unbalanced config.blk.");
    return rows;
  }
  const rows = [];
  const lineRegex = /[^\r\n]+/g;
  let line;
  while ((line = lineRegex.exec(text))) {
    const m =
      game === "minecraft"
        ? line[0].match(/^(\s*)([A-Za-z0-9_.]+)(:)([^\r\n]*)$/)
        : line[0].match(
            /^(\s*)([A-Za-z0-9_.]+)(\s+)("[^"\r\n]*"|[^\s;]+)(\s*(?:\/\/.*)?)$/,
          );
    if (!m) continue;
    const raw = m[4].trim();
    const start =
      line.index +
      m[1].length +
      m[2].length +
      m[3].length +
      (m[4].length - m[4].trimStart().length);
    rows.push({
      section: "",
      key: m[2],
      value: raw.replace(/^"|"$/g, ""),
      raw,
      start,
      end: start + raw.length,
    });
  }
  return rows;
}
export function locateSetting(game, text, item) {
  const found = configEntries(game, text).filter(
    (row) => row.key === item.key && row.section === item.section,
  );
  if (found.length !== 1)
    throw Error(
      `${item.key} is ${found.length ? "duplicated" : "not present"} in this profile. Change this option in game once, exit, then reload.`,
    );
  if (item.blkType && found[0].type !== item.blkType)
    throw Error("This game version uses a different setting type.");
  return found[0];
}
export function validateSetting(item, value) {
  if (typeof value !== "string" || value.length > 30)
    throw Error("Invalid setting value.");
  if (item.kind === "range") {
    const n = Number(value);
    if (
      !/^\d+$/.test(value) ||
      !Number.isInteger(n) ||
      n < item.min ||
      n > item.max
    )
      throw Error(`Choose ${item.min}–${item.max}.`);
  } else if (!item.options.some((o) => String(o.value) === value))
    throw Error("Unsupported setting value.");
  return value;
}
export function formatSetting(game, item, value) {
  validateSetting(item, value);
  return game === "rust" || game === "apex" || item.blkType === "t"
    ? `"${value}"`
    : value;
}
export function replaceSetting(game, text, item, raw) {
  const row = locateSetting(game, text, item);
  if (/[\r\n;]/.test(raw)) throw Error("Invalid scalar.");
  return text.slice(0, row.start) + raw + text.slice(row.end);
}
export function sameConfigValue(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const clean = (v) => v.trim().replace(/^"|"$/g, "");
  a = clean(a);
  b = clean(b);
  if (/^-?\d+(?:\.\d+)?$/.test(a) && /^-?\d+(?:\.\d+)?$/.test(b))
    return Number(a) === Number(b);
  return a.toLowerCase() === b.toLowerCase();
}
