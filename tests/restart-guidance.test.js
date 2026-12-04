import test from "node:test";
import assert from "node:assert/strict";
import { restartGuidance } from "../shared/restart-guidance.js";
test("restart recommendation names running affected games and explains session-only exceptions", () => {
  const status = {
    success: true,
    minecraft: { running: true },
    rust: { running: false },
    siege: { running: true },
  };
  assert.match(
    restartGuidance("windows-power-toggle", {}, status),
    /Minecraft/,
  );
  assert.match(
    restartGuidance("optimization-toggle", { id: "game-mode" }, status),
    /closing and reopening/,
  );
  assert.match(
    restartGuidance(
      "optimization-toggle",
      { id: "minecraft-priority" },
      status,
    ),
    /immediately/,
  );
  assert.equal(
    restartGuidance("game-script-toggle", { game: "rust" }, status),
    "",
  );
  assert.equal(restartGuidance("windows-system-report", {}, status), "");
  assert.equal(
    restartGuidance("optimization-toggle", { id: "dns-flush" }, status),
    "",
  );
  assert.equal(
    restartGuidance("windows-power-toggle", {}, { success: false }),
    "",
  );
});
