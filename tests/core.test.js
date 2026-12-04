import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeFile,
  patchIni,
  iniEntries,
  replaceXmlQuality,
} from "../electron/core/files.js";
import { matchProcesses } from "../electron/core/processes.js";
import { psQuote, registryScript } from "../electron/core/powershell.js";
import catalog from "../shared/optimizations.json" with { type: "json" };

test("INI updates are section aware and preserve controls, hardware and comments", () => {
  const original =
    "; personal config\r\n[DISPLAY_SETTINGS]\r\nVSync = 1 ; previous\r\n[OTHER]\r\nVSync=2\r\n[INPUT]\r\nMouseSensitivity=39\r\n[HARDWARE_INFO]\r\nGPUInfo=123\r\n";
  const out = patchIni(original, [
    { section: "DISPLAY_SETTINGS", key: "VSync", value: "0" },
  ]);
  assert.equal(out, original.replace("VSync = 1", "VSync = 0"));
  assert.equal(iniEntries(out).length, 4);
});
test("INI missing or duplicate keys fail instead of appending guessed keys", () => {
  assert.throws(
    () =>
      patchIni("[DISPLAY]\nFPSLimit=0", [
        { section: "DISPLAY", key: "VSync", value: "0" },
      ]),
    /missing/,
  );
  assert.throws(
    () =>
      patchIni("[DISPLAY]\nVSync=1\nVSync=2", [
        { section: "DISPLAY", key: "VSync", value: "0" },
      ]),
    /duplicated/,
  );
});
test("INI patch preserves UTF-16 LE and UTF-8 BOM encodings", () => {
  for (const input of [
    Buffer.from("[D]\nK=1"),
    Buffer.concat([Buffer.from([239, 187, 191]), Buffer.from("[D]\nK=1")]),
    Buffer.concat([
      Buffer.from([255, 254]),
      Buffer.from("[D]\r\nK=1", "utf16le"),
    ]),
  ]) {
    const d = decodeFile(input);
    assert.deepEqual(d.encode(d.text), input);
    assert.match(
      decodeFile(
        d.encode(patchIni(d.text, [{ section: "D", key: "K", value: "2" }])),
      ).text,
      /K=2/,
    );
  }
});
test("Roblox saved quality supports token and int without corrupting numeric replacement groups", () => {
  for (const type of ["token", "int"])
    assert.equal(
      replaceXmlQuality(`<${type} name="SavedQualityLevel">10</${type}>`, 1),
      `<${type} name="SavedQualityLevel">1</${type}>`,
    );
  assert.throws(() => replaceXmlQuality("<roblox/>", 1), /not found/);
});
test("process detection supports actual executable variants, casing, and multiple games", () => {
  const result = matchProcesses([
    { name: "RainbowSix_DX12.exe", pid: 4 },
    { name: "ROBLOXPLAYERBETA", pid: 5 },
    { name: "NotRainbowSix", pid: 6 },
  ]);
  assert.equal(result.siege.running, true);
  assert.equal(result.roblox.running, true);
  assert.equal(result.valorant.running, false);
  assert.equal(result.siege.processes.length, 1);
  assert.equal(
    matchProcesses([{ name: "RainbowSix_Vulkan", pid: 7 }]).siege.running,
    true,
  );
});
test("catalog defaults never claim an applied optimization or use unsupported script actions", () => {
  assert.equal(new Set(catalog.map((t) => t.id)).size, catalog.length);
  for (const item of catalog) {
    assert.ok(!item.enabled);
    assert.ok(!item.isApplied);
    assert.ok(
      ["registry", "ini", "roblox-quality", "priority", "dns", "logs"].includes(
        item.type,
      ),
    );
  }
});
test("registry scripts quote paths and preserve original registry types for rollback", () => {
  assert.equal(psQuote("C:\\Manny's Files"), "'C:\\Manny''s Files'");
  const script = registryScript(
    catalog[0].entries,
    "C:\\Manny's Files\\backup.json",
  );
  assert.match(script, /GetValueKind/);
  assert.match(script, /Restore-Values \$values; throw \$reason/);
  assert.match(script, /Manny''s Files/);
});
