# Build and install

## Requirements

- Windows x64 for the installer and native smoke test; Node.js 24 LTS and npm.
- Install dependencies with `npm ci` in the project root.
- For the Cloudflare backend only, run `npm ci` in `cloudflare/` separately.

## Development and tests

```powershell
npm run dev:electron
npm test
npm run test:server
npm run lint
npm run build
```

`npm run build` creates renderer output in `dist/`, not an installer.
For Cloudflare tests: `npm --prefix cloudflare test` after installing its dependencies.

## Installer

Close the development application. Open an elevated PowerShell on Windows:

```powershell
npm run build:electron
```

The NSIS x64 setup executable is created in `release/`. Install it and confirm startup, settings, game pages, safe backup/restore and access mode. The build performs runtime generation, package verification and startup smoke tests. Do not publish `win-unpacked`, intermediate files or an old installer by mistake.

The default configuration does not require a backend or update signing key. To enable automatic updates, configure `updates.owner`, `updates.repo` and `updates.manifestPublicKey` in `desktop-config.json`, then follow [KEYS.md](KEYS.md). Leave all three blank to disable updates. Publish signed update metadata, the matching installer and blockmap together to the configured GitHub release. A manifest signing key is not a Windows Authenticode certificate; Windows may still warn about an unsigned publisher.

Set your own optional community links in `shared/community-links.json`; empty entries are not links. Use HTTPS. For optional Discord Rich Presence, enter your own application ID and asset name. Standalone mode does not need them.

Do not commit `node_modules`, `dist`, `build-runtime`, `release`, production config copies, database backups or secrets. Keep the sanitized configuration in your public repository. Rebuild after any access/configuration change.

## Protected (obfuscated) build

`npm run build:electron:protected` builds the installer with the renderer bundle
and the Electron runtime obfuscated, so the packaged `app.asar` is impractical to
read or reuse. Standard minification and the asar integrity fuses still apply.

Obfuscation raises the effort to copy the app; it cannot make extraction impossible
(the code must still run on the buyer's PC), and it does not change the MIT licence
terms. Always launch and smoke-test a protected build before publishing — obfuscation
can occasionally surface timing or edge-case bugs. `npm run obfuscate` runs the step
alone against an existing `dist/` and `build-runtime/`.
