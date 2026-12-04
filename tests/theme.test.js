import test from "node:test";
import assert from "node:assert/strict";
import {
  themeStyle,
  normalizeSettings,
  APPEARANCE_DEFAULTS,
} from "../shared/preferences.js";
test("theme renderer uses validated colours and distinguishes solid and gradient", () => {
  const p = {
    fullTheme: "custom",
    customColor: "#aabbcc",
    customColorEnd: "#123456",
    gradientAngle: 90,
    customMode: "gradient",
    menuFont: "mono",
  };
  assert.equal(
    themeStyle(p)["--library-background"],
    "linear-gradient(90deg, #aabbcc, #123456)",
  );
  assert.equal(
    themeStyle({ ...p, customMode: "solid" })["--library-background"],
    "linear-gradient(90deg, #aabbcc, #aabbcc)",
  );
  assert.match(themeStyle(p)["--library-font"], /Consolas/);
  const safe = themeStyle({
    ...p,
    customColor: "url(https://bad)",
    menuFont: "bad",
    gradientAngle: NaN,
  });
  assert.doesNotMatch(JSON.stringify(safe), /https|NaN/);
});
test("appearance reset preserves session choices while legacy settings get new defaults", () => {
  const prefs = normalizeSettings({
    autoLogin: false,
    minimizeToTray: true,
    startInTray: true,
    fullTheme: "plum",
    menuLayout: "tiles",
    menuFont: "mono",
  });
  const reset = normalizeSettings({ ...prefs, ...APPEARANCE_DEFAULTS });
  assert.equal(reset.autoLogin, false);
  assert.equal(reset.startInTray, true);
  assert.equal(reset.fullTheme, "original");
  assert.equal(reset.menuFont, "default");
  assert.equal(normalizeSettings({}).confirmLogout, true);
  assert.equal(normalizeSettings({}).startInTray, false);
});
