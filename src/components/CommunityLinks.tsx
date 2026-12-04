import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, MessageCircle, Music2, X, Copy } from "lucide-react";
import links from "../../shared/community-links.json";
import { desktop } from "../lib/desktop";
export function CommunityLinks({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [status, setStatus] = useState("");
  useEffect(() => {
    if (open) {
      ref.current?.showModal();
      setStatus("");
    } else ref.current?.close();
  }, [open]);
  const visit = (id: string) =>
    desktop("open-community-link", { id })
      .then(() => setStatus("Opened in your browser."))
      .catch((e) => setStatus(String(e)));
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="app-dialog community-dialog"
      aria-labelledby="community-title"
    >
      <header className="dialog-header">
        <div>
          <p className="eyebrow">SILENT × QXCK</p>
          <h2 id="community-title">Find us here.</h2>
        </div>
        <button autoFocus aria-label="Close links" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="community-body">
        <article className="community-feature">
          <MessageCircle size={36} />
          <div>
            <small>THE COMMUNITY</small>
            <h3>
              Updates. Support.
              <br />
              Your next setup.
            </h3>
            <p>
              Join our Discord for release news, tester updates and help from
              the team.
            </p>
            {links.some((l) => l.id === "discord" && l.url) ? (
              <button onClick={() => visit("discord")}>
                Join Discord <ArrowUpRight size={16} />
              </button>
            ) : (
              <p>No community link configured.</p>
            )}
          </div>
        </article>
        <div className="community-socials">
          {links
            .filter((l) => l.id !== "discord" && l.url)
            .map((l) => (
              <article key={l.id}>
                <Music2 size={19} />
                <small>{l.label}</small>
                <h3>{l.title}</h3>
                <button onClick={() => visit(l.id)}>
                  Watch on TikTok <ArrowUpRight size={14} />
                </button>
              </article>
            ))}
        </div>
        <div className="community-addresses">
          {links
            .filter((l) => l.url)
            .map((l) => (
              <div key={l.id}>
                <span>{l.display}</span>
                <button
                  aria-label={"Copy " + l.title + " link"}
                  onClick={() =>
                    desktop("copy-text", { text: l.url })
                      .then(() => setStatus("Link copied."))
                      .catch((e) => setStatus(String(e)))
                  }
                >
                  <Copy size={13} />
                </button>
              </div>
            ))}
        </div>
        <p role="status">
          {status || "External links open in your default browser."}
        </p>
      </div>
    </dialog>
  );
}
