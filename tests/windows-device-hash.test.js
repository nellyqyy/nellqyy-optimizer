import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { windowsDeviceHash } from "../electron/core/windows-device-hash.js";
const id = "12345678-9abc-def0-1234-56789abcdef0";
const row = (value) =>
  "\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    " +
  value +
  "\r\n";
test("brace-wrapped registry GUIDs resolve to the existing v1 identity", () => {
  for (const original of [id, id.replaceAll("-", "")]) {
    const expected = createHash("sha256")
      .update("silent-qxck:device:v1:" + original)
      .digest("hex");
    for (const value of [
      original,
      "{" + original + "}",
      "{" + original.toUpperCase() + "}",
    ])
      assert.equal(windowsDeviceHash(row(value)), expected);
  }
});
test("absent, malformed, ambiguous and partial identifiers cannot bind", () => {
  for (const output of [
    "",
    row(""),
    row("{" + id),
    row(id + "}"),
    row(id + "extra"),
    row("-".repeat(36)),
    row(id) + row(id),
    row(id).replace("REG_SZ", "REG_BINARY"),
  ])
    assert.throws(() => windowsDeviceHash(output), /could not be read/);
});
