export const SIEGE_FIELDS = {
  display: {
    displayMode: [
      "DISPLAY_SETTINGS",
      "WindowMode",
      ["fullscreen", "windowed", "borderless"],
    ],
    resolutionX: ["DISPLAY_SETTINGS", "ResolutionWidth"],
    resolutionY: ["DISPLAY_SETTINGS", "ResolutionHeight"],
    aspectRatio: [
      "DISPLAY_SETTINGS",
      "AspectRatio",
      ["auto", "resolution", "4:3", "16:9", "16:10", "3:2", "21:9", "5:4"],
    ],
    refreshRate: ["DISPLAY_SETTINGS", "RefreshRate"],
    fov: ["DISPLAY_SETTINGS", "DefaultFOV"],
    vsync: ["DISPLAY_SETTINGS", "VSync", ["off", "1-frame", "2-frame"]],
    nvidiaReflex: ["DISPLAY", "NVReflex", ["off", "on", "boost"]],
    brightness: ["DISPLAY", "Brightness"],
  },
  graphics: {
    textureQuality: [
      "CUSTOM_QUALITY",
      "Texture",
      ["low", "medium", "high", "very-high", "ultra"],
    ],
    textureFiltering: [
      "CUSTOM_QUALITY",
      "TextureFiltering",
      ["linear", "aniso-2x", "aniso-4x", "aniso-8x", "aniso-16x"],
    ],
    lodQuality: [
      "CUSTOM_QUALITY",
      "Geometry",
      ["low", "medium", "high", "very-high", "ultra"],
    ],
    shadingQuality: ["CUSTOM_QUALITY", "Lighting", ["low", "medium", "high"]],
    shadowQuality: [
      "CUSTOM_QUALITY",
      "Shadow",
      ["low", "medium", "high", "very-high"],
    ],
    reflectionQuality: [
      "CUSTOM_QUALITY",
      "Reflection",
      ["low", "medium", "high"],
    ],
    vfxQuality: ["CUSTOM_QUALITY", "VFX", ["low", "medium", "high"]],
    ambientOcclusion: ["CUSTOM_QUALITY", "AO", ["off", "ssbc", "hbao-plus"]],
    lensEffects: [
      "CUSTOM_QUALITY",
      "LensEffects",
      ["off", "bloom", "bloom-lens"],
    ],
    zoomDof: ["CUSTOM_QUALITY", "DOF", [false, true]],
    antiAliasing: [
      "CUSTOM_QUALITY",
      "AntiAliasing",
      ["off", "t-aa", "t-aa-2x", "t-aa-4x"],
    ],
    renderScaling: ["CUSTOM_QUALITY", "RenderScalingFactor", null, 10],
    taaSharpness: ["CUSTOM_QUALITY", "Sharpness", null, 10],
    targetFramerate: ["DISPLAY", "FPSLimit"],
  },
};
export function iniRows(text) {
  let section = "";
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.match(/^\s*\[([^\]]+)\]/);
    if (s) {
      section = s[1].trim();
      continue;
    }
    const m = line.match(/^\s*([^;#=\s][^=]*?)\s*=\s*([^;#]*?)(\s*[;#].*)?$/);
    if (m) rows.push({ section, key: m[1].trim(), value: m[2].trim() });
  }
  return rows;
}
export function fieldValue(spec, value) {
  if (spec[2]) {
    const index = spec[2].indexOf(value);
    if (index < 0) throw Error("Unsupported setting value.");
    return String(index);
  }
  return String(Number(value) / (spec[3] || 1));
}
export function readFields(text, group, defaults) {
  const rows = iniRows(text),
    result = { ...defaults };
  for (const [field, spec] of Object.entries(SIEGE_FIELDS[group])) {
    const row = rows.find(
      (r) =>
        r.section.toLowerCase() === spec[0].toLowerCase() &&
        r.key.toLowerCase() === spec[1].toLowerCase(),
    );
    if (!row) continue;
    const n = Number(row.value);
    if (!Number.isFinite(n)) continue;
    result[field] = spec[2]
      ? (spec[2][n] ?? defaults[field])
      : n * (spec[3] || 1);
  }
  return result;
}
export function pendingEdits(text, changes) {
  const rows = iniRows(text);
  return Object.entries(changes).flatMap(([id, value]) => {
    const [group, field] = id.split("."),
      spec = SIEGE_FIELDS[group]?.[field];
    if (!spec) throw Error("This control is not supported by the INI editor.");
    const matches = rows.filter(
      (r) =>
        r.section.toLowerCase() === spec[0].toLowerCase() &&
        r.key.toLowerCase() === spec[1].toLowerCase(),
    );
    if (matches.length !== 1)
      throw Error(
        `${spec[1]} is missing or duplicated in [${spec[0]}]. No file was changed.`,
      );
    const to = fieldValue(spec, value);
    return Number(matches[0].value) === Number(to)
      ? []
      : [{ ...matches[0], before: matches[0].value, value: to }];
  });
}
export function draftFromChanges(text, changes) {
  const edits = pendingEdits(text, changes);
  if (edits.some((e) => e.section === "CUSTOM_QUALITY")) {
    const q = iniRows(text).find(
      (r) => r.section === "QUALITY" && r.key === "OverallQualityLevelName",
    );
    if (q && q.value !== "Custom")
      edits.push({ ...q, before: q.value, value: "Custom" });
  }
  let section = "";
  return {
    edits,
    text: text.replace(/[^\r\n]+/g, (line) => {
      const s = line.match(/^\s*\[([^\]]+)\]/);
      if (s) {
        section = s[1].trim();
        return line;
      }
      const m = line.match(
        /^(\s*([^;#=\s][^=]*?)\s*=\s*)([^;#]*?)(\s*[;#].*)?$/,
      );
      if (!m) return line;
      const e = edits.find(
        (e) =>
          e.section.toLowerCase() === section.toLowerCase() &&
          e.key.toLowerCase() === m[2].trim().toLowerCase(),
      );
      return e ? m[1] + e.value + (m[4] || "") : line;
    }),
  };
}
// Import only matching, unique, supported keys; never append guesses to another game's version.
export function importSiegeSettings(text, settings) {
  const rows = iniRows(text),
    changes = {},
    seen = new Set();
  for (const entry of settings) {
    const id = entry.section.toLowerCase() + "." + entry.key.toLowerCase();
    if (seen.has(id)) throw Error("Duplicate shared Siege setting.");
    seen.add(id);
    let field;
    for (const [group, fields] of Object.entries(SIEGE_FIELDS))
      for (const [key, spec] of Object.entries(fields))
        if (
          spec[0].toLowerCase() === entry.section.toLowerCase() &&
          spec[1].toLowerCase() === entry.key.toLowerCase()
        )
          field = { group, key, spec };
    if (!field) throw Error("Unsupported shared Siege setting.");
    if (
      rows.filter(
        (r) => r.section.toLowerCase() + "." + r.key.toLowerCase() === id,
      ).length !== 1
    )
      throw Error(
        `Shared setting ${entry.key} is missing or duplicated in this local profile.`,
      );
    const n = Number(entry.value);
    if (!Number.isFinite(n)) throw Error("Invalid shared setting.");
    changes[field.group + "." + field.key] = field.spec[2]
      ? field.spec[2][n]
      : n * (field.spec[3] || 1);
  }
  return draftFromChanges(text, changes);
}
