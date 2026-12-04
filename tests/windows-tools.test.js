import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import catalog from "../shared/windows-tools.json" with { type: "json" };
globalThis.windowsMock = { opened: [], scripts: [] };
const hook = registerHooks({
  resolve(s, c, next) {
    let source;
    if (s === "electron")
      source =
        "export const shell={openExternal:async uri=>globalThis.windowsMock.opened.push(uri)};";
    if (
      c.parentURL?.endsWith("/windowsTools.js") &&
      s === "./core/powershell.js"
    )
      source = `export const psQuote=s=>"'"+String(s).replace(/'/g,"''")+"'";export const requireSuccess=r=>{if(!r.success)throw Error(r.error);return r.output;};export const runPowerShell=async script=>{globalThis.windowsMock.scripts.push(script);return {success:true,output:'Utility opened'};};`;
    return source
      ? {
          shortCircuit: true,
          url: "data:text/javascript," + encodeURIComponent(source),
        }
      : next(s, c);
  },
});
const { registerWindowsTools, nativeToolScript } =
  await import("../electron/windowsTools.js");
hook.deregister();
test("Windows shortcuts accept only fixed IDs and dispatch Settings versus native utilities", async () => {
  const previous = process.platform;
  Object.defineProperty(process, "platform", { value: "win32" });
  try {
    const handlers = new Map();
    registerWindowsTools({
      handle: (id, fn) => handlers.set(id, fn),
      operation: () => {},
      loadState: () => ({}),
      saveState: () => {},
    });
    const open = (p) => handlers.get("windows-tool-open")(null, p);
    for (const t of catalog) {
      const r = await open({ id: t.id });
      assert.equal(r.success, true);
      if (t.uri) assert.equal(globalThis.windowsMock.opened.at(-1), t.uri);
      else {
        const script = globalThis.windowsMock.scripts.at(-1);
        assert.ok(script.includes("System32\\" + t.exe));
        assert.match(script, /Start-Process/);
      }
    }
    const count = globalThis.windowsMock.scripts.length;
    await assert.rejects(
      open({ id: "powershell.exe -Command bad" }),
      /Unknown/,
    );
    await assert.rejects(open({ id: "https://example.com" }), /Unknown/);
    assert.equal(globalThis.windowsMock.scripts.length, count);
    assert.throws(() => nativeToolScript("graphics"), /Unknown/);
  } finally {
    Object.defineProperty(process, "platform", { value: previous });
  }
});
