import { useEffect, useState } from "react";
import { desktop } from "./desktop";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  themeStyle,
} from "../../shared/preferences.js";
export const UI_DEFAULTS = DEFAULT_SETTINGS;
let current: any = { ...UI_DEFAULTS };
export function applyPreferences(value: any) {
  current = normalizeSettings(value);
  if (!current.rememberFeedbackDraft)
    try {
      localStorage.removeItem("sxq-feedback-draft");
    } catch {}
  const root = document.documentElement;
  root.dataset.reducedMotion = String(current.reducedMotion);
  root.dataset.compact = String(current.compactCards);
  root.dataset.menuTheme = current.menuTheme;
  root.dataset.menuLayout = current.menuLayout;
  root.dataset.fullTheme = current.fullTheme;
  root.dataset.backgroundEnabled = String(current.backgroundEnabled);
  for (const key of [
    "studioNotes",
    "studioArt",
    "studioShowArgs",
    "studioNewFirst",
    "studioSticky",
    "studioStrongFocus",
    "studioLargeLabels",
    "studioDenseApps",
    "studioShowShortcuts",
    "studioShowSceneText",
    "menuDesign",
    "menuTexture",
    "menuWidth",
    "cardCorners",
    "showGameDescriptions",
  ])
    root.dataset[key] = String(current[key]);
  root.dataset.showWelcome = String(current.showWelcome);
  for (const [name, value] of Object.entries(themeStyle(current)))
    root.style.setProperty(name, value);
  window.dispatchEvent(new CustomEvent("sxq-preferences", { detail: current }));
}
export function usePreferences() {
  const [value, setValue] = useState(current);
  useEffect(() => {
    const listener = (e: any) => setValue(e.detail);
    window.addEventListener("sxq-preferences", listener);
    desktop("settings-get")
      .then((r) => {
        if (r.settings) applyPreferences(r.settings);
      })
      .catch(() => {});
    return () => window.removeEventListener("sxq-preferences", listener);
  }, []);
  return value;
}
export function getPreferences() {
  return current;
}
