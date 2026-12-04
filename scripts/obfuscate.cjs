// Post-build obfuscation for Nellqyy's Optimizer.
// Hardens the shipped renderer bundle and the Electron runtime so the
// packaged app.asar is impractical to read or reuse.
const fs = require("node:fs");
const path = require("node:path");
const JO = require("javascript-obfuscator");

const RENDERER = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.6,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.25,
  stringArray: true,
  stringArrayThreshold: 0.8,
  stringArrayEncoding: ["base64"],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersType: "function",
  splitStrings: true,
  splitStringsChunkLength: 8,
  identifierNamesGenerator: "mangled-shuffled",
  numbersToExpressions: true,
  simplify: true,
  transformObjectKeys: true,
  selfDefending: false,
  disableConsoleOutput: false,
};

// Backend: conservative. No control-flow flattening (perf + native API risk),
// no object-key transforms (IPC channel maps must stay intact), no splitStrings.
const BACKEND = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  stringArray: true,
  stringArrayThreshold: 0.75,
  stringArrayEncoding: ["base64"],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersType: "variable",
  splitStrings: false,
  identifierNamesGenerator: "mangled",
  numbersToExpressions: false,
  simplify: true,
  transformObjectKeys: false,
  selfDefending: false,
  target: "node",
};

function obfuscateFile(file, opts) {
  const code = fs.readFileSync(file, "utf8");
  const out = JO.obfuscate(code, opts).getObfuscatedCode();
  fs.writeFileSync(file, out);
  return out.length;
}

// The bundled obfuscator parser predates the `with { type: "json" }` import
// attribute that esbuild emits. Strip it before obfuscating, then restore it
// (both quote styles) so Node's JSON module loader still accepts the import.
const JSON_ATTR = /(from\s*(["'])[^"']+\.json\2)\s*(?:with|assert)\s*\{\s*type\s*:\s*(["'])json\3\s*\}/g;
function countJsonImports(code) {
  return (code.match(/from\s*["'][^"']+\.json["']/g) || []).length;
}
function obfuscateModuleFile(file, opts) {
  const original = fs.readFileSync(file, "utf8");
  const expected = countJsonImports(original);
  const stripped = original.replace(JSON_ATTR, "$1");
  let out = JO.obfuscate(stripped, opts).getObfuscatedCode();
  // Re-attach the attribute to every .json import that lost it.
  out = out.replace(
    /(from\s*(["'])[^"']+\.json\2)(?!\s*(?:with|assert))/g,
    '$1 with{type:"json"}',
  );
  const got = (out.match(/\.json["']\s*with\{type:"json"\}/g) || []).length;
  if (got !== expected) {
    throw new Error(
      `${path.basename(file)}: json attribute restore mismatch (expected ${expected}, got ${got})`,
    );
  }
  fs.writeFileSync(file, out);
}

function obfuscateRenderer(root = path.resolve(__dirname, "..")) {
  const dir = path.join(root, "dist", "assets");
  if (!fs.existsSync(dir)) throw new Error("dist/assets not found; run vite build first.");
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith(".js")) { obfuscateFile(path.join(dir, f), RENDERER); n++; }
  }
  console.log(`Obfuscated ${n} renderer bundle(s).`);
}

function obfuscateBackend(root = path.resolve(__dirname, "..")) {
  const dir = path.join(root, "build-runtime", "electron");
  if (!fs.existsSync(dir)) throw new Error("build-runtime/electron not found; run prepareRuntime first.");
  let n = 0,
    skipped = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(?:js|cjs)$/.test(e.name)) {
        const isModule = e.name.endsWith(".js"); // build-runtime .js are ESM
        try {
          if (isModule) obfuscateModuleFile(p, BACKEND);
          else obfuscateFile(p, BACKEND);
          n++;
        } catch (err) {
          // Leave this file esbuild-minified rather than risk breaking it.
          skipped.push(path.relative(dir, p) + " (" + err.message + ")");
        }
      }
    }
  })(dir);
  console.log(`Obfuscated ${n} backend file(s).`);
  if (skipped.length)
    console.log("Left minified (not obfuscated):\n  " + skipped.join("\n  "));
}

module.exports = { obfuscateRenderer, obfuscateBackend };
if (require.main === module) {
  const which = process.argv[2];
  if (which === "renderer") obfuscateRenderer();
  else if (which === "backend") obfuscateBackend();
  else { obfuscateRenderer(); obfuscateBackend(); }
}
