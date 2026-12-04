import source from "../../../../../shared/vcrdb-crosshairs.json";
import { useMemo, useState } from "react";
import { Copy, Check, Crosshair, Search } from "lucide-react";
import {
  parseCrosshair,
  CROSSHAIR_PRESETS,
} from "../../../../../shared/crosshair.js";
import { desktop } from "../../../../lib/desktop";

function Preview({ code, zoom }: { code: string; zoom: number }) {
  const data = parseCrosshair(code);
  return (
    <div
      className="relative h-44 rounded-xl overflow-hidden border border-white/10 flex items-center justify-center"
      style={{
        backgroundImage: `url('${import.meta.env.BASE_URL}game-art/valorant-crosshair-background.webp')`,
        backgroundSize: "256px 256px",
      }}
    >
      <svg
        role="img"
        aria-label="Crosshair preview from code"
        width="180"
        height="160"
        viewBox="0 0 180 160"
        className="overflow-visible"
        shapeRendering="crispEdges"
      >
        <g transform={`translate(90 80) scale(${zoom})`}>
          {data.outline.enabled &&
            data.rects.map((r, i) => (
              <rect
                key={`outline-${i}`}
                x={r.x - data.outline.thickness}
                y={r.y - data.outline.thickness}
                width={r.width + 2 * data.outline.thickness}
                height={r.height + 2 * data.outline.thickness}
                fill="#000"
                opacity={data.outline.opacity * r.opacity}
              />
            ))}
          {data.rects.map((r, i) => (
            <rect key={i} {...r} fill={data.color} />
          ))}
        </g>
      </svg>
      <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-[10px] text-white">
        Primary · {zoom}× preview
      </span>
    </div>
  );
}
export function CrosshairsTab() {
  const presets = [...CROSSHAIR_PRESETS, ...source.presets];
  const [favorites, setFavorites] = useState<string[]>(() => {
      try {
        return JSON.parse(
          localStorage.getItem("sxq-crosshair-favorites") || "[]",
        );
      } catch {
        return [];
      }
    }),
    [onlyFavorites, setOnlyFavorites] = useState(false),
    [limit, setLimit] = useState(24);
  function favorite(id: string) {
    setFavorites((previous) => {
      const next = previous.includes(id)
        ? previous.filter((x) => x !== id)
        : [...previous, id];
      localStorage.setItem("sxq-crosshair-favorites", JSON.stringify(next));
      return next;
    });
  }
  const [query, setQuery] = useState(""),
    [style, setStyle] = useState("all"),
    [zoom, setZoom] = useState(1);
  const [custom, setCustom] = useState(CROSSHAIR_PRESETS[0].code),
    [copied, setCopied] = useState(""),
    [error, setError] = useState("");
  const preview = useMemo(() => {
    try {
      return { value: parseCrosshair(custom), error: "" };
    } catch (e) {
      return { value: null, error: (e as Error).message };
    }
  }, [custom]);
  async function copy(code: string, id: string) {
    setCopied("");
    setError("");
    try {
      const normalized = parseCrosshair(code).code;
      if (window.nellqyy) await desktop("copy-crosshair", { code: normalized });
      else await navigator.clipboard.writeText(normalized);
      setCopied(id);
    } catch {
      setError(
        "Could not copy the code. Select the code text and copy it manually.",
      );
    }
  }
  const filtered = presets.filter(
    (p) =>
      (!onlyFavorites || favorites.includes(p.id)) &&
      (style === "all" || style === p.style) &&
      p.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex gap-3 items-center">
          <Crosshair className="text-[#ff4655]" />
          Crosshair studio
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Preview a code, copy it, then import it in Valorant. The preview reads
          the same code you copy.
        </p>
      </div>
      <section className="p-5 rounded-2xl border border-white/10 bg-[#0c101a] grid xl:grid-cols-[1.3fr_1fr] gap-5">
        <div>
          <h2 className="text-base font-semibold">Try your own code</h2>
          <label
            htmlFor="crosshair-code"
            className="block mt-3 text-xs text-slate-400"
          >
            Valorant crosshair code
          </label>
          <textarea
            id="crosshair-code"
            value={custom}
            maxLength={4096}
            onChange={(e) => {
              setCustom(e.target.value);
              setCopied("");
              setError("");
            }}
            spellCheck={false}
            className="mt-2 w-full h-24 resize-y rounded-xl border border-white/10 bg-black/25 p-3 text-xs font-mono text-slate-200 select-text focus:outline-none focus:border-red-400"
          />
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button
              disabled={!preview.value}
              onClick={() => copy(custom, "custom")}
              className="rounded-xl bg-[#ff4655] px-4 py-2 text-xs font-bold disabled:opacity-40"
            >
              {copied === "custom" ? "Copied!" : "Copy custom code"}
            </button>
            <label className="text-xs text-slate-400">
              Preview scale{" "}
              <select
                aria-label="Preview scale"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="ml-2 rounded-lg bg-[#171e2b] px-2 py-1"
              >
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}×
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div>
          {preview.value ? (
            <>
              <Preview code={preview.value.code} zoom={zoom} />
              {preview.value.warnings.map((w) => (
                <p key={w} className="text-xs text-amber-200/80 mt-2">
                  {w}
                </p>
              ))}
            </>
          ) : (
            <p
              role="alert"
              className="p-5 rounded-xl bg-red-500/10 text-red-300 text-sm"
            >
              {preview.error}
            </p>
          )}
        </div>
      </section>
      <p className="text-xs text-slate-400 leading-relaxed">
        In Valorant:{" "}
        <strong className="text-slate-200">
          Settings → Crosshair → Import Profile Code
        </strong>
        , paste, then Import. This is a stationary primary preview; confirm the
        final appearance in the game. Copying does not change your game
        settings.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex gap-3 items-center text-xs text-slate-400">
        <span>{presets.length} presets · VCRDB team snapshots + originals</span>
        <button
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites(!onlyFavorites)}
          className="rounded-lg bg-white/5 p-2"
        >
          {onlyFavorites ? "Show all" : "Favorites"}
        </button>
        <button
          onClick={() => desktop("open-resource", { id: "vcrdb" })}
          className="text-cyan-300"
        >
          VCRDB source ↗
        </button>
      </div>
      <p className="text-xs text-slate-500">
        VCRDB names reflect its listings when bundled; players may change
        settings. Preview starts at 1×. Confirm appearance in game.
      </p>
      <div className="flex flex-wrap gap-3 justify-between">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-3 text-slate-500" />
          <input
            aria-label="Search crosshairs"
            placeholder="Search presets…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 pr-3 py-2 rounded-xl border border-white/10 bg-[#0c101a] text-sm"
          />
        </div>
        <div className="flex gap-2">
          {["all", "cross", "dot"].map((value) => (
            <button
              aria-pressed={style === value}
              onClick={() => setStyle(value)}
              key={value}
              className={`px-4 py-2 rounded-xl text-xs capitalize ${style === value ? "bg-[#ff4655] text-white" : "bg-white/5 text-slate-400"}`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.slice(0, limit).map((p) => (
          <article
            key={p.id}
            className="rounded-2xl border border-white/10 bg-[#0c101a] p-4 space-y-3"
          >
            <div className="flex justify-between gap-2">
              <h2 className="font-semibold text-sm">{p.name}</h2>
              <button
                aria-label={`Favorite ${p.name}`}
                aria-pressed={favorites.includes(p.id)}
                onClick={() => favorite(p.id)}
                className="text-amber-300"
              >
                {favorites.includes(p.id) ? "★" : "☆"}
              </button>
            </div>
            <Preview code={p.code} zoom={zoom} />
            <p className="text-[10px] font-mono break-all select-text text-slate-400">
              {p.code}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => copy(p.code, p.id)}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#ff4655] py-2 text-xs font-semibold"
              >
                {copied === p.id ? <Check size={14} /> : <Copy size={14} />}{" "}
                {copied === p.id ? "Copied!" : "Copy code"}
              </button>
              <button
                onClick={() => {
                  setCustom(p.code);
                  setCopied("");
                }}
                className="rounded-xl border border-white/10 px-3 text-xs"
              >
                Preview
              </button>
            </div>
          </article>
        ))}
      </div>
      {filtered.length > limit && (
        <button
          onClick={() => setLimit((n) => n + 24)}
          className="px-4 py-2 bg-white/10 rounded-xl text-sm"
        >
          Load 24 more ({filtered.length - limit} remaining)
        </button>
      )}
      {!filtered.length && (
        <p className="text-sm text-slate-400">No matching presets.</p>
      )}
    </div>
  );
}
