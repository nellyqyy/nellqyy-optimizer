import { AuthNotice } from "./components/AuthNotice";
import { MotionConfig } from "motion/react";
import { usePreferences } from "./lib/preferences";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./personalization.css";
import "./major.css";
import "./update150.css";
import "./update172.css";
import "./studio.css";
import { OperationPopup } from "./components/OperationPopup";

function Shell() {
  const prefs = usePreferences();
  return (
    <MotionConfig reducedMotion={prefs.reducedMotion ? "always" : "user"}>
      <App />
      <AuthNotice />
      <OperationPopup />
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);
