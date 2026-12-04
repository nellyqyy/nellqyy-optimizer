import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Image, Video } from "lucide-react";

type TutorialStep = {
  title: string;
  intro: string;
  actions: string[];
  note: string;
  slot: string;
  mediaHint: string;
};

const steps: TutorialStep[] = [
  {
    title: "Start with one game",
    intro:
      "The library is a starting point, not an automatic optimizer. Opening a game page only shows its available controls.",
    actions: [
      "Choose a game from the library or use search to find it.",
      "Read the game page before changing anything; controls explain which settings they affect.",
      "New installs start with optimization switches off. Turn on only the changes you want to test.",
    ],
    note: "Opening a page or previewing a setting does not apply a change.",
    slot: "tutorial-01-library",
    mediaHint: "Show the game library and opening a game page",
  },
  {
    title: "Choose the right game profile",
    intro:
      "Some controls read and edit a configuration file. Make sure the selected profile belongs to the game installation you actually use.",
    actions: [
      "Rainbow Six Siege uses a local GameSettings.ini profile. Select the active profile when prompted.",
      "Minecraft Java reads options.txt; Rust reads cfg/client.cfg; War Thunder reads config.blk.",
      "Close the game before editing. A running game may overwrite its config when it exits.",
    ],
    note: "If a profile is missing, use the game's own launcher once and check the selected installation path.",
    slot: "tutorial-02-profiles",
    mediaHint: "Show profile selection and where a game's config is found",
  },
  {
    title: "Review before saving",
    intro:
      "File-based settings are prepared as a draft so you can inspect the values before they reach disk.",
    actions: [
      "Choose a setting and compare the current value with the proposed value.",
      "For Siege, the display and graphics controls preview the pending GameSettings.ini changes.",
      "Select Save changes only after the preview matches what you intended.",
    ],
    note: "A draft or preview alone does not write to your game files.",
    slot: "tutorial-03-preview-save",
    mediaHint: "Show a before-and-after preview, then the Save changes control",
  },
  {
    title: "Apply one change, then test",
    intro:
      "Small, reversible changes are easier to evaluate than enabling a whole list at once.",
    actions: [
      "Read the explanation and leave unrelated toggles off.",
      "Apply one change, then test the same game scene or workload under similar conditions.",
      "Use the operation status and result message to confirm what actually happened.",
    ],
    note: "An FPS cap sets a ceiling; it cannot make a system reach a target it cannot sustain.",
    slot: "tutorial-04-test-change",
    mediaHint: "Show enabling one setting and checking its result",
  },
  {
    title: "Restore or troubleshoot",
    intro:
      "Most applied toggles can be turned off to restore the value the app recorded before the change.",
    actions: [
      "Turn off an applied toggle to request restoration of its saved original value.",
      "Use the game's restore or backup controls for file edits; review conflicts if another tool changed the file afterward.",
      "If an action fails, keep the exact error text and share it through Feedback.",
    ],
    note: "A failed multi-step operation may have completed earlier steps. Check the reported result and backup status.",
    slot: "tutorial-05-restore",
    mediaHint:
      "Show restoring a setting and locating its backup or error detail",
  },
  {
    title: "Use crosshairs and launch tools",
    intro:
      "The helper tools prepare content for you to review or copy; they do not silently install it into a game.",
    actions: [
      "For Valorant, copy a crosshair code and import it in Settings → Crosshair → Import Profile Code.",
      "Launch options are generated or copied for the relevant launcher. Review them before applying them there.",
      "Creator packs open their source pages. Check game version, loader, and creator instructions before installing.",
    ],
    note: "A copied option or opened link is not the same as a setting being installed.",
    slot: "tutorial-06-tools",
    mediaHint: "Show the crosshair importer or launch-options builder",
  },
  {
    title: "Share settings and stay in control",
    intro:
      "Configuration codes make it easier to share supported settings while keeping account data separate.",
    actions: [
      "Create a code from supported applied settings, or paste a code and review it before importing.",
      "Shared codes are portable, not encrypted. Share them only with people you trust.",
      "Use Settings to manage appearance, tray behavior, and update preferences. Restart when an update says it is ready.",
    ],
    note: "Configuration sharing excludes saved Discord login tokens and local backup files.",
    slot: "tutorial-07-share-settings",
    mediaHint: "Show reviewing a shared config and the relevant app settings",
  },
];

export function TutorialGuideWithMedia() {
  const [step, setStep] = useState(0);
  const [mediaState, setMediaState] = useState<
    Record<string, "video" | "image" | "placeholder">
  >({});
  const current = steps[step];
  const mediaBase = `${import.meta.env.BASE_URL}tutorial/${current.slot}`;
  const mediaMode = mediaState[current.slot] || "video";

  return (
    <section className="tutorial-guide" aria-label="Getting started tutorial">
      <nav className="tutorial-steps" aria-label="Tutorial steps">
        {steps.map((item, index) => (
          <button
            key={item.slot}
            type="button"
            aria-current={index === step ? "step" : undefined}
            aria-label={`Step ${index + 1}: ${item.title}`}
            onClick={() => setStep(index)}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            <strong>{item.title}</strong>
          </button>
        ))}
      </nav>

      <div className="tutorial-stage">
        <div className="tutorial-progress-label">
          <span>STEP {String(step + 1).padStart(2, "0")}</span>
          <span>{String(steps.length).padStart(2, "0")} TOTAL</span>
        </div>
        <AnimatePresence mode="wait">
          <motion.article
            key={current.slot}
            className="tutorial-page"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div className="tutorial-copy">
              <h3>{current.title}</h3>
              <p className="tutorial-intro">{current.intro}</p>
              <ol>
                {current.actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ol>
              <aside className="tutorial-note">
                <strong>Keep in mind</strong>
                <p>{current.note}</p>
              </aside>
            </div>

            <div
              className={`tutorial-media-slot ${mediaMode === "placeholder" ? "" : "has-media"}`}
              data-media-slot={current.slot}
              aria-label={`Media placeholder: ${current.mediaHint}`}
            >
              {mediaMode === "video" && (
                <video
                  className="tutorial-media-asset"
                  src={`${mediaBase}.mp4`}
                  poster={`${mediaBase}.png`}
                  controls
                  preload="metadata"
                  playsInline
                  aria-label={current.mediaHint}
                  onError={() =>
                    setMediaState((previous) => ({
                      ...previous,
                      [current.slot]: "image",
                    }))
                  }
                />
              )}
              {mediaMode === "image" && (
                <img
                  className="tutorial-media-asset"
                  src={`${mediaBase}.png`}
                  alt={current.mediaHint}
                  onError={() =>
                    setMediaState((previous) => ({
                      ...previous,
                      [current.slot]: "placeholder",
                    }))
                  }
                />
              )}
              {mediaMode === "placeholder" && (
                <>
                  <div className="tutorial-media-icons" aria-hidden="true">
                    <Image size={20} />
                    <Video size={20} />
                  </div>
                  <strong>Screenshot or video goes here</strong>
                  <p>{current.mediaHint}</p>
                  <small>16:9 MEDIA SLOT · REPLACE WITH YOUR OWN ASSET</small>
                </>
              )}
              <span className="tutorial-media-label">{current.slot}</span>
            </div>
          </motion.article>
        </AnimatePresence>

        <div className="tutorial-navigation">
          <button
            type="button"
            className="ui-button"
            disabled={step === 0}
            onClick={() => setStep((value) => Math.max(0, value - 1))}
          >
            <ChevronLeft size={15} /> Previous
          </button>
          <span>
            {step + 1} / {steps.length}
          </span>
          <button
            type="button"
            className="ui-button"
            disabled={step === steps.length - 1}
            onClick={() =>
              setStep((value) => Math.min(steps.length - 1, value + 1))
            }
          >
            Next step <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}
