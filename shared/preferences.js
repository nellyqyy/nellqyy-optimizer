import appearance from "./appearance.json" with { type: "json" };
export const APPEARANCE_DEFAULTS = {
  studioNotes: true,
  studioArt: true,
  studioShowArgs: true,
  studioNewFirst: false,
  studioSticky: false,
  studioStrongFocus: true,
  studioLargeLabels: false,
  studioDenseApps: false,
  studioShowShortcuts: true,
  studioShowSceneText: true,
  backgroundEnabled: false,
  backgroundAnimate: true,
  backgroundDim: 65,
  backgroundBlur: 0,
  backgroundFit: "cover",
  backgroundPosition: "center",
  menuDesign: "soft",
  menuTexture: "none",
  menuWidth: "wide",
  cardCorners: "rounded",
  showGameDescriptions: true,
  menuTheme: "cyan",
  menuLayout: "classic",
  fullTheme: "original",
  customMode: "gradient",
  customColor: "#18243c",
  customColorEnd: "#241432",
  gradientAngle: 135,
  menuFont: "default",
  showWelcome: true,
  showQuickAccess: true,
  reducedMotion: false,
  compactCards: false,
};
export const DEFAULT_SETTINGS = {
  autoLogin: true,
  startup: false,
  minimizeToTray: false,
  startInTray: false,
  richPresence: true,
  skipGameIntro: false,
  rememberView: true,
  rememberLastGame: true,
  showSessionTimer: true,
  confirmLogout: true,
  confirmChanges: false,
  autoCheckUpdates: true,
  autoDownloadUpdates: true,
  enableShortcuts: true,
  hideAccountName: false,
  rememberFeedbackDraft: false,
  ...APPEARANCE_DEFAULTS,
};
export function validPreference(key, value) {
  if (!Object.hasOwn(DEFAULT_SETTINGS, key)) return false;
  if (key === "backgroundDim")
    return Number.isInteger(value) && value >= 0 && value <= 90;
  if (key === "backgroundBlur")
    return Number.isInteger(value) && value >= 0 && value <= 20;
  const choices = {
    backgroundFit: ["cover", "contain"],
    backgroundPosition: ["center", "top", "bottom", "left", "right"],
    menuDesign: ["soft", "flat", "outline", "glass"],
    menuTexture: ["none", "grid", "dots", "lines"],
    menuWidth: ["wide", "balanced", "narrow"],
    cardCorners: ["rounded", "square"],
  };
  if (choices[key]) return choices[key].includes(value);
  const enums = {
    menuTheme: appearance.themes,
    menuLayout: appearance.layouts,
    menuFont: appearance.fonts,
    fullTheme: [...appearance.backgrounds, { id: "custom" }],
  };
  if (enums[key]) return enums[key].some((i) => i.id === value);
  if (key === "customMode") return ["solid", "gradient"].includes(value);
  if (key === "customColor" || key === "customColorEnd")
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  if (key === "gradientAngle")
    return Number.isInteger(value) && value >= 0 && value <= 360;
  return typeof value === "boolean";
}
export function normalizeSettings(value) {
  const result = { ...DEFAULT_SETTINGS };
  if (
    typeof value?.minimizeToTray !== "boolean" &&
    typeof value?.minimizeToTaskbar === "boolean"
  )
    result.minimizeToTray = value.minimizeToTaskbar;
  for (const key of Object.keys(result))
    if (validPreference(key, value?.[key])) result[key] = value[key];
  if (!result.minimizeToTray) result.startInTray = false;
  return result;
}
export function themeStyle(prefs) {
  const p = normalizeSettings(prefs),
    base =
      appearance.backgrounds.find((t) => t.id === p.fullTheme) ||
      appearance.backgrounds[0];
  const start = p.fullTheme === "custom" ? p.customColor : base.from;
  const end =
    p.fullTheme === "custom"
      ? p.customMode === "solid"
        ? start
        : p.customColorEnd
      : base.to;
  const angle = p.fullTheme === "custom" ? p.gradientAngle : base.angle;
  return {
    "--library-background": `linear-gradient(${angle}deg, ${start}, ${end})`,
    "--library-base": start,
    "--library-end": end,
    "--library-font": appearance.fonts.find((f) => f.id === p.menuFont).family,
    "--menu-accent": appearance.themes.find((t) => t.id === p.menuTheme).color,
  };
}
