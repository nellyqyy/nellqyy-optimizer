import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRobloxEditor } from "../electron/core/roblox.js";
test("Roblox editor preserves original bytes and undoes a sequence of edits", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nellqyy-roblox-"));
  let state = {};
  const file = path.join(root, "settings.xml");
  const original = Buffer.concat([
    Buffer.from([255, 254]),
    Buffer.from(
      '<roblox>\r\n<token name="SavedQualityLevel">10</token>\r\n<int name="OtherSetting">5</int>\r\n</roblox>',
      "utf16le",
    ),
  ]);
  fs.writeFileSync(file, original);
  const editor = createRobloxEditor({
    file,
    backupRoot: root,
    loadState: () => structuredClone(state),
    saveState: (s) => {
      state = structuredClone(s);
    },
  });
  try {
    const first = editor.read();
    assert.equal(first.quality, 10);
    assert.equal(first.canRestore, false);
    assert.throws(
      () => editor.save({ quality: 0, expectedHash: first.hash }),
      /1 to 10/,
    );
    assert.throws(
      () => editor.save({ quality: 4, expectedHash: "old" }),
      /changed since/,
    );
    editor.save({ quality: 4, expectedHash: first.hash });
    assert.equal(editor.read().quality, 4);
    assert.equal(editor.read().canRestore, true);
    const backup = state["roblox-editor"].backup;
    assert.deepEqual(fs.readFileSync(backup), original);
    editor.save({ quality: 7, expectedHash: editor.read().hash });
    assert.equal(state["roblox-editor"].backup, backup);
    assert.equal(editor.read().quality, 7);
    editor.restore();
    assert.deepEqual(fs.readFileSync(file), original);
    assert.equal(editor.read().canRestore, false);
    state["roblox-quality"] = { enabled: true };
    assert.throws(
      () => editor.save({ quality: 4, expectedHash: editor.read().hash }),
      /Turn off/,
    );
    state = {};
    editor.save({ quality: 4, expectedHash: editor.read().hash });
    fs.appendFileSync(file, Buffer.from("new setting", "utf16le"));
    assert.throws(() => editor.restore(), /changed after/);
    assert.throws(
      () => editor.save({ quality: 6, expectedHash: editor.read().hash }),
      /changed the file/,
    );
    state["roblox-editor"].status = "pending";
    assert.throws(
      () => editor.save({ quality: 6, expectedHash: editor.read().hash }),
      /interrupted/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
