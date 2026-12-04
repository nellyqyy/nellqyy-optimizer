const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
function checkDesktop(root = path.resolve(__dirname, "..")) {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(?:js|cjs|mjs)$/.test(entry.name)) files.push(p);
    }
  }
  for (const dir of ["electron", "shared", "scripts", "server"])
    walk(path.join(root, dir));
  for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", file], {
      encoding: "utf8",
    });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw Error(
        `Desktop syntax check failed: ${path.relative(root, file)}\n${result.stderr || result.stdout}`,
      );
  }
  const regression = spawnSync(
    process.execPath,
    [
      "--test",
      path.join(root, "tests/preload.test.js"),
      path.join(root, "tests/startup.test.js"),
    ],
    { encoding: "utf8" },
  );
  if (regression.error) throw regression.error;
  if (regression.status !== 0)
    throw Error(
      "Desktop bridge check failed.\n" + regression.stdout + regression.stderr,
    );
  console.log(
    `Desktop verified: ${files.length} JavaScript files and preload/startup checks.`,
  );
}
module.exports = { checkDesktop };
if (require.main === module) {
  try {
    checkDesktop();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
