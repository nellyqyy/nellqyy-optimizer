// Parse JSON with offsets and duplicate-key detection; replace one boolean without reformatting the file.
export function jsonBoolean(text, section, key) {
  JSON.parse(text);
  let pos = 0,
    found;
  const ws = () => {
    while (/\s/.test(text[pos] || "!")) pos++;
  };
  function string() {
    ws();
    const start = pos++;
    while (pos < text.length) {
      if (text[pos] === "\\") {
        pos += 2;
        continue;
      }
      if (text[pos++] === '"') break;
    }
    return JSON.parse(text.slice(start, pos));
  }
  function value(route) {
    ws();
    const start = pos;
    if (text[pos] === "{") {
      pos++;
      ws();
      const keys = new Set();
      while (text[pos] !== "}") {
        const k = string();
        if (keys.has(k)) throw Error("Duplicate JSON key. No changes made.");
        keys.add(k);
        ws();
        pos++;
        value([...route, k]);
        ws();
        if (text[pos] === ",") {
          pos++;
          continue;
        }
        break;
      }
      pos++;
    } else if (text[pos] === "[") {
      pos++;
      ws();
      let n = 0;
      while (text[pos] !== "]") {
        value([...route, String(n++)]);
        ws();
        if (text[pos] === ",") {
          pos++;
          continue;
        }
        break;
      }
      pos++;
    } else if (text[pos] === '"') string();
    else {
      while (pos < text.length && !/[\s,}\]]/.test(text[pos])) pos++;
    }
    if (route.length === 2 && route[0] === section && route[1] === key) {
      const raw = text.slice(start, pos);
      if (!["true", "false"].includes(raw))
        throw Error("Sodium option is not a boolean in this version.");
      found = { start, end: pos, value: raw === "true" };
    }
  }
  value([]);
  if (!found) throw Error("This Sodium version does not contain this option.");
  return found;
}
export function patchJsonBoolean(text, section, key, value) {
  if (typeof value !== "boolean") throw Error("Invalid boolean.");
  const row = jsonBoolean(text, section, key);
  const next = text.slice(0, row.start) + String(value) + text.slice(row.end);
  if (jsonBoolean(next, section, key).value !== value)
    throw Error("JSON verification failed.");
  return next;
}
