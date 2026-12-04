# Nellqyy's Optimizer 2.0.0

Windows desktop game and application optimizer by Nellqyy, built with Electron, React and TypeScript. Based on Silent x Qxck's Optimizer (MIT). This is a source distribution, not a prebuilt installer.

## Quick start

Install Node.js 24 LTS and Git (optional) on Windows. Open PowerShell in this folder.

```powershell
npm ci
npm run dev:electron
```

The included configuration starts in standalone mode, with no Discord login or key required. It has no configured publisher server, social links or update repository.

| Guide                                                | Purpose                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| [BUILD.md](BUILD.md)                                 | Development, testing, Windows installer and optional updates |
| [LICENSING.md](LICENSING.md)                         | Access modes, Discord and Cloudflare or self-hosted backend  |
| [KEYS.md](KEYS.md)                                   | Licence keys, admin credentials and signed updates           |
| [public/studio/SOURCES.md](public/studio/SOURCES.md) | Artwork notes (all placeholder artwork is generated)         |

The optimizer can change Windows and game settings. Review actions and back up settings before applying them. Use only on PCs you administer.

## Before publishing

Keep production credentials, data and private signing keys outside source control. Review your distribution rights for code, artwork, logos, and third-party assets.

## Licence and credits

Original project code and documentation are licensed under the [MIT License](LICENSE). Commercial use, modification, promotion, redistribution and resale are allowed, provided the original copyright and permission notice are preserved. See [CREDITS.md](CREDITS.md) for original attribution and third-party rights information. Third-party materials are not relicensed by this notice. Windows build configuration includes the licence, credits and artwork provenance in the installed resources folder.
