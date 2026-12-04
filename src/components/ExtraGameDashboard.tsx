import type { GameItem } from "./data/games";
import { MinecraftDashboard } from "./games/MinecraftDashboard";
import { WarThunderDashboard } from "./games/WarThunderDashboard";
import { RustDashboard } from "./games/RustDashboard";
import "./games/game-pages.css";
export function ExtraGameDashboard({
  game,
  onBack,
}: {
  game: GameItem;
  onBack: () => void;
}) {
  if (game.id === "minecraft") return <MinecraftDashboard onBack={onBack} />;
  if (game.id === "warthunder") return <WarThunderDashboard onBack={onBack} />;
  return <RustDashboard onBack={onBack} />;
}
