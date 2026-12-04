# Optional licensing and Discord roles

## Choose a publisher-controlled mode

Edit the `access` object in `desktop-config.json` before building.

| requireLicence | requireDiscordRole | Mode                                            |
| -------------- | ------------------ | ----------------------------------------------- |
| false          | false              | Standalone, no account or backend               |
| true           | false              | Licence + Discord identity, no guild/role check |
| false          | true               | Discord role only, no key entry                 |
| true           | true               | Licence and Discord role                        |

The two online flags must match `REQUIRE_LICENCE` and `REQUIRE_DISCORD_ROLE` in the backend environment. In online modes Discord identity remains necessary to bind accounts/devices; role-only mode creates an internal entitlement to track device limits and revocation without issuing a user-facing key. Paid and role-only entitlements are separate. Changing modes requires a new desktop build and fresh login; plan any existing customer migration separately. Standalone mode disables feedback and online profile operations. It does not contact the licensing service.

This is public source: anyone who modifies and rebuilds it can remove local checks. Do not rely on client-side checks to protect remote data. The server is authoritative for online access.

## Discord configuration

For either online mode, create your own application in the Discord Developer Portal, copy its public application ID, and register the OAuth2 redirect `http://127.0.0.1:52425/callback`. The app requests `identify`, and additionally `guilds.members.read` when the role check is enabled. The existing loopback flow uses a scoped user token; no bot token or OAuth client secret is needed.

For role-enabled modes, obtain your guild ID and common access role ID. Set `DISCORD_GUILD_ID` and `DISCORD_REQUIRED_ROLE_ID`. Only set `DISCORD_LIFETIME_ROLE_ID` and `ROLE_LIFETIME_MIGRATION=true` when deliberately granting existing lifetime holders access in both-enabled mode; otherwise leave migration false.

## Option A: Cloudflare Workers + D1 (recommended existing backend)

1. Create your own Cloudflare account, activate a workers.dev subdomain, and choose a unique Worker/database name in `cloudflare/wrangler.json`.
2. Copy `server/.env.example` to `server/.env`. Set the two access flags, application ID, any required guild and role IDs, and a valid HTTPS origin placeholder (e.g. `https://licensing.example.com` for setup only).
3. Generate fresh credentials as described in [KEYS.md](KEYS.md) and save them in that `.env`. Never commit it.
4. Run `npm ci` and `npm run setup` inside `cloudflare/`. Provide the path to the new `server/.env`. Setup authenticates Wrangler, creates or finds D1, applies migrations, deploys, uploads secrets and sets the real Worker origin and desktop access config. Do not import a database unless it belongs to you and you intend to migrate it. Review remote changes before proceeding.
5. Check the Worker `/health` endpoint, open `/admin`, and sign in using the password and authenticator. Test a valid and invalid account for the selected mode. Run `npm run deploy` from `cloudflare/` for future changes. Use `npm run backup` only to a private location; keep backups out of public releases.

The included D1 ID is a placeholder, not a provisioned resource. The setup script replaces it. The role-only separation migration is `0004_access_modes.sql`.

## Option B: self-hosted Node/SQLite

Use Node.js 24. From `server/`, copy `.env.example` to `.env` and fill in the actual HTTPS origin, access flags, IDs and generated credentials. Run `npm test` and `npm start`. The service listens on loopback port 8787. Configure an HTTPS reverse proxy with `Caddyfile.example`; keep the Node listener private, restrict file permissions, and back up the database plus server keys securely.

Set `desktop-config.json` to match the server: `clientId`, `guildId`, `requiredRoleId`, `access`, and `entitlement.url` (HTTPS origin only). The build ID is a public release label. Use a fresh database for new deployments. The legacy Node backend does not include the Cloudflare community-profile service.

## Privacy and deployment

Online verification sends Discord identity, device-binding metadata, Windows username, IP, version and session information to the configured publisher backend. Do not enable telemetry/webhooks without an appropriate privacy notice and retention policy. Review the in-app policy for your deployment. Admin account status, session revocation and device limits remain enforced in online modes. Never reuse a public test credential in production.
