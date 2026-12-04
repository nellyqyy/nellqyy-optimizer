// Primary, stationary crosshair preview. The original string is kept unchanged
// for Riot's in-game importer; ADS/scope and dynamic spread are not simulated.
const colors = [
  "#ffffff",
  "#00ff00",
  "#7fff00",
  "#dfff00",
  "#ffff00",
  "#00ffff",
  "#ff00ff",
  "#ff0000",
];
export function parseCrosshair(input) {
  if (typeof input !== "string" || input.length > 4096)
    throw Error("Enter a crosshair code up to 4096 characters.");
  const code = input.trim();
  if (!/^0;[A-Za-z0-9.;]+$/.test(code))
    throw Error(
      "Use a Valorant export code beginning with 0; and separated by semicolons.",
    );
  const tokens = code.split(";");
  let section = "general";
  const sections = { general: {}, P: {}, A: {}, S: {} };
  const seen = new Set();
  for (let i = 1; i < tokens.length;) {
    const key = tokens[i++];
    if (["P", "A", "S"].includes(key)) {
      if (seen.has(key)) throw Error("A crosshair section is repeated.");
      section = key;
      seen.add(key);
      continue;
    }
    const value = tokens[i++];
    if (
      !/^(?:[a-z]|[01][a-z])$/.test(key) ||
      !value ||
      ["P", "A", "S"].includes(value)
    )
      throw Error("The code contains an incomplete setting.");
    if (Object.hasOwn(sections[section], key))
      throw Error(`Repeated setting: ${key}.`);
    sections[section][key] = value;
  }
  if (!seen.has("P"))
    throw Error("This preview needs a primary crosshair section (P).");
  const p = sections.P;
  const warnings = [];
  const used = new Set();
  function number(key, fallback, min, max, integer = false) {
    used.add(key);
    if (p[key] === undefined) return fallback;
    if (!/^\d+(?:\.\d+)?$/.test(p[key]))
      throw Error(`Invalid value for ${key}.`);
    const n = Number(p[key]);
    if (
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      (integer && !Number.isInteger(n))
    )
      throw Error(
        `${key} must be ${integer ? "a whole number " : ""}from ${min} to ${max}.`,
      );
    return n;
  }
  const flag = (key, fallback) =>
    number(key, fallback ? 1 : 0, 0, 1, true) === 1;
  const colorIndex = number("c", 0, 0, 8, true);
  used.add("u");
  used.add("b");
  let color = colors[colorIndex] || "#ffffff";
  if (p.u !== undefined && !/^[a-fA-F0-9]{8}$/.test(p.u))
    throw Error("Custom color must contain eight hexadecimal digits.");
  if (colorIndex === 8) {
    if (!p.u) throw Error("Custom color is missing (u).");
    color = "#" + p.u.slice(0, 6);
  }
  const outline = {
    enabled: flag("h", true),
    opacity: number("o", 0.5, 0, 1),
    thickness: number("t", 1, 0, 6, true),
  };
  const dot = {
    enabled: flag("d", false),
    opacity: number("a", 1, 0, 1),
    size: number("z", 2, 0, 6, true),
  };
  // Preserve harmless display/control flags without pretending to simulate them.
  for (const key of ["f", "m", "s"]) flag(key, key === "f" || key === "s");
  const rects = [];
  let dynamic = false;
  for (const [prefix, defaults] of [
    ["0", { opacity: 0.8, length: 6, offset: 3, movement: false }],
    ["1", { opacity: 0.35, length: 2, offset: 10, movement: true }],
  ]) {
    const enabled = flag(prefix + "b", true),
      opacity = number(prefix + "a", defaults.opacity, 0, 1);
    const thickness = number(prefix + "t", 2, 0, 10, true),
      length = number(prefix + "l", defaults.length, 0, 20, true);
    const vertical = number(prefix + "v", length, 0, 20, true),
      split = flag(prefix + "g", false),
      offset = number(prefix + "o", defaults.offset, 0, 40, true);
    const movement = flag(prefix + "m", defaults.movement),
      firing = flag(prefix + "f", true);
    number(prefix + "s", 1, 0, 3);
    number(prefix + "e", 1, 0, 3);
    if (!enabled || opacity === 0 || thickness === 0) continue;
    dynamic ||= movement || firing;
    const half = thickness / 2,
      vl = split ? vertical : length;
    if (length > 0)
      rects.push(
        { x: offset, y: -half, width: length, height: thickness, opacity },
        {
          x: -offset - length,
          y: -half,
          width: length,
          height: thickness,
          opacity,
        },
      );
    if (vl > 0)
      rects.push(
        { x: -half, y: offset, width: thickness, height: vl, opacity },
        { x: -half, y: -offset - vl, width: thickness, height: vl, opacity },
      );
  }
  if (dot.enabled && dot.opacity > 0 && dot.size > 0)
    rects.push({
      x: -dot.size / 2,
      y: -dot.size / 2,
      width: dot.size,
      height: dot.size,
      opacity: dot.opacity,
    });
  const unknown = Object.keys(p).filter((key) => !used.has(key));
  if (unknown.length)
    warnings.push(
      `Preview does not interpret: ${unknown.join(", ")}. These settings are preserved when copied.`,
    );
  if (seen.has("A") || seen.has("S"))
    warnings.push(
      "Only the primary crosshair is shown. ADS and scope settings are preserved in the code.",
    );
  if (dynamic)
    warnings.push(
      "Stationary preview. Movement and firing spread change in game.",
    );
  if (!rects.length)
    warnings.push("This primary crosshair has no visible lines or dot.");
  return { code, color, outline, dot, rects, warnings, dynamic };
}
export const CROSSHAIR_PRESETS = [
  {
    id: "nellqyy",
    name: "Nellqyy compact",
    style: "cross",
    code: "0;P;d;1;f;0;0t;4;0l;1;0o;0;0a;1;0f;0;1b;0",
  },
  {
    id: "cyan",
    name: "Cyan clean",
    style: "cross",
    code: "0;P;c;5;h;0;d;0;f;0;0b;1;0t;1;0l;4;0o;2;0a;1;0m;0;0f;0;1b;0",
  },
  {
    id: "green",
    name: "Green compact",
    style: "cross",
    code: "0;P;c;1;h;0;d;0;f;0;0b;1;0t;2;0l;3;0o;2;0a;1;0m;0;0f;0;1b;0",
  },
  {
    id: "white-dot",
    name: "White dot",
    style: "dot",
    code: "0;P;c;0;h;1;t;1;o;1;d;1;z;2;a;1;f;0;0b;0;1b;0",
  },
  {
    id: "cyan-dot",
    name: "Cyan dot",
    style: "dot",
    code: "0;P;c;5;h;0;d;1;z;2;a;1;f;0;0b;0;1b;0",
  },
  {
    id: "pink",
    name: "Pink wide",
    style: "cross",
    code: "0;P;c;6;h;1;t;1;o;0.5;d;0;f;0;0b;1;0t;1;0l;4;0o;3;0a;1;0m;0;0f;0;1b;0",
  },
];
