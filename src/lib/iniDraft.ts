export function entries(text: string) {
  let section = "";
  const list: { section: string; key: string; value: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.match(/^\s*\[([^\]]+)\]/);
    if (s) {
      section = s[1];
      continue;
    }
    const m = line.match(/^\s*([^;#=\s][^=]*?)\s*=\s*([^;#]*?)(\s*[;#].*)?$/);
    if (m) list.push({ section, key: m[1].trim(), value: m[2].trim() });
  }
  return list;
}
export const draftKeys = new Set([
  "FPSLimit",
  "NVReflex",
  "VSync",
  "DefaultFOV",
  "ResolutionWidth",
  "ResolutionHeight",
  "RefreshRate",
  "WindowMode",
  "AspectRatio",
  "Brightness",
  "AntiAliasing",
  "Geometry",
  "Lighting",
  "Shadow",
  "Texture",
  "VFX",
  "TextureFiltering",
  "Reflection",
  "AO",
  "LensEffects",
  "DOF",
  "Sharpness",
  "RenderScalingFactor",
]);
export function safeDraft(text: string) {
  const groups = new Map<string, string[]>();
  for (const e of entries(text)) {
    if (!draftKeys.has(e.key)) continue;
    if (!groups.has(e.section)) groups.set(e.section, []);
    groups.get(e.section)!.push(`${e.key}=${e.value}`);
  }
  return (
    "; Optional settings draft. Apply only to matching keys in your existing profile.\n" +
    [...groups].map(([s, lines]) => `[${s}]\n${lines.join("\n")}`).join("\n\n")
  );
}
export function mergeDraft(original: string, draft: string) {
  const current = entries(original);
  const suggestions = entries(draft).filter((e) => draftKeys.has(e.key));
  let section = "";
  return original.replace(/[^\r\n]+/g, (line) => {
    const s = line.match(/^\s*\[([^\]]+)\]/);
    if (s) {
      section = s[1];
      return line;
    }
    const m = line.match(/^(\s*([^;#=\s][^=]*?)\s*=\s*)([^;#]*?)(\s*[;#].*)?$/);
    if (!m) return line;
    const key = m[2].trim();
    const choice = suggestions.find(
      (e) =>
        e.key === key &&
        (e.section === section ||
          current.filter((c) => c.key === key).length === 1),
    );
    return choice ? m[1] + choice.value + (m[4] || "") : line;
  });
}
