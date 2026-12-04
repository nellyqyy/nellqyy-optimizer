import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, FolderOpen, UserRound } from "lucide-react";
import { desktop } from "../lib/desktop";
import { usePreferences } from "../lib/preferences";
export function AccountSettings() {
  const prefs = usePreferences(),
    [a, setA] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [avatarFailed, setAvatarFailed] = useState(false);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      setA(await desktop("auth-account"));
      setAvatarFailed(false);
    } catch (e) {
      setA(null);
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  if (a?.local)
    return (
      <section className="account-settings">
        <h4>Standalone mode</h4>
        <p>
          No Discord account or licence is required. Online account services are
          disabled.
        </p>
      </section>
    );
  const l = a?.licence,
    expiry = l?.expiresAt,
    remaining = expiry
      ? Math.max(0, Math.ceil((expiry - Date.now()) / 86400000))
      : null;
  return (
    <section className="account-settings">
      <div className="account-identity">
        <div className="account-monogram">
          {!prefs.hideAccountName && a?.user?.avatar && !avatarFailed ? (
            <img
              src={a.user.avatar}
              alt="Discord avatar"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <UserRound size={28} />
          )}
        </div>
        <div>
          <p>LINKED DISCORD</p>
          <h4>
            {prefs.hideAccountName
              ? "Member"
              : a?.user?.username
                ? "@" + a.user.username
                : busy
                  ? "Loading your Discord…"
                  : "Not verified"}
          </h4>
          {!prefs.hideAccountName &&
            a?.user?.displayName &&
            a.user.displayName !== a.user.username && (
              <span className="account-display-name">{a.user.displayName}</span>
            )}
          <small>
            {prefs.hideAccountName
              ? "Details hidden"
              : a?.user?.id || "Sign in to view your account."}
          </small>
        </div>
      </div>
      <div className="account-entitlement">
        <ShieldCheck size={22} />
        <div>
          <small>ACCESS</small>
          <h4>
            {l
              ? l.type === "lifetime"
                ? "Lifetime licence"
                : l.type === "monthly"
                  ? "Monthly licence"
                  : "Weekly licence"
              : "Licence details unavailable"}
          </h4>
          <p>
            {l
              ? l.source === "role-only"
                ? "Access granted by your required Discord role."
                : l.source === "lifetime-role"
                  ? "Granted through your lifetime Discord role."
                  : l.source === "issued-licence"
                    ? "Issued licence key or imported licence."
                    : "Source unavailable."
              : "Deploy the accompanying Worker update to receive licence metadata."}
          </p>
        </div>
      </div>
      {l && (
        <dl className="account-facts">
          <div>
            <dt>Status</dt>
            <dd>{l.status}</dd>
          </div>
          <div>
            <dt>Expires</dt>
            <dd>
              {l.type === "lifetime" && !expiry
                ? "No scheduled expiry"
                : expiry
                  ? new Date(expiry).toLocaleString()
                  : "Not provided"}
            </dd>
          </div>
          <div>
            <dt>Time remaining</dt>
            <dd>
              {remaining !== null
                ? `${remaining} day${remaining === 1 ? "" : "s"} (rounded up)`
                : l.type === "lifetime"
                  ? "Lifetime"
                  : "Unavailable"}
            </dd>
          </div>
          <div>
            <dt>Device allowance</dt>
            <dd>{l.deviceLimit ?? "Unavailable"}</dd>
          </div>
        </dl>
      )}
      <p className="account-note">
        Access requires successful server verification under the publisher’s
        configured access policy.
      </p>
      <button disabled={busy} onClick={refresh}>
        <RefreshCw size={15} />
        {busy ? "Verifying…" : "Refresh account"}
      </button>
      {a?.verifiedAt && (
        <small>Last verified {new Date(a.verifiedAt).toLocaleString()}</small>
      )}
      {error && (
        <p role="alert" className="settings-error">
          {error}
        </p>
      )}
    </section>
  );
}
export function BackupSettings() {
  const [error, setError] = useState("");
  return (
    <section className="backup-settings">
      <h4>Restore with confidence</h4>
      <p>
        File scripts keep original values and backups on this Windows account.
        Turn an applied script off on its game page to restore those values.
      </p>
      <ol>
        <li>Close the game or app.</li>
        <li>Open its page and find the applied script.</li>
        <li>
          Choose Restore. If the file changed elsewhere, review the backup
          before replacing anything.
        </li>
      </ol>
      <button
        onClick={() =>
          desktop("open-backups").catch((e) => setError(String(e)))
        }
      >
        <FolderOpen size={17} /> Open backup folder
      </button>
      <p>
        Cache backups stay local and use disk space. Restoring also preserves
        regenerated caches separately. No bulk-delete button removes recovery
        files.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
