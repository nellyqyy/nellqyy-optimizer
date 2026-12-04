const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
function smokeElectron(packagedExecutable) {
  const root = path.resolve(__dirname, "..");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "silent-qxck-startup-"));
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.ELECTRON_RUN_AS_NODE;
  let success = false;
  try {
    const executable = packagedExecutable || require("electron");
    const result = spawnSync(
      executable,
      [...(packagedExecutable ? [] : [root]), "--startup-smoke-dir", temp],
      { cwd: root, env, encoding: "utf8", timeout: 30000, windowsHide: false },
    );
    let report;
    try {
      report = JSON.parse(
        fs.readFileSync(path.join(temp, "smoke-result.json"), "utf8"),
      );
    } catch {}
    if (
      result.error ||
      result.status !== 0 ||
      !report?.bridge ||
      !report?.rendered ||
      report.version !== require("../package.json").version
    )
      throw Error(
        "Electron startup test failed. " +
          (result.error?.message ||
            "The app did not complete initialization.") +
          "\nLocal diagnostic folder: " +
          temp +
          "\n" +
          (result.stderr || result.stdout || ""),
      );
    success = true;
    console.log(
      "Electron startup passed: real main process, preload bridge, settings IPC and rendered interface.",
    );
  } finally {
    if (success) fs.rmSync(temp, { recursive: true, force: true });
  }
}
module.exports = { smokeElectron };
if (require.main === module) {
  try {
    smokeElectron();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
