import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import profiles from "../shared/next-profiles.json" with { type: "json" };
import { hash, decodeFile } from "../electron/core/files.js";
import { patchNext, assertNextIdentity } from "../electron/core/next-config.js";
import { cacheCandidates, cacheInventory } from "../electron/core/app-cache.js";
import { publicLicence, accountView } from "../shared/account.js";
import { normalizeSettings, validPreference } from "../shared/preferences.js";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "sxq-next-"));
globalThis.sxqNextTemp = temp;
registerHooks({
  resolve(s, c, next) {
    if (s === "electron")
      return {
        url:
          "data:text/javascript," +
          encodeURIComponent(
            `export const app={getPath:()=>globalThis.sxqNextTemp};export const dialog={showOpenDialog:async()=>({canceled:true})};export const shell={showItemInFolder(){}};`,
          ),
        shortCircuit: true,
      };
    return next(s, c);
  },
});
const { registerNextGames } = await import("../electron/next-games.js");
const { registerApps } = await import("../electron/apps.js");
const { imageMime } = await import("../electron/background.js");
const handlers = new Map();
let state = {},
  closed = true,
  failure = false,
  corrupt = false;
const context = {
  handle: (c, fn) => handlers.set(c, (p) => fn(null, p)),
  operation: (c, fn) => handlers.set(c, (p) => fn(p, () => {})),
  root: () => path.join(temp, "backups"),
  loadState: () => structuredClone(state),
  saveState: (s) => (state = structuredClone(s)),
  isBusy: () => false,
  requireClosed: async () => {
    if (!closed) throw Error("Close game");
  },
  write: async (f, expected, b) => {
    assert.equal(hash(fs.readFileSync(f)), expected);
    if (failure) throw Error("Interrupted write");
    fs.writeFileSync(f, corrupt ? Buffer.from("bad") : b);
  },
};
registerNextGames(context);
registerApps({
  ...context,
  ensureClosed: async () => {
    if (!closed) throw Error("Close app");
  },
});
const sections = {
    fortnite: "/Script/FortniteGame.FortGameUserSettings",
    wardogs: "/Script/WDGame.WDUserSettings",
    bodycam: "/Script/Engine.GameUserSettings",
  },
  files = {},
  originals = {};
for (const game of [...new Set(profiles.map((p) => p.game))]) {
  const name =
      game === "cs2"
        ? "cs2_video.txt"
        : game === "dayz"
          ? "Survivor.DayZProfile"
          : game === "breakpoint"
            ? "GRB.ini"
            : "GameUserSettings.ini",
    file = path.join(temp, game, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const rows = new Map();
  for (const p of profiles.filter((p) => p.game === game))
    for (const e of p.edits) {
      const section = e.section === "@user" ? sections[game] : e.section;
      rows.set(section + "\0" + e.key, {
        ...e,
        section,
        value: /^(True|False)$/i.test(e.value)
          ? e.value === "True"
            ? "False"
            : "True"
          : String(Number(e.value) + 10),
      });
    }
  let text = "";
  if (game === "cs2")
    text =
      '"video.cfg"\r\n{\r\n' +
      [...rows.values()]
        .map((e) => ` "${e.key}" "${e.value}" // retained`)
        .join("\r\n") +
      "\r\n}\r\n";
  else if (game === "dayz")
    text =
      [...rows.values()]
        .map((e) => `${e.key} = ${e.value}; // keep`)
        .join("\r\n") + "\r\n";
  else {
    for (const section of new Set([...rows.values()].map((e) => e.section)))
      text +=
        "[" +
        section +
        "]\r\n" +
        [...rows.values()]
          .filter((e) => e.section === section)
          .map((e) => `${e.key}=${e.value} ; kept`)
          .join("\r\n") +
        "\r\n";
    if (sections[game] && !text.includes(sections[game]))
      text += "[" + sections[game] + "]\r\nPersonalSensitivity=7\r\n";
  }
  const bytes = Buffer.concat([
    Buffer.from([255, 254]),
    Buffer.from(text, "utf16le"),
  ]);
  fs.writeFileSync(file, bytes);
  files[game] = file;
  originals[game] = bytes;
}
fs.writeFileSync(
  path.join(temp, "next-game-profiles.json"),
  JSON.stringify(files),
);
function reset() {
  state = {};
  closed = true;
  failure = false;
  corrupt = false;
  for (const [g, f] of Object.entries(files)) fs.writeFileSync(f, originals[g]);
}
const read = (game) => handlers.get("next-game-read")({ game }),
  toggle = (p, enabled, extra = {}) =>
    handlers.get("next-game-toggle")({
      game: p.game,
      id: p.id,
      enabled,
      file: files[p.game],
      expectedHash: hash(fs.readFileSync(files[p.game])),
      ...extra,
    });
test("all 36 new scripts start off, write selected fields and restore UTF16 bytes", async () => {
  for (const p of profiles) {
    reset();
    assert.ok(read(p.game).items.every((i) => !i.enabled));
    assertNextIdentity(
      p.game,
      decodeFile(originals[p.game]).text,
      files[p.game],
    );
    await toggle(p, true);
    assert.equal(
      read(p.game).items.find((i) => i.id === p.id).enabled,
      true,
      p.game + "/" + p.id,
    );
    await toggle(p, false);
    assert.deepEqual(fs.readFileSync(files[p.game]), originals[p.game]);
  }
});
test("stale selection, running game and duplicate keys fail without mutation", async () => {
  reset();
  const p = profiles[0];
  closed = false;
  await assert.rejects(toggle(p, true), /Close/);
  closed = true;
  await assert.rejects(toggle(p, true, { expectedHash: "bad" }), /changed/);
  await assert.rejects(toggle(p, true, { file: "other.ini" }), /changed/);
  fs.writeFileSync(
    files[p.game],
    "[ScalabilityGroups]\nsg.ShadowQuality=3\nsg.ShadowQuality=2\n[/Script/FortniteGame.FortGameUserSettings]\n",
  );
  await assert.rejects(toggle(p, true), /duplicated/);
  assert.deepEqual(state, {});
});
test("pending writes recover and damaged backups cannot overwrite a game", async () => {
  reset();
  const p = profiles[0];
  failure = true;
  await assert.rejects(toggle(p, true), /Interrupted/);
  assert.equal(read(p.game).items[0].recoverable, true);
  failure = false;
  await toggle(p, false);
  assert.deepEqual(fs.readFileSync(files[p.game]), originals[p.game]);
  reset();
  await toggle(p, true);
  fs.writeFileSync(Object.values(state)[0].backup, "damaged");
  await assert.rejects(toggle(p, false), /integrity/);
});
test("overlap protection and scoped restores preserve unrelated later edits", async () => {
  reset();
  const ps = profiles.filter(
    (p) =>
      p.game === "breakpoint" && p.edits.some((e) => e.key === "DisplayWidth"),
  );
  await toggle(ps[0], true);
  await assert.rejects(toggle(ps[1], true), /overlapping/);
  const file = files.breakpoint,
    s = decodeFile(fs.readFileSync(file));
  fs.writeFileSync(
    file,
    s.encode(s.text + "\r\n[Personal]\r\nSensitivity=22\r\n"),
  );
  await toggle(ps[0], false);
  assert.match(decodeFile(fs.readFileSync(file)).text, /Sensitivity=22/);
});
test("outside changes block restore; corrupted readback is never success", async () => {
  reset();
  const p = profiles[0];
  await toggle(p, true);
  const s = decodeFile(fs.readFileSync(files[p.game]));
  fs.writeFileSync(
    files[p.game],
    s.encode(patchNext(p.game, s.text, [{ ...p.edits[0], value: "99" }])),
  );
  assert.equal(read(p.game).items[0].recoverable, true);
  await assert.rejects(toggle(p, false), /outside/);
  reset();
  corrupt = true;
  await assert.rejects(toggle(p, true), /verification/i);
  assert.equal(Object.values(state)[0].status, "pending");
});
test("already-lower quality remains off and is not increased", async () => {
  reset();
  const p = profiles.find((p) => p.game === "bodycam" && p.id === "shadows"),
    s = decodeFile(fs.readFileSync(files.bodycam));
  fs.writeFileSync(
    files.bodycam,
    s.encode(patchNext("bodycam", s.text, [{ ...p.edits[0], value: "0" }])),
  );
  assert.equal((await toggle(p, true)).status, "unchanged");
  assert.deepEqual(state, {});
});
test("browser cache allowlist excludes account storage and linked paths", () => {
  const roots = {
      roaming: path.join(temp, "Roaming"),
      local: path.join(temp, "Local"),
    },
    base = path.join(roots.local, "Google", "Chrome", "User Data");
  for (const n of ["Default", "Profile 1", "Guest Profile", "System Profile"])
    fs.mkdirSync(path.join(base, n, "Cache"), { recursive: true });
  assert.equal(cacheCandidates("chrome", roots).length, 6);
  assert.ok(
    !cacheCandidates("chrome", roots).some((p) =>
      /Cookies|Local Storage|History|Guest/.test(p),
    ),
  );
  fs.symlinkSync(
    path.join(base, "Default"),
    path.join(base, "Profile 2"),
    "dir",
  );
  assert.equal(cacheCandidates("chrome", roots).length, 6);
  fs.symlinkSync(
    path.join(base, "Default", "Cache"),
    path.join(base, "Default", "GPUCache"),
    "dir",
  );
  assert.throws(() => cacheInventory("chrome", roots), /Linked/);
  assert.equal(cacheCandidates("premiere", roots).length, 2);
});
test("cache reset and restoration retain original and regenerated caches without touching login data", async () => {
  reset();
  const base = path.join(temp, "discord");
  for (const n of ["Cache", "GPUCache", "Local Storage"]) {
    fs.mkdirSync(path.join(base, n), { recursive: true });
    fs.writeFileSync(path.join(base, n, "original"), "original");
  }
  closed = false;
  await assert.rejects(
    handlers.get("apps-cache")({ id: "discord", action: "reset" }),
    /Close/,
  );
  closed = true;
  await handlers.get("apps-cache")({ id: "discord", action: "reset" });
  assert.ok(fs.existsSync(path.join(base, "Local Storage", "original")));
  assert.equal(fs.existsSync(path.join(base, "Cache")), false);
  fs.mkdirSync(path.join(base, "Cache"));
  fs.writeFileSync(path.join(base, "Cache", "new"), "new");
  await handlers.get("apps-cache")({ id: "discord", action: "restore" });
  assert.ok(fs.existsSync(path.join(base, "Cache", "original")));
  assert.ok(
    fs.existsSync(
      state["app-cache-discord"].moves[0].backup + ".regenerated/new",
    ),
  );
  assert.equal(state["app-cache-discord"].status, "restored");
});
test("Adobe cache actions share a restore lock and leave project files alone", async () => {
  reset();
  closed = true;
  const base = path.join(temp, "Adobe", "Common");
  for (const n of ["Media Cache", "Media Cache Files", "Projects"]) {
    fs.mkdirSync(path.join(base, n), { recursive: true });
    fs.writeFileSync(path.join(base, n, "data"), "keep");
  }
  await handlers.get("apps-cache")({ id: "premiere", action: "reset" });
  fs.mkdirSync(path.join(base, "Media Cache"));
  fs.writeFileSync(path.join(base, "Media Cache", "new"), "new");
  await assert.rejects(
    handlers.get("apps-cache")({ id: "aftereffects", action: "reset" }),
    /another app/,
  );
  await handlers.get("apps-cache")({ id: "premiere", action: "restore" });
  assert.equal(
    fs.readFileSync(path.join(base, "Projects", "data"), "utf8"),
    "keep",
  );
  assert.equal(
    fs.readFileSync(path.join(base, "Media Cache", "data"), "utf8"),
    "keep",
  );
});
test("account projection exposes metadata, never secrets", () => {
  const row = {
      licence_type: "weekly",
      status: "active",
      key_hash: "secret",
      expires_at: 123,
      activated_at: 12,
      device_limit: 2,
    },
    l = publicLicence(row);
  assert.equal(l.source, "issued-licence");
  assert.equal(
    publicLicence({ ...row, key_hash: null }).source,
    "lifetime-role",
  );
  const a = accountView(
    {
      licence: l,
      user: { id: "123", username: "TestUser", secret: "no" },
      session: "secret",
      refreshToken: "secret",
    },
    90,
  );
  assert.doesNotMatch(JSON.stringify(a), /secret|refreshToken|key_hash/);
  assert.equal(a.licence.expiresAt, 123);
});
test("background options validate ranges and supported image magic; SVG is rejected", () => {
  assert.equal(validPreference("backgroundDim", 91), false);
  assert.equal(
    validPreference("backgroundFit", "url(https://evil.test)"),
    false,
  );
  assert.equal(normalizeSettings({ backgroundDim: 70 }).backgroundDim, 70);
  assert.equal(imageMime(Buffer.from("GIF89a12345")), "image/gif");
  assert.equal(
    imageMime(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/png",
  );
  assert.throws(() => imageMime(Buffer.from("<svg/>")), /PNG/);
});
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
