import games from "./studio-games.json" with { type: "json" };
const field = (key, title, values, section = "") => ({
  key,
  title,
  values,
  section,
});
const f = {
  unreal: [
    field(
      "sg.ShadowQuality",
      "Shadow detail",
      ["0", "1", "2", "3"],
      "ScalabilityGroups",
    ),
    field(
      "sg.EffectsQuality",
      "Effects detail",
      ["0", "1", "2", "3"],
      "ScalabilityGroups",
    ),
    field(
      "sg.PostProcessQuality",
      "Post-processing",
      ["0", "1", "2", "3"],
      "ScalabilityGroups",
    ),
    field(
      "sg.FoliageQuality",
      "Foliage detail",
      ["0", "1", "2", "3"],
      "ScalabilityGroups",
    ),
  ],
  truck: [
    field("r_mirror_scale_x", "Mirror horizontal scale", ["0.5", "0.75", "1"]),
    field("r_mirror_scale_y", "Mirror vertical scale", ["0.5", "0.75", "1"]),
    field("r_mirror_view_distance", "Mirror draw distance", [
      "80",
      "120",
      "200",
      "400",
    ]),
    field("r_vsync", "Synchronise frames", ["0", "1"]),
  ],
  witcher: [
    field(
      "FoliageDistanceScale",
      "Tree draw scale",
      ["0.5", "0.75", "1"],
      "Rendering/SpeedTree",
    ),
    field(
      "GrassDistanceScale",
      "Grass draw scale",
      ["0.5", "0.75", "1"],
      "Rendering/SpeedTree",
    ),
  ],
  bethesda: [
    field(
      "iShadowMapResolution",
      "Shadow texture size",
      ["512", "1024", "2048", "4096"],
      "Display",
    ),
    field(
      "fShadowDistance",
      "Shadow draw distance",
      ["3000", "5000", "8000"],
      "Display",
    ),
  ],
  terraria: [
    field("BackgroundEnabled", "Layered backgrounds", ["true", "false"]),
    field("HeatDistortion", "Heat distortion", ["true", "false"]),
    field("GoreVisualsAllowed", "Gore effects", ["true", "false"]),
  ],
};
const filenames = {
  unreal: ["GameUserSettings.ini"],
  terraria: ["config.json"],
  truck: ["config.cfg"],
  witcher: ["user.settings", "dx12user.settings"],
  bethesda: ["SkyrimPrefs.ini", "Fallout4Prefs.ini"],
};
export function studioGame(id) {
  const game = games.find((g) => g.id === id);
  if (!game) throw Error("Unknown game.");
  return game;
}
export function studioFields(id) {
  return f[studioGame(id).engine] || [];
}
export function studioFilenames(id) {
  const family = studioGame(id).engine;
  return family === "bethesda"
    ? [id === "fallout4" ? "Fallout4Prefs.ini" : "SkyrimPrefs.ini"]
    : filenames[family] || [];
}
export function checkStudioShared(id, entries) {
  const defs = studioFields(id);
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    entries.length > defs.length ||
    new Set(entries.map((e) => e?.key)).size !== entries.length ||
    entries.some(
      (e) =>
        !e ||
        Object.keys(e).some((k) => !["key", "value"].includes(k)) ||
        !defs.some((f) => f.key === e.key && f.values.includes(e.value)),
    )
  )
    throw Error("Unsupported shared studio settings.");
  return entries;
}
export function launchModes(id) {
  const g = studioGame(id),
    m = [
      {
        id: "standard",
        title: "Standard launch",
        args: "",
        detail: "Use your existing Steam launch settings.",
      },
    ];
  const add = (id, title, args, detail) => m.push({ id, title, args, detail });
  if (g.engine === "unity") {
    if (id === "vrchat")
      add(
        "desktop",
        "Desktop mode",
        "--no-vr",
        "Start in desktop mode without initialising a VR session.",
      );
    else {
      add(
        "window",
        "720p comparison",
        "-screen-fullscreen 0 -screen-width 1280 -screen-height 720",
        "Run a smaller window to compare GPU load in the same scene.",
      );
      add(
        "fullscreen",
        "Fullscreen comparison",
        "-screen-fullscreen 1",
        "Request fullscreen at startup. The player build can override the request.",
      );
    }
  } else if (g.engine === "source") {
    add(
      "window",
      "720p window",
      "-windowed -w 1280 -h 720",
      "Ask the Source engine for a 1280 × 720 window.",
    );
    add(
      "fullscreen",
      "Fullscreen",
      "-fullscreen",
      "Request fullscreen on the next launch.",
    );
  }
  return m;
}
