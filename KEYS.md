# Keys and administrator credentials

## Generate fresh backend credentials

From the project root:

```powershell
cd server
Copy-Item .env.example .env
npm run admin:credentials
```

Choose a unique admin password (minimum 16 characters). Copy the generated `ADMIN_PASSWORD_HASH`, `ADMIN_TOTP_SECRET`, `TOKEN_ENCRYPTION_KEY` and `HASH_PEPPER` into the private `server/.env`. Enrol the TOTP secret in your authenticator (six digits, 30-second period). The Cloudflare setup script converts the admin verifier and uploads secrets. Optional security and feedback webhooks go in this private environment only.

Keep independent backups of secrets. Changing the hash pepper or encryption key invalidates existing key/session data. Do not distribute production `.env` files, database dumps, OAuth tokens or webhook URLs.

## Issue licence keys (licence-enabled modes)

Open `https://YOUR-LICENSING-HOST/admin` and authenticate using the admin password and TOTP. Use the licence creation controls to issue weekly, monthly or lifetime keys, and choose a device allowance. The Cloudflare admin panel also supports key batches. Copy the generated key once and deliver it privately. The service stores a hash, not the original key.

The user enters the `SQ-…` key in the desktop login screen and signs in with Discord. Weekly keys last 7 days from activation; monthly keys last 30 days; lifetime keys have no scheduled expiry. Keys bind to the activating account. The admin can revoke, extend eligible licences, reset devices or disable accounts. Role-only builds do not require generated keys.

## Optional update-signing keys

For a new update feed, first create a private folder outside this project. From the root in PowerShell:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\SecureKeys"
node scripts/create-update-key.cjs "$env:USERPROFILE\SecureKeys\optimizer-update.pem"
$env:SQ_UPDATE_PRIVATE_KEY_FILE = "$env:USERPROFILE\SecureKeys\optimizer-update.pem"
```

The generator writes the public key into `desktop-config.json` and the private key outside the project. Set the GitHub owner/repo fields and run `npm run build:electron`. Keep the private key for future releases. Never overwrite a signing key for an existing installed update feed; only its original private key can authenticate updates trusted by those clients.

If updates are not required, leave all three update configuration fields empty. No signing key is needed for a standalone installer with no updater.
