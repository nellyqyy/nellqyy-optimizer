import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("Discord requests use workerd-compatible options and reject redirects", async () => {
  const entry = `import {createDiscord,deliverWebhook} from '../server/discord.js';
  export default {async fetch(incoming) {
    const mode = new URL(incoming.url).pathname.slice(1);
    const calls = [];
    const provider = async (url, options) => {
      // Construct with the actual workerd Request, not Node's implementation.
      const request = new Request(url, options);
      calls.push({redirect:request.redirect,host:new URL(request.url).hostname});
      if(mode==='redirect' || mode==='webhook-redirect') return new Response(null,{status:302,headers:{Location:'https://example.com/untrusted'}});
      if(mode==='rate') return Response.json({retry_after:30},{status:429});
      if(mode==='expired') return new Response(null,{status:401});
      if(mode==='unavailable') return new Response(null,{status:503});
      if(mode==='network') throw new TypeError('Network unavailable');
      if(url.includes('/oauth2/')) return Response.json({application:{id:'app'},scopes:['identify','guilds.members.read'],user:{id:'user',username:'test'},expires:new Date(Date.now()+3600000).toISOString()});
      return Response.json({user:{id:'user'},roles:['access']});
    };
    try {
      if(mode.startsWith('webhook')) {await deliverWebhook('https://discord.com/api/webhooks/test',{},provider);return Response.json({ok:true,calls});}
      const identity=await createDiscord({clientId:'app',guildId:'guild',requiredRoleId:'access',lifetimeRoleId:'lifetime'},provider)('dummy-token');
      return Response.json({identity,calls});
    } catch(e) {return Response.json({reason:e.reason,calls});}
  }};`;
  const bundle = await build({
    stdin: { contents: entry, resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    external: ["node:*"],
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: "2026-10-01",
      compatibilityFlags: ["nodejs_compat"],
    }),
  );
  try {
    const run = async (mode) =>
      (await mf.dispatchFetch("http://localhost/" + mode)).json();
    const success = await run("success");
    assert.equal(success.identity?.roleActive, true);
    assert.equal(success.identity?.lifetimeEligible, false);
    assert.equal(success.calls.length, 2);
    assert.ok(
      success.calls.every(
        (c) => c.redirect === "manual" && c.host === "discord.com",
      ),
    );
    for (const [mode, reason] of [
      ["redirect", "PROVIDER_UNAVAILABLE"],
      ["rate", "DISCORD_RATE_LIMITED"],
      ["expired", "DISCORD_LOGIN_EXPIRED"],
      ["unavailable", "PROVIDER_UNAVAILABLE"],
      ["network", "PROVIDER_UNAVAILABLE"],
      ["webhook-redirect", "DELIVERY_UNAVAILABLE"],
    ]) {
      const result = await run(mode);
      assert.equal(result.reason, reason, mode);
      assert.equal(result.calls.length, 1, mode);
    }
    assert.equal((await run("webhook-success")).ok, true);
  } finally {
    await mf.dispose();
  }
});
