import providerModule from "electron-updater/out/providers/GitHubProvider.js";
import signatures from "../shared/update-manifest.cjs";
// Uses electron-updater 6.8.9's supported custom-provider constructor hook.
// Verify the same parsed object returned to the updater, before availability/download.
export class SignedGitHubProvider extends providerModule.GitHubProvider {
  constructor(options, updater, runtime) {
    super({ ...options, provider: "github" }, updater, runtime);
    this.trustedKey = options.manifestPublicKey;
    this.failure = options.onVerificationFailure;
    this.minimumVersion = options.minimumVersion || (async () => "0.0.0");
  }
  verify(info) {
    try {
      signatures.verify(info, this.trustedKey);
      if (info.tag !== undefined && !/^v?\d+\.\d+\.\d+$/.test(info.tag))
        throw Error("Invalid release tag");
      if (info.tag !== undefined && info.tag.replace(/^v/, "") !== info.version)
        throw Error("Version/tag mismatch");
      return info;
    } catch (error) {
      this.failure?.();
      throw Object.assign(
        Error(
          "Update manifest signature verification failed. Nothing was installed.",
        ),
        { code: "SQ_UPDATE_SIGNATURE_INVALID" },
      );
    }
  }
  async getLatestVersion() {
    const info = this.verify(await super.getLatestVersion());
    if (!signatures.atLeast(info.version, await this.minimumVersion()))
      throw Error(
        "The published update is below the minimum supported version. Contact support.",
      );
    return info;
  }
  resolveFiles(info) {
    this.verify(info);
    const files = super.resolveFiles(info);
    for (const f of files)
      if (f.url.protocol !== "https:" || f.url.hostname !== "github.com")
        throw Error("Unsafe update URL");
    return files;
  }
}
