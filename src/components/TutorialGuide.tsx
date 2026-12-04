import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type TutorialStep = {
  title: string;
  intro: string;
  actions: string[];
  note: string;
};

const steps: TutorialStep[] = [
  {
    title: "Find the game you want",
    intro:
      "The library is a directory of controls, not an automatic optimizer. Opening a game page does not change its settings.",
    actions: [
      "Search by game name, pin favourites, or sort the library to find a title quickly.",
      "Use Grid or List view to choose how the game cards are arranged.",
      "Select Configure Optimizer to open that game's controls. All optional changes start off.",
    ],
    note: "You can change the library's accent, surface style, width, and layout in Settings. Directory and Game rail are alternate ways to browse the same games.",
  },
  {
    title: "Connect the correct game profile",
    intro:
      "File-based controls need the exact configuration used by the game installation you play. Use Locate Config or Choose file when asked.",
    actions: [
      "Close the game before selecting or editing its configuration; games may rewrite settings when they exit.",
      "CoD24/25 supports matching s.1.0.cod24/25 text profiles, including split .txt0 and .txt1 files. CoD23 .cst files are not supported.",
      "Other examples: Siege uses GameSettings.ini, Minecraft Java uses options.txt, Rust uses client.cfg, and War Thunder uses config.blk.",
    ],
    note: "If more than one profile is found, select the one belonging to the installation you use. The active path is shown in the profile strip.",
  },
  {
    title: "Understand unavailable controls",
    intro:
      "A disabled setting or profile means the selected file does not contain the exact supported fields, or another active change owns them.",
    actions: [
      "Read the reason shown under the disabled control and check the profile strip at the top of the page.",
      "Some games must create their settings first: change and save an option in game, exit, then reload the profile.",
      "Do not add guessed keys yourself. Unsupported or ambiguous fields stay disabled to protect the rest of the file.",
    ],
    note: "Restore an overlapping profile before switching to an alternative. Unavailable does not mean the control is broken; it can mean this game version does not expose that field.",
  },
  {
    title: "Apply one change and compare",
    intro:
      "Make one change at a time so its effect and any trade-off are clear.",
    actions: [
      "Open the control's explanation and review the current value, proposed value, and trade-off.",
      "Apply or enable one change, then wait for the operation result and verification message.",
      "Restart the game when required and compare the same scene under similar conditions.",
    ],
    note: "If the popup says No change needed, the requested value already matches. The setting remains off and no backup or new tweak is created.",
  },
  {
    title: "Restore safely",
    intro:
      "Applied changes keep their original values so you can undo them later.",
    actions: [
      "Turn an enabled setting off to restore its saved original value.",
      "If the game or another tool changed an owned value afterward, the app blocks restore rather than overwrite that newer change.",
      "For an interrupted operation, use its Recover action or open Backups and review the saved file before retrying.",
    ],
    note: "A failed operation can leave a recovery record. Read the full result before trying again; do not delete its backup.",
  },
  {
    title: "Make the library yours",
    intro:
      "Settings changes the library interface without changing the individual game dashboards.",
    actions: [
      "Choose an accent and full background theme, or create a custom solid colour or gradient.",
      "Surface style, texture, content width, card corners, and font each change a different part of the library's appearance.",
      "In Layout, try Directory for compact rows or Game rail for a horizontal browsing strip. Grid/List remains available too.",
    ],
    note: "Appearance preferences save on this Windows account. Restore default appearance is available at the bottom of Appearance and Layout.",
  },
  {
    title: "Get help or share settings",
    intro:
      "Feedback and configuration sharing are designed to let you review what leaves the app first.",
    actions: [
      "For a bug, include the exact error and the steps that caused it. Review the report before choosing to send it.",
      "Feedback sends only the text, category, selected game, and app version after consent. It does not attach files or login details.",
      "Configuration codes are portable, not encrypted. Review imported settings before applying and only share codes with people you trust.",
    ],
    note: "Never include passwords, access tokens, private file paths, or account details in a report or shared code.",
  },
];

export function TutorialGuide() {
  const [step, setStep] = useState(0);
  const current = steps[step];

  return (
    <section className="tutorial-guide" aria-label="Getting started tutorial">
      <nav className="tutorial-steps" aria-label="Tutorial steps">
        {steps.map((item, index) => (
          <button
            key={item.title}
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
          <span>WORKFLOW · STEP {String(step + 1).padStart(2, "0")}</span>
          <span>{String(steps.length).padStart(2, "0")} STEPS</span>
        </div>
        <AnimatePresence mode="wait">
          <motion.article
            key={current.title}
            className="tutorial-page tutorial-text-page"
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
