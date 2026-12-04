import { useEffect, useRef, useState } from "react";
import { desktop } from "../lib/desktop";
import { GAMES_DATA } from "./data/games";
import { decodeConfig } from "../../shared/config-code.js";
export function CommunityBrowser({ onOpen }: { onOpen: (value: any) => void }) {
  const [items, setItems] = useState<any[]>([]),
    [game, setGame] = useState(""),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("newest"),
    [offset, setOffset] = useState(0),
    [more, setMore] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [share, setShare] = useState(""),
    [report, setReport] = useState(""),
    [reason, setReason] = useState("");
  const request = useRef(0);
  async function load(nextOffset = offset) {
    const ticket = ++request.current;
    setBusy(true);
    try {
      let profiles,
        hasMore = false;
      if (sort === "local") {
        const saved = JSON.parse(
          localStorage.getItem("sxq-local-configs") || "[]",
        );
        if (!Array.isArray(saved)) throw Error("Local profiles are damaged.");
        profiles = saved.filter(
          (p) =>
            (!game || p.game === game) &&
            (!search ||
              String(p.name).toLowerCase().includes(search.toLowerCase())),
        );
      } else {
        const r = await desktop("community-request", {
          action: "list",
          game,
          search,
          sort,
          offset: nextOffset,
        });
        profiles = r.profiles;
        hasMore = r.hasMore;
      }
      if (ticket === request.current) {
        setItems(profiles);
        setMore(hasMore);
        setError("");
      }
    } catch (e) {
      if (ticket === request.current) setError(String(e));
    } finally {
      if (ticket === request.current) setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, [game, sort, offset]);
  async function open(id: string) {
    setBusy(true);
    try {
      const r = await desktop("community-request", { action: "get", id });
      onOpen(r.config);
      setError("");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="community-browser">
      <div className="section-heading">
        <div>
          <small>BUILT BY PLAYERS</small>
          <h2>Find your next setup.</h2>
        </div>
        <span>Community</span>
      </div>
      <div className="community-filters">
        <select
          aria-label="Community game"
          value={game}
          onChange={(e) => {
            setGame(e.target.value);
            setOffset(0);
          }}
        >
          <option value="">All games</option>
          {GAMES_DATA.map((g) => (
            <option key={g.id} value={g.id === "r6" ? "siege" : g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Profile order"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setOffset(0);
          }}
        >
          {[
            ["newest", "Newest"],
            ["popular", "Most saved"],
            ["saved", "Saved favourites"],
            ["mine", "My published profiles"],
            ["local", "My local profiles"],
          ].map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <input
          aria-label="Search community"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search profiles…"
        />
        <button
          disabled={busy}
          onClick={() => {
            setOffset(0);
            void load(0);
          }}
        >
          Search
        </button>
      </div>
      <div className="community-open">
        <input
          aria-label="Shared profile link"
          value={share}
          onChange={(e) => setShare(e.target.value)}
          placeholder="Paste a shared profile link or ID"
        />
        <button
          disabled={busy}
          onClick={() => {
            const id = share.trim().split("/").pop() || "";
            if (!/^[0-9a-f-]{36}$/.test(id))
              setError("Paste a valid profile link or ID.");
            else void open(id);
          }}
        >
          Open shared profile
        </button>
      </div>
      <div className="community-grid">
        {items.map((p, i) => (
          <article key={p.id || i}>
            <small>
              {p.game} · {p.author || "Saved on this PC"}
            </small>
            <h3>{p.name}</h3>
            <p>{p.description}</p>
            <span>{p.hardware}</span>
            <footer>
              <button
                disabled={busy}
                onClick={() => {
                  try {
                    if (p.code) onOpen(decodeConfig(p.code));
                    else void open(p.id);
                  } catch (e) {
                    setError(String(e));
                  }
                }}
              >
                Review settings ↗
              </button>
              {p.id && (
                <>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      try {
                        await desktop("community-request", {
                          action: "save",
                          id: p.id,
                          saved: !p.saved,
                        });
                        await load();
                      } catch (e) {
                        setError(String(e));
                      }
                    }}
                  >
                    {p.saved ? "★" : "☆"} {p.favourites}
                  </button>
                  <button
                    onClick={() => {
                      setReport(p.id);
                      setReason("");
                    }}
                  >
                    Report
                  </button>
                  {!!p.mine && (
                    <button
                      onClick={async () => {
                        if (
                          !confirm(
                            "Remove this profile from the public community?",
                          )
                        )
                          return;
                        try {
                          await desktop("community-request", {
                            action: "delete",
                            id: p.id,
                          });
                          await load();
                        } catch (e) {
                          setError(String(e));
                        }
                      }}
                    >
                      Remove
                    </button>
                  )}
                </>
              )}
            </footer>
          </article>
        ))}
      </div>
      {!items.length && !busy && (
        <p>No profiles here yet. Save your setup below to start.</p>
      )}
      {report && (
        <div className="community-report">
          <label>
            What is wrong with this profile?
            <textarea
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button
            disabled={reason.trim().length < 10}
            onClick={async () => {
              try {
                await desktop("community-request", {
                  action: "report",
                  id: report,
                  reason,
                });
                setReport("");
                setError("Report sent to the publisher.");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Send report
          </button>
          <button onClick={() => setReport("")}>Cancel</button>
        </div>
      )}
      <div className="community-pages">
        <button
          disabled={busy || !offset}
          onClick={() => setOffset(Math.max(0, offset - 25))}
        >
          Previous
        </button>
        <span>Page {1 + offset / 25}</span>
        <button disabled={busy || !more} onClick={() => setOffset(offset + 25)}>
          Next
        </button>
        <button disabled={busy} onClick={() => void load()}>
          {busy ? "Loading…" : "Refresh"}
        </button>
      </div>
      {error && <p role="status">{error}</p>}
    </section>
  );
}
