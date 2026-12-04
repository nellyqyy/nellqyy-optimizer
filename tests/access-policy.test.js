import test from "node:test";
import assert from "node:assert/strict";
import {
  accessPolicy,
  serverAccessPolicy,
  standalone,
  isRoleOnly,
  roleOnlyMarker,
} from "../shared/access-policy.js";
import { createLocalAuth } from "../electron/core/local-auth.js";
import { createDiscord } from "../server/discord.js";

test("four access combinations and invalid settings", () => {
  for (const requireLicence of [true, false]) {
    for (const requireDiscordRole of [true, false]) {
      const access = { requireLicence, requireDiscordRole };
      assert.deepEqual(accessPolicy({ access }), access);
      assert.deepEqual(
        serverAccessPolicy({
          REQUIRE_LICENCE: String(requireLicence),
          REQUIRE_DISCORD_ROLE: String(requireDiscordRole),
        }),
        access,
      );
      assert.equal(standalone(access), !requireLicence && !requireDiscordRole);
    }
  }
  assert.throws(() => accessPolicy({ access: { requireLicence: "false" } }));
  assert.throws(() => serverAccessPolicy({ REQUIRE_LICENCE: "no" }));
  assert.equal(isRoleOnly({ key_hash: roleOnlyMarker("user") }), true);
  assert.equal(isRoleOnly({ key_hash: null }), false);
});

test("standalone mode is local and online services are unavailable", async () => {
  const auth = createLocalAuth("2.0.0");
  assert.equal((await auth.restore()).user.id, "local");
  assert.equal((await auth.account()).local, true);
  await auth.assertAuthorized();
  await auth.assertSession();
  await assert.rejects(auth.community({}), /account service/);
  await assert.rejects(auth.sendFeedback({}), /account service/);
});

test("key-only mode checks identity without querying guild membership", async () => {
  const calls = [];
  const discord = createDiscord(
    { clientId: "app", requireDiscordRole: false },
    async (url) => {
      calls.push(url);
      return Response.json({
        application: { id: "app" },
        scopes: ["identify"],
        user: { id: "user", username: "test" },
        expires: new Date(Date.now() + 60000).toISOString(),
      });
    },
  );
  const identity = await discord("mock-token");
  assert.equal(identity.roleActive, true);
  assert.equal(calls.length, 1);
});
