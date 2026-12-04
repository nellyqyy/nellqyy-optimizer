import { useState } from "react";
import { Layers, ExternalLink } from "lucide-react";
import { desktop } from "../../lib/desktop";
import resources from "../../../shared/resources.json";
export function MinecraftPacks() {
  const [filter, setFilter] = useState("all"),
    [error, setError] = useState("");
  return (
    <div className="new-packs">
      <div className="game-section-title">
        <div>
          <p className="game-kicker">BUILD YOUR INSTALL</p>
          <h2>Resource & shader packs</h2>
          <p>
            Choose a release for your Minecraft version. Shaders usually
            increase GPU work.
          </p>
        </div>
        <select
          aria-label="Pack type"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All resources</option>
          <option value="shader">Shaders</option>
          <option value="resource pack">Resource packs</option>
          <option value="loader">Loaders</option>
        </select>
      </div>
      <div className="pack-steps">
        <span>
          <b>01</b> Match your game version
        </span>
        <span>
          <b>02</b> Install a loader for shaders
        </span>
        <span>
          <b>03</b> Add your pack in Minecraft
        </span>
      </div>
      <p className="pack-help">
        Resource packs: Options → Resource Packs → Open Pack Folder. Shaders:
        install a compatible loader first, then use its shader-pack folder.
        Creator pages provide downloads and installation instructions.
      </p>
      <div className="game-setting-grid">
        {resources
          .filter(
            (r) =>
              ["shader", "resource pack", "loader"].includes(r.kind) &&
              (filter === "all" || filter === r.kind),
          )
          .map((r) => (
            <article className="setting-card" key={r.id}>
              <div className="setting-card-heading">
                <Layers size={20} />
                <span className="game-kicker">{r.kind}</span>
              </div>
              <h3>{r.name}</h3>
              <p>{r.description}</p>
              <button
                className="game-button"
                onClick={() =>
                  desktop("open-resource", { id: r.id }).catch((e) =>
                    setError(String(e)),
                  )
                }
              >
                Open creator page <ExternalLink size={13} />
              </button>
            </article>
          ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
