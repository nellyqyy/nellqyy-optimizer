export function validateIpcPayload(value) {
  if (value === undefined) return;
  let nodes = 0;
  function visit(v, depth) {
    if (++nodes > 10000 || depth > 12)
      throw Error("Desktop request is too large.");
    if (v === null || typeof v === "boolean") return;
    if (typeof v === "string") {
      if (v.length > 65536) throw Error("Desktop text is too long.");
      return;
    }
    if (typeof v === "number" && Number.isFinite(v)) return;
    if (typeof v !== "object") throw Error("Invalid desktop request.");
    if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype)
      throw Error("Invalid desktop request.");
    for (const [key, x] of Object.entries(v)) {
      if (["__proto__", "constructor", "prototype"].includes(key))
        throw Error("Invalid desktop field.");
      visit(x, depth + 1);
    }
  }
  visit(value, 0);
  if (JSON.stringify(value).length > 262144)
    throw Error("Desktop request is too large.");
}
