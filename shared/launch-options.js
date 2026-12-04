export function launchOptions(
  game,
  { fps = 240, fullscreen = false, memory = 4 } = {},
) {
  if (!Number.isInteger(fps) || fps < 0 || fps > 1000)
    throw Error("FPS cap must be 0–1000. Zero means unlimited.");
  if (game === "apex") {
    if (fps !== 0 && (fps < 30 || fps > 300))
      throw Error("Choose 30–300 FPS, or 0 for unlimited.");
    return {
      code: `+fps_max ${fps}`,
      where:
        "Steam → Apex Legends → Properties → Launch Options, or EA app → View properties → Advanced launch options.",
      note: "EA-documented frame cap. Choose a sustainable target and compare frame pacing. Keep existing arguments; do not duplicate fps_max.",
    };
  }
  if (game === "rust" && fps < 30)
    throw Error("For Rust, choose a frame cap between 30 and 1000.");
  if (game === "rust")
    return {
      code: `fps.limit ${fps}`,
      where:
        "Rust → press F1 → console. This is a console command, not a Steam launch option.",
      note: "Sets a frame-rate cap. Test it in the current client and check your in-game FPS limit. No unverified startup flags are included.",
    };
  if (game === "minecraft") {
    if (!Number.isInteger(memory) || memory < 2 || memory > 16)
      throw Error("Choose 2–16 GB.");
    return {
      code: `-Xmx${memory}G`,
      where:
        "Minecraft Java Launcher → Installations → your profile → More Options → JVM Arguments.",
      note: "Replace the existing -Xmx value, do not duplicate it. Leave RAM for Windows. More allocated memory does not automatically improve FPS; Bedrock does not use Java arguments.",
    };
  }
  return {
    code: "",
    where:
      game === "siege"
        ? "Ubisoft Connect → game properties → game launch arguments."
        : "Use the game’s own display/graphics settings.",
    note: "No performance flags are bundled for this game because support has not been verified. -threads, -novid and -high are not universal optimizations.",
  };
}
