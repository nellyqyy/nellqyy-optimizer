import { iniEntries, patchIni } from "./files.js";
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function locateNext(game, text, edit) {
  if (game === "cs2" || game === "dayz") {
    const pattern =
      game === "cs2"
        ? `^(\\s*"${escape(edit.key)}"\\s+")([^"\\r\\n]*)("[^\\r\\n]*)$`
        : `^(\\s*${escape(edit.key)}\\s*=\\s*)([^;\\r\\n]*)(;[^\\r\\n]*)$`;
    const matches = [...text.matchAll(new RegExp(pattern, "gm"))];
    if (matches.length !== 1)
      throw Error(
        `${edit.key} is missing or duplicated. Choose the file used by this installation.`,
      );
    return { section: "", key: edit.key, value: matches[0][2].trim(), pattern };
  }
  const rows = iniEntries(text).filter(
    (e) =>
      e.key.toLowerCase() === edit.key.toLowerCase() &&
      (edit.section === "@user"
        ? /UserSettings$/i.test(e.section)
        : e.section.toLowerCase() === edit.section.toLowerCase()),
  );
  if (rows.length !== 1)
    throw Error(
      `${edit.key} is missing or duplicated. This preset is unavailable for this file.`,
    );
  return rows[0];
}
export function patchNext(game, text, edits) {
  for (const edit of edits) {
    const row = locateNext(game, text, edit);
    text =
      game === "cs2" || game === "dayz"
        ? text.replace(
            new RegExp(row.pattern, "gm"),
            (_m, a, _b, c) => a + edit.value + c,
          )
        : patchIni(text, [{ ...row, value: edit.value }]);
  }
  return text;
}
export function assertNextIdentity(game, text, file) {
  const name = file.replace(/\\/g, "/").split("/").pop(),
    rules = {
      fortnite: /^GameUserSettings\.ini$/i,
      cs2: /^(cs2_video\.txt|cs2_machine_convars\.vcfg|cs2_user_convars_\d+_slot\d+\.vcfg)$/i,
      breakpoint: /^GRB\.ini$/i,
      dayz: /\.(DayZProfile|profile)$/i,
      wardogs: /^GameUserSettings\.ini$/i,
      bodycam: /^GameUserSettings\.ini$/i,
    };
  if (!rules[game]?.test(name))
    throw Error("Choose the configuration file named in the instructions.");
  const signatures = {
    fortnite: /\[\/Script\/FortniteGame\.FortGameUserSettings\]/i,
    wardogs: /\[\/Script\/WDGame\.WDUserSettings\]/i,
    bodycam: /\[.*(?:Bodycam|GameUserSettings).*\]/i,
    breakpoint: /\[Display Settings\]/i,
    cs2: /"(?:video\.cfg|convars|config)"/i,
    dayz: /^\s*(?:sceneComplexity|shadowZDistance|viewDistance)\s*=/m,
  };
  if (!signatures[game]?.test(text))
    throw Error("This file does not match the expected game configuration.");
  if (game === "bodycam" && !/bodycam/i.test(file))
    throw Error(
      "Select GameUserSettings.ini from the Bodycam Saved/Config folder.",
    );
}
export function effectiveEdits(game, text, edits) {
  return edits.map((e) => {
    const row = locateNext(game, text, e),
      ceiling =
        /^sg\.|^setting\.(msaa_samples|videocfg_texture_detail|shaderquality)$|^(sceneComplexity|shadowZDistance|viewDistance|preferredObjectViewDistance|Supersampling|TerrainQuality)$/.test(
          e.key,
        );
    return {
      section: row.section,
      key: e.key,
      before: row.value,
      value:
        ceiling &&
        Number.isFinite(Number(row.value)) &&
        Number(row.value) < Number(e.value)
          ? row.value
          : e.value,
    };
  });
}
