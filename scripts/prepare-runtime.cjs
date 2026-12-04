const fs = require("node:fs"),
  path = require("node:path"),
  esbuild = require("esbuild");
function prepareRuntime(root = path.resolve(__dirname, "..")) {
  const out = path.join(root, "build-runtime");
  fs.rmSync(out, { recursive: true, force: true });
  function walk(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), {
      withFileTypes: true,
    })) {
      const name = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(name);
      else if (/\.(?:js|cjs)$/.test(name)) {
        const result = esbuild.transformSync(
          fs.readFileSync(path.join(root, name), "utf8"),
          {
            loader: "js",
            platform: "node",
            target: "node22",
            format: name.endsWith(".cjs") ? "cjs" : "esm",
            minify: true,
            sourcemap: false,
            legalComments: "none",
          },
        );
        fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
        fs.writeFileSync(path.join(out, name), result.code);
      }
    }
  }
  walk("electron");
  return out;
}
module.exports = { prepareRuntime };
if (require.main === module) prepareRuntime();
