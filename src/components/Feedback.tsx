import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bug,
  Check,
  Copy,
  Lightbulb,
  MessageCircle,
  Send,
  ShieldCheck,
} from "lucide-react";
import { desktop } from "../lib/desktop";
import { usePreferences } from "../lib/preferences";
import { GAMES_DATA } from "./data/games";
import brand from "../../shared/brand.json";

const key = "sxq-feedback-draft";
const categories = [
  { name: "Bug", detail: "Something is not working", icon: Bug },
  { name: "Suggestion", detail: "An idea for improvement", icon: Lightbulb },
  { name: "Other", detail: "A question or general note", icon: MessageCircle },
];

export function Feedback() {
  const prefs = usePreferences();
  const [category, setCategory] = useState("Bug");
  const [game, setGame] = useState("App");
  const [message, setMessage] = useState("");
  const [steps, setSteps] = useState("");
  const [expected, setExpected] = useState("");
  const [review, setReview] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!prefs.rememberFeedbackDraft) {
      try {
        localStorage.removeItem(key);
      } catch {}
      return;
    }
    try {
      const draft = JSON.parse(localStorage.getItem(key) || "null");
      if (!draft) return;
      if (["Bug", "Suggestion", "Other"].includes(draft.category))
        setCategory(draft.category);
      if (["App", ...GAMES_DATA.map((g) => g.name)].includes(draft.game))
        setGame(draft.game);
      setMessage(String(draft.message || "").slice(0, 1400));
      setSteps(String(draft.steps || "").slice(0, 550));
      setExpected(String(draft.expected || "").slice(0, 350));
    } catch {}
  }, [prefs.rememberFeedbackDraft]);

  useEffect(() => {
    if (prefs.rememberFeedbackDraft) {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ category, game, message, steps, expected }),
        );
      } catch {}
    }
  }, [category, game, message, steps, expected, prefs.rememberFeedbackDraft]);

  const reportText = [
    message.trim(),
    category === "Bug" &&
      steps.trim() &&
      `Steps to reproduce:\n${steps.trim()}`,
    category === "Bug" &&
      expected.trim() &&
      `Expected result:\n${expected.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  async function send() {
    if (!consent) return;
    setBusy(true);
    setStatus("");
    try {
      await desktop("feedback-send", {
        category,
        game,
        message: reportText,
      });
      setStatus("Report sent to the support team.");
      setMessage("");
      setSteps("");
      setExpected("");
      setReview(false);
      setConsent(false);
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="feedback-studio">
      <div className="feedback-main">
        {!review ? (
          <>
            <div className="feedback-intro">
              <div>
                <span className="feedback-kicker">
                  FEEDBACK · v{brand.version}
                </span>
                <h3>What should we know?</h3>
                <p>
                  Clear details help us reproduce issues and make useful fixes.
                </p>
              </div>
              <div className="feedback-privacy">
                <ShieldCheck size={16} /> Nothing is attached automatically.
              </div>
            </div>

            <fieldset className="feedback-category-field">
              <legend>What kind of feedback?</legend>
              <div className="feedback-types">
                {categories.map(({ name, detail, icon: Icon }) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={category === name}
                    onClick={() => setCategory(name)}
                  >
                    <Icon size={16} />
                    <span>
                      <strong>{name}</strong>
                      <small>{detail}</small>
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="feedback-context-row">
              <label>
                Related to
                <select
                  aria-label="Report game"
                  value={game}
                  onChange={(event) => setGame(event.target.value)}
                >
                  {["App", ...GAMES_DATA.map((g) => g.name)].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <span className="feedback-context-note">
                This adds context only; no game files are attached.
              </span>
            </div>

            <label className="feedback-field">
              {category === "Bug" ? "What happened?" : "Your message"}
              <textarea
                aria-label="Feedback report"
                placeholder={
                  category === "Bug"
                    ? "Describe the issue. Include the exact error text if you have it."
                    : "Tell us what you think or what you would change."
                }
                maxLength={1400}
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <small className="feedback-field-count">
                {message.length} / 1400
              </small>
            </label>

            {category === "Bug" && (
              <div className="feedback-bug-details">
                <label className="feedback-field">
                  Steps to reproduce <span>Optional</span>
                  <textarea
                    aria-label="Steps to reproduce"
                    rows={2}
                    maxLength={550}
                    value={steps}
                    onChange={(event) => setSteps(event.target.value)}
                    placeholder="1. Open the game page  2. Choose a profile  3. Apply the setting"
                  />
                </label>
                <label className="feedback-field">
                  Expected result <span>Optional</span>
                  <input
                    aria-label="Expected result"
                    maxLength={350}
                    value={expected}
                    onChange={(event) => setExpected(event.target.value)}
                    placeholder="What did you expect to happen?"
                  />
                </label>
              </div>
            )}
          </>
        ) : (
          <div className="feedback-review">
            <button
              className="feedback-back"
              disabled={busy}
              onClick={() => setReview(false)}
            >
              <ArrowLeft size={14} /> Edit report
            </button>
            <span className="feedback-kicker">FINAL CHECK</span>
            <h3>Review before sending</h3>
            <p className="feedback-meta">
              {category} <span /> {game} <span /> Version {brand.version}
            </p>
            <pre>{reportText}</pre>
            <label className="feedback-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>
                Send this text, category, game, and app version to the support
                team’s Discord. No files or login details are included.
              </span>
            </label>
            <button
              disabled={busy || !consent}
              className="feedback-send"
              onClick={send}
            >
              <Send size={15} /> {busy ? "Sending…" : "Send report"}
            </button>
          </div>
        )}

        <footer className="feedback-footer">
          <div className="feedback-draft-state">
            <span className={prefs.rememberFeedbackDraft ? "is-saved" : ""} />
            {prefs.rememberFeedbackDraft
              ? "Draft saved on this PC"
              : "Draft is not saved between visits"}
            <small>{reportText.length} / 2500</small>
          </div>
          <div className="feedback-actions">
            {!review && (
              <button
                className="feedback-send"
                disabled={
                  reportText.trim().length < 10 || reportText.length > 2500
                }
                onClick={() => {
                  setConsent(false);
                  setReview(true);
                }}
              >
                Review report <ArrowUpRight size={14} />
              </button>
            )}
            <button
              className="feedback-copy"
              aria-label="Copy feedback report"
              disabled={!reportText}
              onClick={() =>
                desktop("copy-text", { text: reportText })
                  .then(() => setStatus("Report copied."))
                  .catch((error) => setStatus(String(error)))
              }
            >
              <Copy size={15} />
            </button>
          </div>
        </footer>
        {status && (
          <p role="status" className="feedback-status">
            {status}
          </p>
        )}
        <button
          className="feedback-ticket"
          onClick={() =>
            desktop("open-community-link", { id: "discord" }).catch((error) =>
              setStatus(String(error)),
            )
          }
        >
          Need a reply? Open a Discord ticket <ArrowUpRight size={13} />
        </button>
      </div>
    </div>
  );
}
