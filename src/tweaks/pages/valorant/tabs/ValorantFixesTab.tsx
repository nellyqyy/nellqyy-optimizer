import { useState } from "react";
import { Search, ExternalLink, ShieldCheck, Activity } from "lucide-react";
import { OptimizationPanel } from "../../../../components/OptimizationPanel";
import { desktop, runOperation } from "../../../../lib/desktop";
import guides from "../../../../../shared/valorant-errors.json";
export function ValorantFixesTab() {
  const [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [diagnostics, setDiagnostics] = useState<Record<string, string> | null>(
      null,
    );
  const filtered = guides.filter((g) =>
    [g.codes.join(" "), g.title, ...g.steps]
      .join(" ")
      .toLowerCase()
      .replace(/\s/g, "")
      .includes(query.toLowerCase().replace(/\s/g, "")),
  );
  async function open(channel: string, id: string) {
    setError("");
    try {
      await desktop(channel, { id });
    } catch (e) {
      setError(String(e));
    }
  }
  async function scan() {
    setBusy(true);
    setError("");
    setDiagnostics(null);
    try {
      setDiagnostics(await desktop("valorant-diagnostics"));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    setBusy(true);
    setError("");
    try {
      await runOperation("Start Vanguard service", "valorant-start-vanguard");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Valorant troubleshooting</h1>
        <p className="mt-2 text-sm text-slate-400">
          Find your error code, follow its steps and check the result in
          Valorant.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-52">
          <Search size={16} className="absolute left-3 top-3 text-slate-500" />
          <input
            aria-label="Search Valorant error codes"
            placeholder="Search VAL 5, VAN 9003, Vanguard…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#101622] border border-white/10 text-sm"
          />
        </div>
        <button
          onClick={() => open("open-support-link", "riot-status")}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 text-xs"
        >
          <ExternalLink size={14} />
          Riot server status
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="p-4 rounded-xl border border-red-400/20 bg-red-400/5 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      <section className="p-5 rounded-2xl bg-[#101622] border border-white/10">
        <h2 className="font-semibold flex items-center gap-2">
          <ShieldCheck size={18} className="text-cyan-300" />
          Vanguard & Windows checks
        </h2>
        <p className="text-xs text-slate-400 mt-2">
          Read the Vanguard service, Secure Boot and TPM readiness. These checks
          do not change firmware or prove every Vanguard requirement is met.
        </p>
        <div className="flex flex-wrap gap-3 mt-4">
          <button
            disabled={busy}
            onClick={scan}
            className="rounded-xl bg-[#ff4655] px-4 py-2 text-xs font-semibold disabled:opacity-40"
          >
            {busy ? "Working…" : "Run diagnostics"}
          </button>
          <button
            disabled={busy}
            onClick={start}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs disabled:opacity-40"
          >
            Start Vanguard service
          </button>
          <button
            onClick={() => open("open-windows-settings", "apps")}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs"
          >
            Open installed apps
          </button>
          <button
            onClick={() => open("open-windows-settings", "update")}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs"
          >
            Windows Update
          </button>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Close Valorant before starting the service. This starts an existing,
          enabled service; it does not reinstall Vanguard or guarantee an error
          is fixed.
        </p>
        {diagnostics && (
          <dl className="grid md:grid-cols-3 gap-3 mt-4">
            {[
              ["vanguard", "Vanguard service"],
              ["secureBoot", "Secure Boot"],
              ["tpm", "TPM readiness"],
            ].map(([key, label]) => (
              <div key={key} className="rounded-xl p-3 bg-black/20">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-sm text-slate-200 mt-1 break-words">
                  {diagnostics[key] || "Unavailable"}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <div className="grid xl:grid-cols-2 gap-4">
        {filtered.map((g) => (
          <article
            key={g.codes.join()}
            className="rounded-2xl border border-white/10 bg-[#0c101a] p-5"
          >
            <div className="flex flex-wrap gap-2">
              {g.codes.map((code) => (
                <span
                  key={code}
                  className="rounded-lg bg-red-500/10 px-2 py-1 font-mono text-xs text-red-300"
                >
                  {code}
                </span>
              ))}
            </div>
            <h2 className="text-base font-semibold mt-3">{g.title}</h2>
            <ol className="list-decimal pl-4 mt-3 space-y-2 text-xs leading-relaxed text-slate-400">
              {g.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="text-xs text-slate-500 mt-4">{g.note}</p>
            <button
              onClick={() => open("open-support-link", g.source)}
              className="mt-4 flex items-center gap-2 text-xs text-cyan-300 hover:text-white"
            >
              Riot guidance
              <ExternalLink size={12} />
            </button>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <div className="p-5 rounded-2xl border border-white/10 text-sm text-slate-400">
          No matching code in this guide.{" "}
          <button
            onClick={() => open("open-support-link", "riot-errors")}
            className="text-cyan-300 underline"
          >
            Open Riot’s error-code guide
          </button>
          .
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-xs">
        <button
          onClick={() => open("open-game-folder", "valorant-logs")}
          className="text-slate-300 hover:text-white flex items-center gap-2"
        >
          <Activity size={14} />
          Open Valorant logs
        </button>
        <button
          onClick={() => open("open-support-link", "riot-support")}
          className="text-cyan-300 hover:text-white"
        >
          Contact Riot Support
        </button>
      </div>
      <OptimizationPanel
        game="valorant"
        groups={["fixes", "network"]}
        title="Additional troubleshooting tools"
      />
    </div>
  );
}
