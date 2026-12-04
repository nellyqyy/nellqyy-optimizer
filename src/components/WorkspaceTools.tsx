import studio from "../../shared/studio-games.json";
import { studioFields } from "../../shared/studio-profiles.js";
import { CommunityBrowser } from "./CommunityBrowser";
import { CompetitiveMode } from "./CompetitiveMode";
import { seasonIds } from "../../shared/season-config.js";
import nextProfiles from "../../shared/next-profiles.json";
import { Feedback } from "./Feedback";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { X } from "lucide-react";
import { desktop, runOperation } from "../lib/desktop";
import { GAMES_DATA } from "./data/games";
import catalog from "../../shared/optimizations.json";
import {
  encodeConfig,
  decodeConfig,
  appliedGameSettings,
} from "../../shared/config-code.js";
import { launchOptions } from "../../shared/launch-options.js";
import {
  iniRows,
  SIEGE_FIELDS,
  importSiegeSettings,
} from "../../shared/siege-settings.js";
import { TutorialGuide } from "./TutorialGuide";
const gameId = (id: string) => (id === "r6" ? "siege" : id);
export function LaunchBuilder({
  initialGame = "minecraft",
}: {
  initialGame?: string;
}) {
  const [game, setGame] = useState(initialGame),
    [fps, setFps] = useState(240),
    [memory, setMemory] = useState(4),
    [full, setFull] = useState(false),
    [status, setStatus] = useState("");
  let output: any;
  try {
    output = launchOptions(game, { fps, memory, fullscreen: full });
  } catch (e) {
    output = { code: "", note: String(e), where: "" };
  }
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-bold">Launch options builder</h2>
      <p className="text-sm text-slate-400">
        Generate supported settings for a specific game. Keep a copy of your
        current arguments. Flags do not guarantee more FPS.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-xs">
          Game
          <select
            className="ui-input mt-2"
            value={game}
            onChange={(e) => setGame(e.target.value)}
          >
            {GAMES_DATA.map((g) => (
              <option key={g.id} value={gameId(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        {game === "minecraft" ? (
          <label className="text-xs">
            Java memory ceiling (GB)
            <input
              className="ui-input mt-2"
              type="number"
              min="2"
              max="16"
              value={memory}
              onChange={(e) => setMemory(Number(e.target.value))}
            />
          </label>
        ) : (
          ["rust", "apex"].includes(game) && (
            <label className="text-xs">
              {game === "rust"
                ? "FPS limit (30–1000)"
                : "FPS limit (0 = unlimited)"}
              <input
                className="ui-input mt-2"
                type="number"
                min="0"
                max="1000"
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
              />
            </label>
          )
        )}
      </div>
      <pre className="rounded-xl p-4 bg-black/30 border border-white/10 text-sm whitespace-pre-wrap">
        {output.code || "No verified flags included for this game."}
      </pre>
      <p className="text-sm text-cyan-200">{output.where}</p>
      <p className="text-xs text-slate-400">{output.note}</p>
      <div className="flex gap-3">
        <button
          className="ui-button"
          disabled={!output.code}
          onClick={() =>
            desktop("copy-text", { text: output.code })
              .then(() =>
                setStatus("Copied. Apply it in the indicated launcher."),
              )
              .catch((e) => setStatus(String(e)))
          }
        >
          Copy options
        </button>
        <button
          className="ui-button"
          onClick={() =>
            desktop("open-resource", { id: "steam-options" }).catch((e) =>
              setStatus(String(e)),
            )
          }
        >
          Steam instructions ↗
        </button>
      </div>
      {status && (
        <p role="status" className="text-xs text-cyan-200">
          {status}
        </p>
      )}
    </section>
  );
}
function Sharing() {
  const [includeGameFiles, setIncludeGameFiles] = useState(false);
  const [description, setDescription] = useState(""),
    [hardware, setHardware] = useState("");
  const [game, setGame] = useState("siege"),
    [name, setName] = useState("My configuration"),
    [code, setCode] = useState(""),
    [preview, setPreview] = useState<any>(null),
    [profiles, setProfiles] = useState<string[]>([]),
    [profile, setProfile] = useState(""),
    [qr, setQr] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [gameProfile, setGameProfile] = useState<any>(null);
  const [gpuProfile, setGpuProfile] = useState<any>(null);
  useEffect(() => {
    desktop("siege-profiles")
      .then((list) => {
        setProfiles(list);
        if (list.length === 1) setProfile(list[0]);
      })
      .catch(() => {});
  }, []);
  async function create() {
    setStatus("");
    setCode("");
    setPreview(null);
    setQr("");
    setBusy(true);
    try {
      const { state } = await desktop("optimization-state");
      const tweaks = catalog
        .filter(
          (x) =>
            x.games.includes(game) &&
            state[x.id]?.enabled &&
            !("oneShot" in x && x.oneShot),
        )
        .map((x) => x.id);
      const hasAppliedGameSettings = Object.values(state).some(
        (r: any) => r.game === game && r.enabled && r.status === "applied",
      );
      const gpu = await desktop("game-windows-status", { game });
      const gpuPreference = gpu.enabled === true;
      let siege;
      if (includeGameFiles && game === "siege" && profile) {
        const file = await desktop("siege-read", { file: profile });
        const specs = Object.values(SIEGE_FIELDS).flatMap((group) =>
          Object.values(group),
        );
        siege = iniRows(file.text)
          .filter((row) =>
            specs.some((s) => s[0] === row.section && s[1] === row.key),
          )
          .map(({ section, key, value }) => ({ section, key, value }));
      }
      let gameSettings;
      if (
        (includeGameFiles || hasAppliedGameSettings) &&
        ["minecraft", "rust", "warthunder", "dbd", "apex", "cod"].includes(game)
      ) {
        const local = await desktop("game-config-read", { game });
        const profiles = await desktop("game-scripts-read", { game });
        const applied = new Map(
          appliedGameSettings(game, local.items).map((e) => [e.id, e]),
        );
        for (const p of profiles.items.filter((p: any) => p.enabled)) {
          for (const id of Object.keys(p.changes)) {
            const i = local.items.find((i: any) => i.id === id);
            if (i?.available) applied.set(id, { id, value: i.current });
          }
        }
        gameSettings = [...applied.values()];
      }
      let seasonSettings, nextSettings, studioSettings;
      if (
        studio.some((x) => x.id === game) &&
        studioFields(game).length &&
        (hasAppliedGameSettings || includeGameFiles)
      ) {
        const s = await desktop("studio-read", { id: game });
        studioSettings = includeGameFiles
          ? s.items
              .filter((i: any) => i.values.includes(i.current))
              .map((i: any) => ({ key: i.key, value: i.current }))
          : s.applied;
        if (includeGameFiles && !studioSettings?.length)
          throw Error(
            "Select a supported graphics profile on the game page first, or turn off file settings.",
          );
      }
      if (
        (includeGameFiles || hasAppliedGameSettings) &&
        seasonIds.includes(game)
      ) {
        const data = await desktop("season-read", { game });
        seasonSettings = data.items
          .filter((i: any) => i.available && (includeGameFiles || i.enabled))
          .map((i: any) => ({
            id: i.id,
            value:
              game === "eldenring" && i.id === "QualitySetting"
                ? "CUSTOM"
                : i.current,
          }));
        if (!seasonSettings.length && includeGameFiles)
          throw Error(
            "Choose a supported game configuration first, or turn off Include game-file settings.",
          );
      }
      if (
        (includeGameFiles || hasAppliedGameSettings) &&
        nextProfiles.some((p) => p.game === game)
      ) {
        const data = await desktop("next-game-read", { game });
        nextSettings = data.items
          .filter((i: any) => i.enabled)
          .map((i: any) => ({
            id: i.id,
            edits: i.current.map((e: any) => ({ key: e.key, value: e.value })),
          }));
      }
      const sessions = await desktop("competitive-read");
      const savedSession = sessions.profiles?.[game];
      const competitive = savedSession
        ? Object.fromEntries(
            Object.entries(savedSession).filter(([k]) => k !== "game"),
          )
        : undefined;
      if (includeGameFiles && game === "siege" && !profile)
        throw Error(
          "Choose your Siege profile, or turn off Include game-file settings.",
        );
      if (
        !tweaks.length &&
        !gpuPreference &&
        !competitive &&
        !siege?.length &&
        !gameSettings?.length &&
        !seasonSettings?.length &&
        !nextSettings?.length &&
        !studioSettings?.length
      )
        throw Error(
          "No supported enabled tweaks or saved Competitive profile found for this game. Apply tweaks first, or include game-file settings if you want to share those.",
        );
      const next = encodeConfig({
        v: 1,
        game,
        name,
        tweaks,
        ...(gpuPreference ? { gpuPreference: true } : {}),
        ...(studioSettings?.length ? { studioSettings } : {}),
        ...(competitive ? { competitive } : {}),
        ...(siege ? { siege } : {}),
        ...(seasonSettings?.length ? { seasonSettings } : {}),
        ...(nextSettings?.length ? { nextSettings } : {}),
        ...(gameSettings?.length ? { gameSettings } : {}),
      });
      setCode(next);
      setPreview(null);
      try {
        setQr(
          await QRCode.toDataURL(next, {
            width: 320,
            errorCorrectionLevel: "L",
            margin: 2,
          }),
        );
      } catch {
        setQr("");
      }
      setStatus(
        `Created: ${tweaks.length} standard tweaks + ${(seasonSettings?.length || 0) + (gameSettings?.length || 0) + (nextSettings?.length || 0) + (studioSettings?.length || 0)} applied game settings${gpuPreference ? " + GPU preference" : ""}${competitive ? " + Competitive profile" : ""}${includeGameFiles ? " + game-file settings" : ""}. Publish below to share with others.`,
      );
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
    }
  }
  function review() {
    setGameProfile(null);
    try {
      const cfg = decodeConfig(code);
      for (const id of cfg.tweaks)
        if (
          !catalog.some(
            (i) =>
              i.id === id &&
              i.games.includes(cfg.game) &&
              !("oneShot" in i && i.oneShot),
          )
        )
          throw Error("Config includes an unsupported tweak.");
      if (cfg.siege) {
        const specs = Object.values(SIEGE_FIELDS).flatMap((group) =>
          Object.values(group),
        );
        for (const e of cfg.siege)
          if (!specs.some((s) => s[0] === e.section && s[1] === e.key))
            throw Error("Unsupported shared Siege setting.");
      }
      setPreview(cfg);
      setGpuProfile(null);
      if (cfg.gpuPreference)
        desktop("game-windows-status", { game: cfg.game })
          .then(setGpuProfile)
          .catch((e) => setStatus(String(e)));
      if (cfg.studioSettings)
        desktop("studio-read", { id: cfg.game })
          .then(setGameProfile)
          .catch((e) => setStatus(String(e)));
      if (cfg.seasonSettings || cfg.nextSettings)
        desktop(cfg.seasonSettings ? "season-read" : "next-game-read", {
          game: cfg.game,
        })
          .then(setGameProfile)
          .catch((e) => setStatus(String(e)));
      if (cfg.gameSettings)
        desktop("game-config-read", { game: cfg.game })
          .then(setGameProfile)
          .catch((e) => setStatus(String(e)));
      setStatus("Review below. Nothing has been applied.");
    } catch (e) {
      setPreview(null);
      setStatus(String(e));
    }
  }
  async function apply() {
    if (!preview) return;
    setBusy(true);
    try {
      if (preview.siege?.length && !profile)
        throw Error("Select your local Siege profile first.");
      if (preview.studioSettings) {
        const s = await desktop("studio-read", { id: preview.game });
        if (
          !s.file ||
          s.file !== gameProfile?.file ||
          s.hash !== gameProfile?.hash ||
          s.restore
        )
          throw Error(
            "Select a local profile and restore any previous studio comparison first.",
          );
        const r = await runOperation(
          "Apply shared graphics settings",
          "studio-change",
          {
            id: preview.game,
            file: s.file,
            expectedHash: s.hash,
            changes: preview.studioSettings,
          },
        );
        if (!r.success) throw Error(r.error);
      }
      if (preview.seasonSettings) {
        const local = await desktop("season-read", { game: preview.game });
        if (
          !gameProfile?.file ||
          local.file !== gameProfile.file ||
          local.hash !== gameProfile.hash
        )
          throw Error("Local profile changed. Review it again.");
        const r = await runOperation(
          "Apply community settings",
          "season-apply",
          {
            game: preview.game,
            file: local.file,
            expectedHash: local.hash,
            changes: preview.seasonSettings,
          },
        );
        if (!r.success) throw Error(r.error);
      }
      for (const item of preview.nextSettings || []) {
        const local = await desktop("next-game-read", { game: preview.game });
        if (!gameProfile?.file || local.file !== gameProfile.file)
          throw Error("Choose and review the local profile.");
        const r = await runOperation(
          "Apply shared " + item.id,
          "next-game-toggle",
          {
            game: preview.game,
            id: item.id,
            enabled: true,
            file: local.file,
            expectedHash: local.hash,
            sharedEdits: item.edits,
          },
        );
        if (!r.success) throw Error(r.error);
      }
      if (preview.siege?.length) {
        const current = await desktop("siege-read", { file: profile });
        const draft = importSiegeSettings(current.text, preview.siege);
        const r = await runOperation(
          "Import Siege display configuration",
          "siege-save",
          { file: profile, text: draft.text, expectedHash: current.hash },
        );
        if (!r.success) throw Error(r.error || "Settings import failed.");
      }
      for (const item of preview.gameSettings || []) {
        const local = await desktop("game-config-read", { game: preview.game });
        if (!gameProfile?.file || local.file !== gameProfile.file)
          throw Error("Choose and review the local game profile first.");
        const r = await runOperation(
          "Import " + item.id,
          "game-config-toggle",
          {
            game: preview.game,
            id: item.id,
            enabled: true,
            value: item.value,
            file: local.file,
            expectedHash: local.hash,
          },
        );
        if (!r.success) throw Error(r.error || "Game setting failed.");
      }
      for (const id of preview.tweaks) {
        const r = await runOperation(
          "Apply shared tweak",
          "optimization-toggle",
          { id, enabled: true, profile },
        );
        if (!r.success) throw Error(r.error || "Tweak failed.");
      }
      if (preview.gpuPreference) {
        const local = await desktop("game-windows-status", {
          game: preview.game,
        });
        if (!local.file || local.file !== gpuProfile?.file)
          throw Error("Choose and review your local game executable first.");
        if (!local.enabled && !local.alreadyHigh) {
          const r = await runOperation(
            "Apply shared GPU preference",
            "game-gpu-toggle",
            { game: preview.game, file: local.file, enabled: true },
          );
          if (!r.success) throw Error(r.error);
        }
      }
      if (preview.competitive)
        await desktop("competitive-save", {
          ...preview.competitive,
          game: preview.game,
        });
      setStatus(
        "Config applied. Existing unrelated tweaks were left as they were.",
      );
    } catch (e) {
      setStatus(
        String(e) +
          " Earlier successful changes can be restored from their game page.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <CommunityBrowser
        onOpen={(cfg) => {
          setCode(encodeConfig(cfg));
          setPreview(null);
          setQr("");
          setStatus(
            "Profile loaded. Click Review import to choose your local profile and inspect the settings.",
          );
        }}
      />
      <h3 className="text-lg font-bold">Save & share your setup</h3>
      <p className="text-sm text-slate-400">
        Share applied game tweaks and saved Siege display settings as a code,
        file or QR. Login tokens, Windows usernames, paths and backups are
        excluded. Codes are portable, not encrypted. Public profiles use the
        optimizer’s community service.
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs">
          Game
          <select
            className="ui-input mt-2"
            value={game}
            onChange={(e) => {
              setGame(e.target.value);
              setCode("");
              setPreview(null);
              setQr("");
              setStatus("");
            }}
          >
            {GAMES_DATA.map((g) => (
              <option key={g.id} value={gameId(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          Config name
          <input
            className="ui-input mt-2"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </div>
      <label className="flex gap-2 items-center text-sm">
        <input
          type="checkbox"
          checked={includeGameFiles}
          onChange={(e) => {
            setIncludeGameFiles(e.target.checked);
            setCode("");
            setPreview(null);
            setQr("");
          }}
        />
        Include all supported game-file settings (optional; requires a selected
        game file)
      </label>
      <p className="text-xs text-slate-400">
        Enabled shareable tweaks, applied game settings, GPU preference and your
        saved Competitive profile are included. Games without applied file
        settings do not require a game file. One-time cleanup actions are not
        exported.
      </p>
      {((includeGameFiles && game === "siege") ||
        preview?.siege?.length > 0) && (
        <label className="text-xs block">
          Local Siege profile
          <select
            className="ui-input mt-2"
            aria-label="Sharing Siege profile"
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
          >
            <option value="">Choose your local profile</option>
            {profiles.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      )}
      {status && (
        <p role="status" className="text-sm text-cyan-200">
          {status}
        </p>
      )}
      <button className="ui-button" disabled={busy} onClick={create}>
        Create from my applied settings
      </button>
      <textarea
        aria-label="Configuration code"
        rows={5}
        className="ui-input font-mono text-xs"
        value={code}
        maxLength={14000}
        onChange={(e) => {
          setCode(e.target.value);
          setPreview(null);
          setQr("");
        }}
        placeholder="Paste an SXQ1 code to review it…"
      />
      <div className="flex flex-wrap gap-2">
        <button
          disabled={!code}
          className="ui-button"
          onClick={() =>
            desktop("copy-text", { text: code })
              .then(() => setStatus("Code copied."))
              .catch((e) => setStatus(String(e)))
          }
        >
          Copy code
        </button>
        <button
          disabled={!code}
          className="ui-button"
          onClick={() =>
            desktop("export-text", {
              name: "Silent-Qxck-config.txt",
              text: code,
            })
              .then((r) =>
                setStatus(
                  r.canceled ? "Export cancelled." : "Config file exported.",
                ),
              )
              .catch((e) => setStatus(String(e)))
          }
        >
          Export file
        </button>
        <label className="ui-button cursor-pointer">
          Load code file
          <input
            type="file"
            accept=".txt"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 14000) {
                setStatus("Config file is too large.");
                return;
              }
              setCode(await f.text());
              setPreview(null);
              setQr("");
            }}
          />
        </label>
        <button className="ui-button" disabled={!code} onClick={review}>
          Review import
        </button>
      </div>
      <section className="community-publish">
        <h3>Publish to Community</h3>
        <p>
          Your name and description will be public. Only supported settings are
          included.
        </p>
        <label>
          Description
          <textarea
            maxLength={1200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What did you change, and what should people expect?"
          />
        </label>
        <label>
          Hardware / resolution (optional)
          <input
            maxLength={160}
            value={hardware}
            onChange={(e) => setHardware(e.target.value)}
            placeholder="GTX 1660 Super · i7-6700 · 1080p"
          />
        </label>
        <button
          className="ui-button"
          disabled={busy || !code || description.trim().length < 10}
          onClick={async () => {
            setBusy(true);
            try {
              const cfg = decodeConfig(code);
              const r = await desktop("community-request", {
                action: "publish",
                config: cfg,
                description,
                hardware,
              });
              await desktop("copy-text", { text: r.url });
              setStatus("Published. Public link copied: " + r.url);
            } catch (e) {
              setStatus(String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Publish & copy link
        </button>
        <button
          className="ui-button"
          disabled={!code}
          onClick={() => {
            try {
              const cfg = decodeConfig(code);
              const saved = JSON.parse(
                localStorage.getItem("sxq-local-configs") || "[]",
              );
              localStorage.setItem(
                "sxq-local-configs",
                JSON.stringify(
                  [
                    { code: encodeConfig(cfg), name: cfg.name, game: cfg.game },
                    ...saved,
                  ].slice(0, 30),
                ),
              );
              setStatus(
                "Saved on this PC. Open My local profiles above to load it.",
              );
            } catch (e) {
              setStatus(String(e));
            }
          }}
        >
          Save on this PC
        </button>
      </section>
      {qr && (
        <div className="flex gap-4 items-center">
          <img
            src={qr}
            alt="Share configuration QR code"
            className="w-40 h-40 rounded-lg"
          />
          <p className="text-xs text-slate-400">
            QR contains the same config code. Share a screenshot or the exported
            text file. Large configs may require the text file.
          </p>
        </div>
      )}
      {preview && (
        <section className="rounded-xl border border-cyan-500/30 p-4 space-y-3">
          <h3 className="font-semibold">
            {preview.name} · {preview.game}
          </h3>
          <p className="text-xs text-slate-400">
            {preview.tweaks.length} tweaks; {preview.siege?.length || 0} Siege
            settings. Import enables listed tweaks; it does not disable other
            tweaks.
          </p>
          <ul className="text-xs list-disc pl-4">
            {preview.tweaks.map((id: string) => (
              <li key={id}>{catalog.find((x) => x.id === id)?.title}</li>
            ))}
          </ul>
          {preview.studioSettings && (
            <section className="shared-diff">
              <h4>Native graphics settings</h4>
              <p>{gameProfile?.file || "No local file selected"}</p>
              <button
                className="ui-button"
                onClick={() =>
                  desktop("studio-select", { id: preview.game })
                    .then((s) => {
                      if (!s.canceled) setGameProfile(s);
                    })
                    .catch((e) => setStatus(String(e)))
                }
              >
                Choose local settings file
              </button>
              {preview.studioSettings.map((e: any) => (
                <p key={e.key}>
                  {e.key}:{" "}
                  {gameProfile?.items?.find((i: any) => i.key === e.key)
                    ?.current ?? "Unavailable"}{" "}
                  → {e.value}
                </p>
              ))}
              {gameProfile?.restore && (
                <p>
                  Restore your current comparison on the game page before
                  importing.
                </p>
              )}
            </section>
          )}
          {preview.gpuPreference && (
            <section className="shared-diff">
              <h4>High-performance GPU preference</h4>
              <p>
                Select your own game executable. The publisher’s path is never
                shared.
              </p>
              <p>{gpuProfile?.file || "No executable selected"}</p>
              <button
                className="ui-button"
                disabled={busy}
                onClick={() =>
                  desktop("game-windows-select", { game: preview.game })
                    .then((r) => {
                      if (!r.canceled) setGpuProfile(r);
                    })
                    .catch((e) => setStatus(String(e)))
                }
              >
                Choose local game executable
              </button>
            </section>
          )}
          {preview.competitive && (
            <section className="shared-diff">
              <h4>Competitive session profile</h4>
              <p>
                This saves the following profile for {preview.game}.{" "}
                {preview.competitive.auto
                  ? "Automatic application is ON: it may start for a running game while the optimizer is open."
                  : "Automatic application is OFF. Start the session from Competitive Mode when ready."}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>Shared value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(preview.competitive).map(([key, value]) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{String(value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {(preview.seasonSettings || preview.nextSettings) && (
            <div className="shared-diff">
              <p>Local profile: {gameProfile?.file || "Choose your file"}</p>
              <button
                className="ui-button"
                disabled={busy}
                onClick={() =>
                  desktop(
                    preview.seasonSettings
                      ? "season-select"
                      : "next-game-select",
                    { game: preview.game },
                  )
                    .then((r) => {
                      if (!r.canceled) setGameProfile(r);
                    })
                    .catch((e) => setStatus(String(e)))
                }
              >
                Choose / refresh local profile
              </button>
              <table>
                <thead>
                  <tr>
                    <th>Setting</th>
                    <th>Your value</th>
                    <th>Shared value</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    preview.seasonSettings ||
                    preview.nextSettings.flatMap((p: any) =>
                      p.edits.map((e: any) => ({ id: e.key, value: e.value })),
                    )
                  ).map((e: any) => (
                    <tr key={e.id}>
                      <td>{e.id}</td>
                      <td>
                        {preview.seasonSettings
                          ? (gameProfile?.items?.find((i: any) => i.id === e.id)
                              ?.current ?? "Unavailable")
                          : (gameProfile?.items
                              ?.flatMap((i: any) => i.current || [])
                              .find((i: any) => i.key === e.id)?.value ??
                            "Unavailable")}
                      </td>
                      <td>{e.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                Only listed settings are applied. Personal controls and
                unrelated options stay as they are. Restore from the game page.
              </p>
            </div>
          )}
          {preview.gameSettings && (
            <div className="text-xs space-y-2">
              <p className="break-all">
                Local file: {gameProfile?.file || "Choose a profile"}
              </p>
              <button
                className="ui-button"
                disabled={busy}
                onClick={() =>
                  desktop("game-config-select", { game: preview.game })
                    .then((r) => {
                      if (!r.canceled) setGameProfile(r);
                    })
                    .catch((e) => setStatus(String(e)))
                }
              >
                Choose local game file
              </button>
              <pre className="whitespace-pre-wrap">
                {preview.gameSettings
                  .map((i: any) => i.id + " = " + i.value)
                  .join("\n")}
              </pre>
            </div>
          )}
          {preview.siege?.length > 0 && (
            <details>
              <summary className="text-xs cursor-pointer">
                Review setting values
              </summary>
              <pre className="text-xs mt-2 whitespace-pre-wrap">
                {preview.siege
                  .map((e: any) => `${e.section} / ${e.key} = ${e.value}`)
                  .join("\n")}
              </pre>
            </details>
          )}
          <button
            disabled={
              busy ||
              (preview.studioSettings &&
                (!gameProfile?.hash || gameProfile?.restore)) ||
              (preview.gpuPreference && !gpuProfile?.file) ||
              (!!(
                preview.seasonSettings ||
                preview.nextSettings ||
                preview.gameSettings
              ) &&
                !gameProfile?.file)
            }
            className="ui-button"
            onClick={apply}
          >
            {busy ? "Applying…" : "Apply reviewed config"}
          </button>
        </section>
      )}
      {status && (
        <p role="status" className="text-sm text-cyan-200">
          {status}
        </p>
      )}
    </div>
  );
}
function Tutorial() {
  return <TutorialGuide />;
}
export function WorkspaceTools({
  page,
  onClose,
}: {
  page: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (page) ref.current?.showModal();
    else ref.current?.close();
  }, [page]);
  const titles: any = {
    sharing: "Community configurations",
    competitive: "Competitive Mode",
    launch: "Launch options",
    feedback: "Feedback",
    tutorial: "Getting started",
  };
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="workspace-title"
      className={`app-dialog workspace-dialog ${page === "feedback" ? "feedback-dialog" : ""}`}
    >
      <header className="dialog-header">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h2 id="workspace-title" className="text-xl font-bold mt-2">
            {titles[page]}
          </h2>
        </div>
        <button autoFocus aria-label="Close workspace tool" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="p-6 sm:p-8">
        {page === "sharing" && <Sharing />}
        {page === "competitive" && <CompetitiveMode />}
        {page === "launch" && <LaunchBuilder />}
        {page === "feedback" && <Feedback />}
        {page === "tutorial" && <Tutorial />}
      </div>
    </dialog>
  );
}
