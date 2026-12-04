import { useState } from "react";
import { desktop } from "../lib/desktop";
import brand from "../../shared/brand.json";
export function PolicyContent({
  type,
  compact = false,
}: {
  type: "terms" | "privacy";
  compact?: boolean;
}) {
  const [error, setError] = useState("");
  const sections =
    type === "privacy"
      ? [
          [
            "Who this covers",
            "This notice describes the Silent x Qxck optimizer app. Contact the Silent x Qxck team through the community support link for questions about data or to request deletion of a submitted report.",
          ],
          [
            "Discord sign-in and licensing",
            "In standalone mode, licensing, community profile and feedback requests are disabled. In account-enabled builds, Discord sign-in opens your system browser. The licensing service receives your scoped Discord OAuth token, checks the configured role and/or licence, and issues short-lived sessions. Provider tokens are encrypted in its database; licence keys and session tokens are hashed. The app remembers encrypted server credentials using Windows secure storage. A saved file alone does not authorize access.",
          ],
          [
            "Security information sent",
            "At authentication and authorization, the service receives your Discord ID and username, role result, licence/distribution identifier, IP address, hashed Windows device identifier, Windows account username, app version and build ID. It records login/session history and device changes to enforce device limits and investigate sharing. Raw machine identifiers are hashed on your PC and hashed again server-side. It does not collect screenshots, keystrokes, browser history, unrelated files or clipboard contents for licensing.",
          ],
          [
            "Administration and alerts",
            "Authorized administrators can inspect access, device and IP history, revoke sessions or licences and reset device bindings. Serious security flags may be sent to a private Discord webhook with abbreviated device hash and the relevant licensing information. Security history is retained for 90 days by default (publisher configurable); account/licence/device records and unresolved flags remain while needed for access or investigation. Contact support for access, correction or deletion requests.",
          ],
          [
            "Feedback you submit",
            "Feedback is delivered through the licensing service to the support channel. The report includes your written message, category, game and app version. The service authenticates the request using the security information described above, but does not automatically attach files or diagnostics to the report. Avoid including passwords or other sensitive information.",
          ],
          [
            "Public community profiles",
            "Publishing sends your profile name, description, optional hardware notes and supported configuration values to Cloudflare D1. Your Discord username is displayed as the author. Published profiles are visible to signed-in members and their shared summary links are public. Favourites and reports are stored for your account; reports can be reviewed by administrators. Remove hides your profile from public access, while the record can remain for moderation. Ask support for permanent deletion. Never include personal information or secrets in a public description.",
          ],
          [
            "What stays on your PC",
            "Preferences, pinned games, selected configuration paths, backup/recovery records and original configuration copies remain local. Process checks and hardware/driver/storage diagnostics run locally. Feedback drafts are stored only if you enable Keep feedback drafts. The app contains no usage-analytics or automatic crash-report upload feature.",
          ],
          [
            "Other connections",
            "Cloudflare Workers hosts the licensing service and admin panel, and Cloudflare D1 stores licensing and audit records. Cloudflare processes connection information to serve and protect these requests. Discord receives sign-in/access requests and avatar requests, and activity information if Discord activity is enabled. Update checks/downloads contact GitHub and its delivery services. Links, driver/runtime downloads and resource-pack pages open your browser only when selected. Those providers can receive ordinary connection data such as IP address and user agent under their own policies. The app no longer requests Google-hosted fonts.",
          ],
          [
            "Storage, deletion & your choices",
            "Signing out deletes the local saved session and requests server revocation. If offline, the app reports that remote revocation could not complete. Auto login off stops automatic restoration; it does not delete the saved token. Disable Discord activity or automatic update checks/downloads in Settings. Turning off Keep feedback drafts removes its local draft. Backups and preferences remain until you remove them; keep backups needed for restore. Submitted reports remain in the support channel until the team removes them; the app has no automatic server-side deletion schedule. Contact support to request access, correction or deletion of your report.",
          ],
          [
            "Sharing & third-party accounts",
            "Configuration codes and QR exports can be read by anyone you share them with. They contain selected settings and a name you provide, not your saved Discord login. Community purchases or conversations may involve information outside this app; ask the team/provider for its handling and retention details. This technical notice does not describe third-party payment processing.",
          ],
        ]
      : [
          [
            "Using the optimizer",
            "Use the app on a Windows PC you own or have permission to administer. Standalone builds do not require an account. For account-enabled builds, access depends on the configured Discord role and/or licence policy, supported version and registered device. Weekly keys expire 7 days after activation and monthly keys after 30 days unless extended. The default device limit is two. Do not distribute saved session files or bypass access checks.",
          ],
          [
            "Changes are optional",
            "Review each action and its trade-offs before enabling it. New tweaks start off; opening a game page does not apply changes. Some Windows tools affect the whole PC. Backups and restore support are described next to each action. Close the game before editing its files.",
          ],
          [
            "Performance and compatibility",
            "FPS, latency and stability improvements are not guaranteed. Results vary with hardware, drivers, game updates and the cause of the problem. A frame cap limits FPS; it cannot make a PC reach that number. Unsupported or missing configuration fields are blocked.",
          ],
          [
            "Experimental features",
            "EXPERIMENTAL Siege profiles can reduce visual quality or fail to help on your game version. They do not activate Vulkan, recreate engine-level async compute or change the game’s graphics API. Test one profile, compare the same benchmark and restore if results are worse.",
          ],
          [
            "Downloads and third-party services",
            "Official runtime, driver and support links open in your browser for review. Their terms and licences apply. The app is an independent community tool and is not affiliated with Discord, Microsoft or any listed game publisher.",
          ],
          [
            "Purchase, support & rights",
            `The in-app listing is ${brand.price} ${brand.currency}. Confirm the seller, payment terms, access entitlement and refund/cancellation information before buying through the community. Contact the team for purchase or technical support. Nothing in this information removes rights that apply to you under law.`,
          ],
          [
            "Keep recovery files",
            "Keep a copy of important settings and do not delete active backup records before restoring. If a game or another tool changes the same file after an action, automatic restore may stop so it does not overwrite newer changes. Review the saved originals.",
          ],
        ];
  return (
    <section className={"policy-content " + (compact ? "policy-compact" : "")}>
      <div className="policy-intro">
        <span>UPDATED 30 OCTOBER 2026</span>
        <h3>
          {type === "privacy" ? "Your data, explained." : "Terms of use."}
        </h3>
        <p>
          {type === "privacy"
            ? "What the app processes, what leaves your PC, and the controls you have."
            : "Read before making changes. Keep the settings that work for your setup."}
        </p>
      </div>
      {sections.map(([title, text], i) => (
        <section key={title}>
          <span>{String(i + 1).padStart(2, "0")}</span>
          <div>
            <h4>{title}</h4>
            <p>{text}</p>
          </div>
        </section>
      ))}
      <button
        className="ui-button"
        onClick={() =>
          desktop("open-community-link", { id: "discord" }).catch((e) =>
            setError(String(e)),
          )
        }
      >
        Contact the team ↗
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
