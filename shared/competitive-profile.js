import library from "./game-library.json" with { type: "json" };
const games = new Set([
  "siege",
  "valorant",
  "roblox",
  ...library.map((g) => g.id),
]);
export function validateCompetitive(p) {
  if (!p || !games.has(p.game)) throw Error("Choose a supported game.");
  if (
    Object.keys(p).some(
      (k) => !["game", "cpu", "gpu", "io", "power", "auto"].includes(k),
    ) ||
    !["unchanged", "Normal", "AboveNormal", "High"].includes(p.cpu) ||
    !["unchanged", "normal", "above"].includes(p.gpu) ||
    !["unchanged", "normal", "low", "verylow"].includes(p.io) ||
    typeof p.power !== "boolean" ||
    typeof p.auto !== "boolean"
  )
    throw Error("Invalid session controls.");
  if (
    p.cpu === "unchanged" &&
    p.gpu === "unchanged" &&
    p.io === "unchanged" &&
    !p.power
  )
    throw Error("Choose at least one session control.");
  return {
    game: p.game,
    cpu: p.cpu,
    gpu: p.gpu,
    io: p.io,
    power: p.power,
    auto: p.auto,
  };
}
