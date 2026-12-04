import { useEffect, useRef, useState } from "react";
import { X, Search, ArrowUpRight } from "lucide-react";
import releases from "../../shared/changelog.json";
import brand from "../../shared/brand.json";
export function Changelog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    body = useRef<HTMLDivElement>(null),
    [selected, setSelected] = useState(releases[0].version),
    [query, setQuery] = useState("");
  useEffect(() => {
    if (open) {
      setSelected(releases[0].version);
      setQuery("");
      ref.current?.showModal();
    } else ref.current?.close();
  }, [open]);
  const found = releases.filter((r) =>
    JSON.stringify(r).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const release = found.find((r) => r.version === selected) || found[0];
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [selected, query]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="changelog-title"
      className="app-dialog release-dialog"
    >
      <header className="dialog-header">
        <div>
          <p className="eyebrow">THE RELEASE JOURNAL</p>
          <h2 id="changelog-title">
            Changelog<span>Installed {brand.version}</span>
          </h2>
        </div>
        <button autoFocus aria-label="Close changelogs" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="release-controls">
        <label>
          <Search size={15} />
          <input
            type="search"
            aria-label="Search release notes"
            placeholder="Search all releases…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Changelog release"
          value={release?.version || ""}
          onChange={(e) => setSelected(e.target.value)}
        >
          {!found.length && <option value="">No matches</option>}
          {found.map((r, i) => (
            <option key={r.version} value={r.version}>
              v{r.version}
              {r.version === releases[0].version ? " · Latest" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="release-scroll" ref={body}>
        {release ? (
          <article>
            <div className="journal-intro">
              <div>
                <span className="release-version">{release.version}</span>
                <span>
                  {release.version === releases[0].version
                    ? "LATEST RELEASE"
                    : "FROM THE ARCHIVE"}
                </span>
              </div>
              <h3>{release.title}</h3>
              {release.summary && <p>{release.summary}</p>}
            </div>
            <div className="journal-changes">
              {(release.sections?.length
                ? release.sections
                : [{ label: "Changes", items: release.items || [] }]
              ).map((group, i) => (
                <section key={group.label}>
                  <header>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <h4>{group.label}</h4>
                  </header>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item}>
                        <ArrowUpRight size={13} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <footer>
              These notes describe bundled changes. Update checks are in
              Settings.
            </footer>
          </article>
        ) : (
          <p className="journal-empty">
            No releases match “{query}”. Try a game or feature name.
          </p>
        )}
      </div>
    </dialog>
  );
}
