import test from "node:test";
import assert from "node:assert/strict";
import {
  appSettingDefinitions,
  createAppSettingControl,
  registryChangeScript,
  registryReadManyScript,
  validateAppExe,
  startupMatches,
} from "../electron/core/app-actions.js";
import { safeDiscordAvatar, accountView } from "../shared/account.js";
function fixture(item, initial = { exists: false, kind: null, value: null }) {
  let live = structuredClone(initial),
    state = {},
    fail = false;
  const c = createAppSettingControl({
    key: "x",
    item,
    read: async () => structuredClone(live),
    write: async (_before, target) => {
      if (!fail) live = structuredClone(target);
    },
    loadState: () => structuredClone(state),
    saveState: (s) => (state = structuredClone(s)),
  });
  return {
    c,
    get state() {
      return state;
    },
    setLive: (v) => (live = v),
    fail: () => (fail = true),
  };
}
test("browser controls save missing values, apply separately, and restore absence", async () => {
  for (const id of ["chrome", "brave"])
    for (const item of appSettingDefinitions(id)) {
      const f = fixture(item);
      assert.equal((await f.c.status()).enabled, false);
      await f.c.toggle(true);
      assert.equal((await f.c.status()).enabled, true);
      assert.equal(f.state.x.before.exists, false);
      await f.c.toggle(false);
      assert.equal((await f.c.status()).enabled, false);
      assert.equal(f.state.x.status, "restored");
    }
});
test("existing administrator and user policies are not overwritten", async () => {
  const item = appSettingDefinitions("chrome")[0];
  for (const initial of [
    { exists: false, managed: true },
    { exists: true, kind: "DWord", value: 0 },
  ]) {
    const f = fixture(item, initial);
    assert.equal((await f.c.status()).available, false);
    await assert.rejects(f.c.toggle(true), /policy/);
    assert.deepEqual(f.state, {});
  }
});
test("restoration rejects external changes and failed writes retain recoverable originals", async () => {
  const item = appSettingDefinitions("brave")[0],
    f = fixture(item);
  await f.c.toggle(true);
  f.setLive({ exists: true, kind: "DWord", value: 99 });
  await assert.rejects(f.c.toggle(false), /outside/);
  assert.equal((await f.c.status()).recoverable, true);
  const failure = fixture(item);
  failure.fail();
  await assert.rejects(failure.c.toggle(true), /verification/);
  assert.equal((await failure.c.status()).recoverable, true);
  await failure.c.toggle(false);
  assert.equal(failure.state.x.status, "restored");
});
test("startup actions only accept the selected app and restore its exact command", async () => {
  for (const [id, command] of [
    [
      "discord",
      '"C:\\Users\\TestUser\\AppData\\Local\\Discord\\Update.exe" --processStart Discord.exe',
    ],
    [
      "spotify",
      '"C:\\Users\\TestUser\\AppData\\Roaming\\Spotify\\Spotify.exe" --autostart',
    ],
    [
      "capcut",
      '"C:\\Users\\TestUser\\AppData\\Local\\CapCut\\Apps\\1.0\\CapCut.exe"',
    ],
  ]) {
    const item = appSettingDefinitions(id)[0],
      before = { exists: true, kind: "String", value: command },
      f = fixture(item, before);
    assert.equal(startupMatches(id, before), true);
    await f.c.toggle(true);
    assert.equal(f.state.x.after.exists, false);
    await f.c.toggle(false);
    assert.deepEqual(f.state.x.before, before);
    const bad = fixture(item, {
      exists: true,
      kind: "String",
      value: "unrelated.exe",
    });
    await assert.rejects(bad.c.toggle(true), /startup/);
  }
});
test("scripts quote registry values, do not launch commands, and guard machine policy changes", () => {
  const item = appSettingDefinitions("chrome")[0],
    script = registryChangeScript(
      item,
      { exists: true, kind: "String", value: "a'b" },
      item.target,
    );
  assert.match(script, /'a''b'/);
  assert.match(script, /HKLM/);
  assert.doesNotMatch(script, /Invoke-Expression|Start-Process/);
  assert.match(registryReadManyScript([item]), /ConvertTo-Json -InputObject/);
});
test("creator executable selections reject launchers, injections and unrelated executables", () => {
  assert.equal(
    validateAppExe("aftereffects", "C:\\Adobe\\AfterFX.exe"),
    "C:\\Adobe\\AfterFX.exe",
  );
  for (const p of [
    "C:\\Adobe\\cmd.exe",
    "C:\\Adobe\\AfterFX.exe\nwhoami",
    "\\\\host\\AfterFX.exe",
  ])
    assert.throws(() => validateAppExe("aftereffects", p));
});
test("account exposes full username and an allowlisted avatar, excludes other origins and secrets", () => {
  const avatar =
    "https://cdn.discordapp.com/avatars/123456789012345678/0123456789abcdef0123456789abcdef.png";
  assert.equal(safeDiscordAvatar(avatar), avatar);
  assert.equal(safeDiscordAvatar("https://evil.test/avatar.png"), null);
  assert.equal(safeDiscordAvatar("file:///C:/secret"), null);
  const a = accountView(
    {
      user: {
        id: "123456789012345678",
        username: "TestUser.full.username",
        displayName: "TestUser",
        avatar,
        token: "private",
      },
    },
    1,
  );
  assert.equal(a.user
    
    .username, "TestUser.full.username");
  assert.equal(a.user.avatar, avatar);
  assert.doesNotMatch(JSON.stringify(a), /private/);
});
