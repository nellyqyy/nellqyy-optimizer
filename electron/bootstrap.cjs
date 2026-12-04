// Load this small CommonJS entry first so import/initialization failures get a visible error.
const { app, dialog } = require("electron");
const {
  configureUserData,
  createStartupReporter,
} = require("./core/startup.cjs");
const reporter = createStartupReporter({ app, dialog });
process.on("uncaughtException", (error) =>
  reporter.fatal(error, "desktop runtime"),
);
process.on("unhandledRejection", (error) =>
  reporter.fatal(error, "desktop initialization"),
);
try {
  const smokeIndex = process.argv.indexOf("--startup-smoke-dir");
  const smokeDir = smokeIndex >= 0 ? process.argv[smokeIndex + 1] : undefined;
  if (
    smokeIndex >= 0 &&
    (!smokeDir || !require("node:path").isAbsolute(smokeDir))
  )
    throw Error("Invalid startup smoke-test directory.");
  configureUserData(app, smokeDir);
  reporter.log(
    "Starting optimizer " +
      app.getVersion() +
      "; " +
      process.platform +
      "; Electron " +
      process.versions.electron,
  );
  import("./main.js")
    .then((module) => module.startDesktop({ ...reporter, smokeDir }))
    .catch((error) => reporter.fatal(error));
} catch (error) {
  reporter.fatal(error, "data-folder initialization");
}
