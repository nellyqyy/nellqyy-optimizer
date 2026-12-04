const { chromium } = require(
  process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
    ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + "/playwright"
    : "playwright",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const { DEFAULT_SETTINGS, normalizeSettings } =
    await import("../shared/preferences.js");
  const profiles = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../shared/game-scripts.json")),
  );
  const fields = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../shared/game-tweaks.json")),
  );
  const { callbackPage } = await import("../electron/callbackPage.js");
  const server = require("node:http").createServer((req, res) => {
    if (req.url.startsWith("/callback")) {
      res.setHeader("Content-Type", "text/html");
      res.end(callbackPage("qa"));
      return;
    }
    const p = path.join(
      __dirname,
      "../dist",
      req.url === "/" ? "index.html" : req.url,
    );
    try {
      res.setHeader(
        "Content-Type",
        p.endsWith(".js")
          ? "text/javascript"
          : p.endsWith(".css")
            ? "text/css"
            : p.endsWith(".png")
              ? "image/png"
              : p.endsWith(".jpg")
                ? "image/jpeg"
                : p.endsWith(".webp")
                  ? "image/webp"
                  : "text/html",
      );
      res.end(fs.readFileSync(p));
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((r) => server.listen(3000, "127.0.0.1", r));
  server.unref();
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.QA_BROWSER,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ({ defaults, profiles, fields }) => {
      window.calls = [];
      window.applied = {};
      let prefs = {
        ...defaults,
        skipGameIntro: true,
        ...JSON.parse(localStorage.getItem("qa-settings") || "{}"),
      };
      window.nellqyy = {
        on: () => () => {},
        invoke: async (c, p) => {
          window.calls.push({ c, p });
          if (c === "auth-restore")
            return {
              user: localStorage.getItem("qa-logout")
                ? null
                : { id: "1", username: "Release tester", avatar: "" },
            };
          if (c === "auth-logout") {
            localStorage.setItem("qa-logout", "true");
            return {};
          }
          if (c === "settings-get")
            return {
              settings: prefs,
              version: "1.2.8",
              startupAvailable: true,
            };
          if (c === "settings-set") {
            if (window.failSave) throw Error("Could not save preferences");
            prefs = { ...prefs, ...p };
            if (!prefs.minimizeToTray) prefs.startInTray = false;
            localStorage.setItem("qa-settings", JSON.stringify(prefs));
            return prefs;
          }
          if (c === "presence-status" || c === "presence-reconnect")
            return { status: "Connected", detail: "Optimizing systems" };
          if (c === "update-status" || c === "update-check")
            return { state: "current", message: "You are up to date." };
          if (c === "game-config-read" || c === "game-config-select")
            return {
              file: "C:\\games\\" + p.game + "\\profile.txt",
              hash: "h",
              items: fields
                .filter((f) => f.game === p.game)
                .map((f) => ({
                  ...f,
                  current: String(f.options?.at(-1)?.value || f.max || 1),
                  available: true,
                  enabled: false,
                })),
            };
          if (c === "game-scripts-read")
            return {
              file: "C:\\games\\" + p.game + "\\profile.txt",
              hash: "h",
              items: profiles
                .filter((f) => f.game === p.game)
                .map((f) => ({
                  ...f,
                  available: true,
                  enabled: !!window.applied[f.id],
                })),
            };
          if (c === "game-script-toggle") {
            window.applied[p.id] = p.enabled;
            return {
              success: true,
              output: p.enabled
                ? "Applied and verified"
                : "Restored and verified",
            };
          }
          if (c === "newgame-repair-state")
            return { target: "C:\\games\\settings", hash: "h", active: false };
          if (c === "apex-file-status")
            return {
              file: "C:\\games\\videoconfig.txt",
              hash: "h",
              owned: false,
            };
          if (c === "game-windows-status" || c === "game-windows-select")
            return {
              file: "C:\\games\\" + p.game + "\\game.exe",
              windows11: true,
              enabled: !!window.applied["gpu-" + p.game],
              recoverable: false,
              alreadyHigh: false,
            };
          if (c === "game-gpu-toggle") {
            window.applied["gpu-" + p.game] = p.enabled;
            return { success: true, output: "GPU preference verified" };
          }
          if (c === "background-apps-read")
            return [
              { pid: 42, started: "1234", name: "chrome", memoryMB: 150 },
            ];
          if (c === "background-apps-close")
            return { success: true, output: "Close requested" };
          if (c === "windows-power-status")
            return {
              active: "balanced",
              label: "Balanced",
              plans: [],
              enabled: false,
              recoverable: false,
              original: "",
            };
          if (c === "feedback-send") return { success: true };
          if (c === "process-status")
            return {
              success: true,
              dbd: { running: false },
              apex: { running: true },
              cod: { running: false },
            };
          return { success: true };
        },
      };
    },
    { defaults: DEFAULT_SETTINGS, profiles, fields },
  );
  const screenshot = async (name) => {
    fs.mkdirSync(path.join(__dirname, "../previews/1.2.8"), {
      recursive: true,
    });
    await page.screenshot({
      path: path.join(__dirname, "../previews/1.2.8/" + name + ".png"),
      animations: "disabled",
    });
  };
  const settings = () =>
    page.getByRole("button", { name: "Settings", exact: true }).click();
  const tab = (name) =>
    page
      .locator(".settings-nav")
      .getByRole("button", { name: new RegExp("^" + name) })
      .click();
  const close = () =>
    page.getByRole("button", { name: "Close settings", exact: true }).click();
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:3000");
  await page.locator("#games-grid").waitFor();
  assert.equal(await page.locator("#games-grid>div").count(), 9);
  await screenshot("library");
  for (const game of ["dbd", "apex", "cod"]) {
    await page.locator("#btn-configure-" + game).click();
    await page.locator(".exp-" + game).waitFor();
    assert.equal(
      await page.locator(".exp-script").count(),
      profiles.filter((p) => p.game === game).length,
    );
    await screenshot(game);
    if (process.env.QA_QUICK) {
      await page.locator(".exp-script").last().scrollIntoViewIfNeeded();
      await screenshot(game + "-more-scripts");
      await page
        .getByRole("navigation", { name: /sections/ })
        .getByRole("button", {
          name:
            game === "dbd"
              ? "Windows tools"
              : game === "apex"
                ? "WINDOWS"
                : "SYSTEM",
          exact: true,
        })
        .click();
      await page.locator(".game-windows-heading").scrollIntoViewIfNeeded();
      await screenshot(game + "-windows-top");
      await page
        .getByRole("button", { name: "Game library", exact: true })
        .click();
      continue;
    }
    await page.locator(".exp-script details summary").first().click();
    assert.equal(
      await page.locator(".exp-script details").first().getAttribute("open"),
      "",
    );
    const sw = page.locator(".exp-script button[role=switch]").first();
    await sw.click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(await sw.getAttribute("aria-checked"), "true");
    await sw.click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(await sw.getAttribute("aria-checked"), "false");
    await page
      .getByRole("navigation", { name: /sections/ })
      .getByRole("button", {
        name:
          game === "dbd" ? "Recovery" : game === "apex" ? "REPAIR" : "SUPPORT",
        exact: true,
      })
      .click();
    assert.equal(
      await page
        .getByRole("button", { name: "Run repair script", exact: true })
        .isDisabled(),
      true,
    );
    await page.locator(".repair-confirm input").check();
    assert.equal(
      await page
        .getByRole("button", { name: "Run repair script", exact: true })
        .isDisabled(),
      false,
    );
    await screenshot(game + "-repair");
    await page
      .getByRole("navigation", { name: /sections/ })
      .getByRole("button", {
        name:
          game === "dbd"
            ? "Windows tools"
            : game === "apex"
              ? "WINDOWS"
              : "SYSTEM",
        exact: true,
      })
      .click();
    await page.locator(".game-windows").waitFor();
    const gpuSwitch = page.locator(".game-windows button[role=switch]");
    await gpuSwitch.click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(await gpuSwitch.getAttribute("aria-checked"), "true");
    await gpuSwitch.click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(await gpuSwitch.getAttribute("aria-checked"), "false");
    await page
      .getByRole("button", { name: "Review running apps", exact: true })
      .click();
    await page.locator(".background-apps input").check();
    assert.equal(
      await page
        .getByRole("button", { name: "Close selected windows", exact: true })
        .isDisabled(),
      true,
    );
    await page.locator(".background-confirm input").check();
    await screenshot(game + "-windows");
    await page
      .getByRole("button", { name: "Close selected windows", exact: true })
      .click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(
      await page.locator(".background-apps input").isChecked(),
      false,
    );
    if (game === "cod")
      assert.equal(
        await page
          .getByRole("button", { name: "Review in Windows" })
          .isDisabled(),
        true,
      );
    await page
      .getByRole("button", { name: "Game library", exact: true })
      .click();
  }
  if (process.env.QA_QUICK) {
    assert.deepEqual(errors, []);
    console.log(
      "PASS: final profile counts and Windows pages rendered for all three games.",
    );
    await browser.close();
    server.close();
    return;
  }
  await settings();
  await page
    .getByRole("button", { name: "Cobalt full colour", exact: true })
    .click();
  await page.getByLabel("Surface style").selectOption("outline");
  await page.getByLabel("Background texture").selectOption("grid");
  await screenshot("settings-appearance");
  await tab("Layout");
  await page
    .getByRole("button", { name: "Dashboard layout", exact: true })
    .click();
  await close();
  await screenshot("library-dashboard");
  await settings();
  await tab("Layout");
  await page
    .getByRole("button", { name: "Gallery layout", exact: true })
    .click();
  await close();
  await screenshot("library-gallery");
  await page.reload();
  await page.locator("#games-grid").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.menuLayout),
    "gallery",
  );
  await settings();
  await page.getByLabel("Find a setting").fill("draft");
  await page
    .getByRole("switch", { name: "Keep feedback drafts", exact: true })
    .click();
  await page.getByLabel("Find a setting").fill("");
  await tab("Privacy");
  await screenshot("settings-privacy");
  await close();
  await page.getByRole("button", { name: "Feedback", exact: true }).click();
  await page
    .getByLabel("Feedback report", { exact: true })
    .fill("The selected profile resets after reopening the editor.");
  await page
    .getByLabel("Steps to reproduce")
    .fill("Open game, select profile, return to the editor.");
  await page
    .getByRole("button", { name: "Review report →", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("button", { name: "Send report", exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(
    await page.evaluate(() =>
      window.calls.some((x) => x.c === "feedback-send"),
    ),
    false,
  );
  await screenshot("feedback-review");
  await page.locator(".feedback-consent input").check();
  await page.getByRole("button", { name: "Send report", exact: true }).click();
  assert.equal(
    await page.evaluate(
      () => window.calls.filter((x) => x.c === "feedback-send").length,
    ),
    1,
  );
  await page
    .getByRole("button", { name: "Close workspace tool", exact: true })
    .click();
  await page.getByRole("button", { name: "Our links", exact: true }).click();
  await screenshot("links");
  await page.getByRole("button", { name: "Close links", exact: true }).click();
  await page.locator("#dashboard-changelog-btn").click();
  await screenshot("changelog");
  assert.equal(
    await page
      .locator(".release-scroll")
      .evaluate((el) => getComputedStyle(el).overflowY),
    "auto",
  );
  await page.getByLabel("Search release notes").fill("no-such-release");
  await page.locator(".journal-empty").waitFor();
  await page.getByLabel("Search release notes").fill("");
  await page.getByLabel("Changelog release").selectOption("0.10.0");
  assert.match(
    await page.locator(".journal-intro h3").textContent(),
    /library that feels/,
  );
  await page.getByRole("button", { name: "Close changelogs" }).click();
  await page.setViewportSize({ width: 900, height: 650 });
  await settings();
  await tab("Appearance");
  await screenshot("settings-small");
  assert.equal(
    await page
      .locator(".settings-dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await close();
  await page.locator("#dashboard-logout-btn").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page
    .getByRole("button", { name: "Continue with Discord", exact: true })
    .waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await screenshot("login");
  await page
    .getByRole("button", { name: "Privacy notice", exact: true })
    .click();
  await screenshot("privacy-policy");
  await page.keyboard.press("Escape");
  for (const state of ["pending", "success", "error"]) {
    const callback = await browser.newPage({
      viewport: { width: 1100, height: 760 },
    });
    callback.on("pageerror", (e) => errors.push(e.message));
    if (state === "pending") await callback.route("**/complete", () => {});
    else
      await callback.route("**/complete", (route) =>
        route.fulfill({
          status: state === "success" ? 200 : 403,
          contentType: "application/json",
          body: JSON.stringify(
            state === "success"
              ? { success: true }
              : {
                  error:
                    "Your Discord account does not have the required role.",
                },
          ),
        }),
      );
    await callback.goto(
      "http://127.0.0.1:3000/callback#state=qa&access_token=test&token_type=Bearer",
    );
    await callback.waitForFunction(
      (state) => document.body.dataset.state === state,
      state,
    );
    assert.equal(await callback.evaluate(() => location.hash), "");
    await callback.screenshot({
      path: path.join(
        __dirname,
        "../previews/1.2.8/verification-" + state + ".png",
      ),
    });
    await callback.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: nine-game library; three distinct workspaces; preview/apply/restore UI; repair confirmation; appearance persistence; dashboard/gallery; settings search; opt-in feedback review/send mock; links; release scrolling/search; 900px settings; login/privacy; OAuth pending/success/error.",
  );
  await browser.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
