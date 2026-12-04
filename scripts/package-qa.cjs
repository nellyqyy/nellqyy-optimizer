const path = require("node:path"),
  fs = require("node:fs");
const { build, Platform, Arch } = require("electron-builder");
require("./prepare-runtime.cjs").prepareRuntime();
const electronDist = process.env.SQ_QA_ELECTRON_DIST;
build({
  targets: Platform.WINDOWS.createTarget(["dir"], Arch.x64),
  publish: "never",
  config: {
    directories: { output: "release-qa" },
    win: { signAndEditExecutable: false },
    ...(electronDist ? { electronDist: path.resolve(electronDist) } : {}),
  },
})
  .then(() =>
    require("./verify-package.cjs").verifyPackage(
      path.resolve("release-qa/win-unpacked"),
    ),
  )
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
