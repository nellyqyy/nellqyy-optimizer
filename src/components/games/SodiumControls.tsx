import { useEffect, useState } from "react";
import { Check, Box, ExternalLink } from "lucide-react";
import { desktop, runOperation } from "../../lib/desktop";
export function SodiumControls({ profile }: { profile: string }) {
  const [data, setData] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function read() {
    try {
      setData(await desktop("sodium-read"));
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    let live = true;
    desktop("sodium-read")
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    return () => {
      live = false;
    };
  }, [profile]);
  async function toggle(item: any) {
    setBusy(true);
    setError("");
    try {
      const r = await runOperation(
        (item.enabled || item.recoverable ? "Restore " : "Apply ") + item.title,
        "sodium-toggle",
        {
          id: item.id,
          enabled: !(item.enabled || item.recoverable),
          profile: data.profile,
          expectedHash: data.hash,
        },
      );
      if (!r.success) setError(r.error);
      await read();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="sodium-section">
      <div className="mc-section-heading">
        <Box />
        <div>
          <h2>Sodium renderer</h2>
          <p>Four real renderer controls for the selected Java instance.</p>
        </div>
        <button disabled={busy} onClick={read}>
          Rescan
        </button>
      </div>
      <p className="native-help">
        Sodium often enables these already. “Already on” describes the mod’s
        value; the optimizer switch stays off until it makes a change. No mod is
        installed automatically.
      </p>
      {(error || data?.error) && (
        <p className="native-notice" role="alert">
          {error || data.error}
        </p>
      )}
      <div className="mc-options-grid">
        {data?.items?.map((item: any) => (
          <article className="sodium-tile" key={item.id}>
            <small>SODIUM · PERFORMANCE</small>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <details>
              <summary>Compatibility</summary>
              <p>{item.tradeoff}</p>
              <code>performance.{item.key}</code>
            </details>
            <div>
              <span>
                {item.available
                  ? item.current
                    ? "Already on in Sodium"
                    : "Currently off in Sodium"
                  : "Not available"}
              </span>
              <button
                className="native-toggle"
                role="switch"
                aria-label={item.title}
                aria-checked={item.enabled}
                disabled={busy || !item.available}
                onClick={() => toggle(item)}
              >
                <span>{item.enabled && <Check size={12} />}</span>
                {item.recoverable
                  ? "Recover"
                  : item.enabled
                    ? "Restore"
                    : "Enable"}
              </button>
            </div>
            {!item.available && (
              <p className="control-warning">{item.reason}</p>
            )}
          </article>
        ))}
      </div>
      <button
        className="creator-link"
        onClick={() =>
          desktop("open-resource", { id: "iris" }).catch((e) =>
            setError(String(e)),
          )
        }
      >
        Iris + Sodium creator downloads <ExternalLink size={13} />
      </button>
    </section>
  );
}
