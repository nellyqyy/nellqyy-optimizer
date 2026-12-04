const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
function configureUserData(app, override) {
  const candidates = ["qxck-optimizer", "QxckOptimizer"].map((name) =>
    path.join(app.getPath("appData"), name),
  );
  const folder =
    override ||
    candidates.find((p) =>
      fs.existsSync(path.join(p, "optimization-backups", "state.json")),
    ) ||
    candidates.find((p) => fs.existsSync(p)) ||
    candidates[0];
  // Electron requires the destination to exist before app.setPath.
  fs.mkdirSync(folder, { recursive: true });
  app.setPath("userData", folder);
  return folder;
}
function redact(value) {
  return String(value)
    .replace(
      /https:\/\/discord\.com\/api\/webhooks\/[^\s"']+/gi,
      "[redacted webhook]",
    )
    .replace(
      /((?:access_token|refresh_token|authorization|client_secret|token)\s*[=:]\s*)[^\s&"']+/gi,
      "$1[redacted]",
    )
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]");
}
function createStartupReporter({
  app,
  dialog,
  stderr = (message) => console.error(message),
}) {
  let reported = false,
    logFile = null;
  function append(message) {
    const line = new Date().toISOString() + " " + redact(message) + "\n";
    const folders = [];
    try {
      folders.push(path.join(app.getPath("userData"), "logs"));
    } catch {}
    folders.push(path.join(os.tmpdir(), "silent-qxck-optimizer"));
    for (const folder of folders)
      try {
        fs.mkdirSync(folder, { recursive: true });
        const file = path.join(folder, "startup.log");
        if (fs.existsSync(file) && fs.statSync(file).size > 512 * 1024)
          fs.renameSync(file, file + ".previous");
        fs.appendFileSync(file, line, "utf8");
        logFile = file;
        return file;
      } catch {}
    stderr(line);
    return null;
  }
  function fatal(error, stage = "startup") {
    if (reported) return;
    reported = true;
    const message = redact(error?.stack || error?.message || error);
    const file = append(stage + ": " + message);
    try {
      dialog.showErrorBox(
        "Silent x Qxck's Optimizer could not start",
        "The app could not finish " +
          stage +
          ".\n\n" +
          redact(error?.message || error) +
          "\n\n" +
          (file
            ? "Details saved to:\n" +
              file +
              "\n\nSend this log or a screenshot of this message for support."
            : "The startup log could not be written. Please send a screenshot of this message."),
      );
    } catch {
      stderr(message);
    }
    // Exit rather than leave an invisible process holding the single-instance lock.
    app.exit(1);
  }
  return {
    log: append,
    fatal,
    get logFile() {
      return logFile;
    },
  };
}
function shouldStartHidden(settings, argv) {
  return (
    argv.includes("--autostart") &&
    settings.startInTray &&
    settings.minimizeToTray
  );
}
module.exports = {
  configureUserData,
  createStartupReporter,
  shouldStartHidden,
  redact,
};
