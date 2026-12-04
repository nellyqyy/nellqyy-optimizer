import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { GameSelector } from "./components/GameSelector";
import "./index.css";
import "./personalization.css";
import "./major.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig>
      <GameSelector
        discordUser={{
          id: "preview-user",
          username: "Preview Member",
          avatar: "",
        }}
        onLogout={() => {}}
        onSelectGame={() => {}}
      />
    </MotionConfig>
  </StrictMode>,
);
