import { checkStudioShared } from "./studio-profiles.js";
import { validateCompetitive } from "./competitive-profile.js";
import library from "./game-library.json" with { type: "json" };
import nextProfiles from "./next-profiles.json" with { type: "json" };
import catalog from "./optimizations.json" with { type: "json" };
import { seasonChanges, seasonIds } from "./season-config.js";
import { gameFields, validateSetting } from "./game-config.js";
const games = new Set([
  "siege",
  "valorant",
  "roblox",
  ...library.map((g) => g.id),
]);
export function validateConfig(value) {
  if (
    !value ||
    value.v !== 1 ||
    !games.has(value.game) ||
    typeof value.name !== "string" ||
    value.name.length > 60 ||
    !Array.isArray(value.tweaks) ||
    value.tweaks.length > 60 ||
    value.tweaks.some(
      (x) => typeof x !== "string" || !/^[-a-z0-9]{1,60}$/.test(x),
    )
  )
    throw Error("Invalid or unsupported config.");
  if (
    Object.keys(value).some(
      (k) =>
        ![
          "v",
          "game",
          "name",
          "tweaks",
          "siege",
          "gameSettings",
          "seasonSettings",
          "nextSettings",
          "competitive",
          "gpuPreference",
          "studioSettings",
        ].includes(k),
    )
  )
    throw Error("Config contains unsupported fields.");
  if (
    value.siege &&
    (value.game !== "siege" ||
      !Array.isArray(value.siege) ||
      value.siege.length > 40 ||
      value.siege.some(
        (e) =>
          !e ||
          Object.keys(e).some(
            (k) => !["section", "key", "value"].includes(k),
          ) ||
          ![e.section, e.key, e.value].every(
            (v) => typeof v === "string" && v.length < 80,
          ) ||
          !/^\d+(\.\d+)?$/.test(e.value),
      ))
  )
    throw Error("Invalid Siege settings in config.");
  if (
    value.siege &&
    new Set(
      value.siege.map(
        (e) => e.section.toLowerCase() + "." + e.key.toLowerCase(),
      ),
    ).size !== value.siege.length
  )
    throw Error("Duplicate Siege setting.");
  if (value.gameSettings !== undefined) {
    if (
      !["minecraft", "rust", "warthunder", "dbd", "apex", "cod"].includes(
        value.game,
      ) ||
      !Array.isArray(value.gameSettings) ||
      value.gameSettings.length > 40
    )
      throw Error("Invalid game settings.");
    const seen = new Set();
    for (const entry of value.gameSettings) {
      if (
        !entry ||
        Object.keys(entry).some((k) => !["id", "value"].includes(k)) ||
        seen.has(entry.id)
      )
        throw Error("Invalid shared setting.");
      seen.add(entry.id);
      const item = gameFields(value.game).find((i) => i.id === entry.id);
      if (!item) throw Error("Unsupported game setting.");
      validateSetting(item, entry.value);
    }
  }
  if (
    value.tweaks.some(
      (id) =>
        !catalog.some(
          (i) => i.id === id && i.games.includes(value.game) && !i.oneShot,
        ),
    )
  )
    throw Error("Unsupported tweak.");
  if (value.seasonSettings !== undefined) {
    if (!seasonIds.includes(value.game))
      throw Error("Unsupported game settings.");
    seasonChanges(value.game, value.seasonSettings);
  }
  if (value.nextSettings !== undefined) {
    if (
      !Array.isArray(value.nextSettings) ||
      value.nextSettings.length > 30 ||
      new Set(value.nextSettings.map((i) => i.id)).size !==
        value.nextSettings.length
    )
      throw Error("Invalid next-game settings.");
    for (const p of value.nextSettings) validateNextShared(value.game, p);
  }
  if (value.studioSettings !== undefined)
    checkStudioShared(value.game, value.studioSettings);
  if (value.gpuPreference !== undefined && value.gpuPreference !== true)
    throw Error("Invalid GPU preference.");
  if (value.competitive !== undefined) {
    if (
      !value.competitive ||
      typeof value.competitive !== "object" ||
      Array.isArray(value.competitive) ||
      Object.hasOwn(value.competitive, "game")
    )
      throw Error("Invalid shared session.");
    validateCompetitive({ ...value.competitive, game: value.game });
  }
  return {
    v: 1,
    game: value.game,
    name: value.name,
    tweaks: [...new Set(value.tweaks)],
    ...(value.siege ? { siege: value.siege } : {}),
    ...(value.gameSettings ? { gameSettings: value.gameSettings } : {}),
    ...(value.seasonSettings ? { seasonSettings: value.seasonSettings } : {}),
    ...(value.nextSettings ? { nextSettings: value.nextSettings } : {}),
    ...(value.studioSettings ? { studioSettings: value.studioSettings } : {}),
    ...(value.gpuPreference ? { gpuPreference: true } : {}),
    ...(value.competitive ? { competitive: value.competitive } : {}),
  };
}
export function encodeConfig(value) {
  const json = JSON.stringify(validateConfig(value));
  return (
    "SXQ1." +
    btoa(unescape(encodeURIComponent(json)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
export function decodeConfig(code) {
  if (
    typeof code !== "string" ||
    code.length > 14000 ||
    !/^SXQ1\.[A-Za-z0-9_-]+$/.test(code.trim())
  )
    throw Error("Paste a valid SXQ1 config code.");
  try {
    return validateConfig(
      JSON.parse(
        decodeURIComponent(
          escape(
            atob(
              code.trim().slice(5).replaceAll("-", "+").replaceAll("_", "/"),
            ),
          ),
        ),
      ),
    );
  } catch (e) {
    throw Error("Config is damaged or unsupported. " + e.message);
  }
}
export function appliedGameSettings(game, items) {
  const entries = items
    .filter((i) => i.enabled)
    .map((i) => ({ id: i.id, value: i.current }));
  if (
    game === "warthunder" &&
    entries.some(
      (e) =>
        gameFields(game).find((i) => i.id === e.id)?.section !== "launcher",
    ) &&
    !entries.some((e) => e.id === "custom-mode")
  )
    entries.unshift({ id: "custom-mode", value: "custom" });
  return entries;
}
export function validateNextShared(game, item) {
  const p = nextProfiles.find((p) => p.game === game && p.id === item?.id);
  if (
    !p ||
    Object.keys(item).some((k) => !["id", "edits"].includes(k)) ||
    !Array.isArray(item.edits) ||
    item.edits.length !== p.edits.length
  )
    throw Error("Unsupported game profile.");
  for (let n = 0; n < p.edits.length; n++) {
    const a = p.edits[n],
      b = item.edits[n];
    if (
      !b ||
      Object.keys(b).some((k) => !["key", "value"].includes(k)) ||
      a.key !== b.key ||
      typeof b.value !== "string" ||
      b.value.length > 60
    )
      throw Error("Unsupported profile setting.");
    if (
      b.value !== a.value &&
      !(
        Number.isFinite(Number(a.value)) &&
        Number.isFinite(Number(b.value)) &&
        Number(b.value) >= 0 &&
        Number(b.value) <= Number(a.value)
      )
    )
      throw Error("Unsupported profile value.");
  }
  return item;
}
