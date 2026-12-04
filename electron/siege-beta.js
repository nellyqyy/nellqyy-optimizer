import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import specs from "../shared/siege-beta.json" with { type: "json" };
import {
  atomicWrite,
  hash,
  decodeFile,
  iniEntries,
  patchIni,
} from "./core/files.js";
import { writeWithPowerShell } from "./core/script-write.js";
const ident = (e) => e.section.toLowerCase() + "\0" + e.key.toLowerCase();
const same = (a, b) =>
  /^\d+(\.\d+)?$/.test(a) && /^\d+(\.\d+)?$/.test(b)
    ? Number(a) === Number(b)
    : a === b;
function unique(rows, section, key) {
  const matches = rows.filter((e) => ident(e) === ident({ section, key }));
  if (matches.length !== 1)
    throw Error(
      `${key} is missing or duplicated in [${section}]. No settings were changed.`,
    );
  return matches[0];
}
export function betaPreview(text, mode = "balanced") {
  if (!["balanced", "memory", "gpu"].includes(mode))
    throw Error("Unknown experimental profile.");
  const rows = iniEntries(text),
    quality = unique(rows, "QUALITY", "OverallQualityLevelName");
  const targets = specs.map((s) => ({
    ...s,
    target: mode === "memory" && s.key === "Texture" ? 0 : s.target,
    label: mode === "memory" && s.key === "Texture" ? "Low" : s.label,
  }));
  if (mode === "memory")
    targets.push({
      key: "TextureFiltering",
      title: "Texture filtering",
      target: 0,
      max: 4,
      label: "Linear",
      note: "Lower sampling workload; textures viewed at an angle are less sharp.",
    });
  const items = targets.map((s) => {
    const row = unique(rows, "CUSTOM_QUALITY", s.key),
      n = Number(row.value);
    if (
      !/^\d+(\.\d+)?$/.test(row.value) ||
      !Number.isInteger(n) ||
      n < 0 ||
      n > s.max
    )
      throw Error(
        `Unsupported ${s.key} value. Review this game’s settings before using the experimental profile.`,
      );
    return {
      ...s,
      section: row.section,
      current: row.value,
      value: String(Math.min(n, s.target)),
      changed: n > s.target,
    };
  });
  if (mode === "gpu") {
    for (const key of ["DLSSPerfQual", "FSR2PerfQual", "FSRPerfQual"]) {
      const row = rows.find(
        (r) => r.section === "CUSTOM_QUALITY" && r.key === key,
      );
      if (row && Number(row.value) !== 0)
        throw Error(
          "Turn off other upscalers in Siege before using the experimental T-AA scaling profile.",
        );
    }
    const add = (key, title, target, min, max, cap, note) => {
      const row = unique(rows, "CUSTOM_QUALITY", key),
        n = Number(row.value);
      if (
        !/^\d+(\.\d+)?$/.test(row.value) ||
        !Number.isFinite(n) ||
        n < min ||
        n > max
      )
        throw Error("Unrecognized " + key + " value.");
      const value = cap ? Math.min(n, target) : target;
      items.push({
        key,
        title,
        target,
        label: String(target),
        note,
        section: row.section,
        current: row.value,
        value: String(value),
        changed: n !== value,
      });
    };
    add(
      "AntiAliasing",
      "T-AA mode",
      1,
      0,
      3,
      false,
      "T-AA is required for this scaling experiment. It adds temporal filtering.",
    );
    add(
      "RenderScalingFactor",
      "Render scale (INI units)",
      8.5,
      2.5,
      10,
      true,
      "10 = 100%. GPU mode caps this at 85%; lower existing values stay lower. Lower resolution can look softer.",
    );
    add(
      "AdaptiveRenderScalingTargetFPS",
      "Adaptive scaling",
      0,
      0,
      1000,
      false,
      "Disable the adaptive target for a fixed render-scale comparison.",
    );
  }
  const edits = items
    .filter((i) => i.changed)
    .map((i) => ({ section: i.section, key: i.key, value: i.value }));
  if (edits.length && quality.value !== "Custom")
    edits.push({ ...quality, value: "Custom" });
  return { items, edits };
}
export function registerSiegeBeta({
  handle,
  operation,
  resolveProfile,
  requireClosed,
  root,
  loadState,
  saveState,
  write = writeWithPowerShell,
}) {
  const recordKey = (file) =>
    "siege-vulkan-beta-" + hash(file.toLowerCase()).slice(0, 16);
  function source(file) {
    if (typeof file !== "string" || !file)
      throw Error("Choose a Siege profile above first.");
    const resolved = resolveProfile(file);
    if (fs.statSync(resolved).size > 2 * 1024 * 1024)
      throw Error("GameSettings.ini is too large.");
    const bytes = fs.readFileSync(resolved);
    return { file: resolved, bytes, ...decodeFile(bytes) };
  }
  function read(file, mode = "balanced") {
    const s = source(file),
      r = loadState()[recordKey(s.file)];
    let preview,
      error = "";
    try {
      preview = betaPreview(s.text, mode);
    } catch (e) {
      error = e.message;
    }
    const rows = iniEntries(s.text);
    const matches = r?.edits?.every((e) => {
      try {
        return same(unique(rows, e.section, e.key).value, e.value);
      } catch {
        return false;
      }
    });
    return {
      file: s.file,
      hash: hash(s.bytes),
      items: preview?.items || [],
      changes: preview?.edits || [],
      available: !error,
      error,
      enabled: !!r?.enabled && !!matches,
      recoverable: r?.status === "pending" || (!!r?.enabled && !matches),
      owned: !!r && (r.enabled || r.status === "pending"),
    };
  }
  handle("siege-beta-read", (_e, p) => read(p?.file, p?.mode));
  operation(
    "siege-beta-toggle",
    async ({ file, expectedHash, enabled, mode = "balanced" }, log) => {
      if (typeof enabled !== "boolean") throw Error("Invalid preset state.");
      await requireClosed("siege");
      const s = source(file);
      if (hash(s.bytes) !== expectedHash)
        throw Error("Siege settings changed. Reload before applying.");
      const state = loadState(),
        k = recordKey(s.file),
        previous = state[k],
        rows = iniEntries(s.text);
      let record, edits;
      if (enabled) {
        if (previous?.enabled || previous?.status === "pending")
          throw Error("Restore the previous EXPERIMENTAL change first.");
        edits = betaPreview(s.text, mode).edits;
        if (!edits.length)
          return "Your settings already match or are below this preset. Nothing changed; no new preset was enabled.";
        for (const r of Object.values(state)) {
          if (
            r.file === s.file &&
            (r.enabled || r.status === "pending") &&
            (!r.edits ||
              r.edits.some((e) => edits.some((t) => ident(e) === ident(t))))
          )
            throw Error(
              "Restore the overlapping active file tweak before enabling Vulkan-inspired EXPERIMENTAL.",
            );
        }
        const backup = path.join(
          root(),
          `siege-vulkan-beta-${crypto.randomUUID()}.ini`,
        );
        atomicWrite(backup, s.bytes);
        record = {
          kind: "siege-beta",
          file: s.file,
          backup,
          backupHash: hash(s.bytes),
          originals: edits.map((e) => unique(rows, e.section, e.key)),
          edits,
          qualityGuard: rows.filter(
            (e) =>
              e.section.toLowerCase() === "custom_quality" &&
              !edits.some((t) => ident(e) === ident(t)),
          ),
          enabled: false,
          status: "pending",
        };
      } else {
        if (!previous?.enabled && previous?.status !== "pending")
          return "Already off.";
        if (hash(fs.readFileSync(previous.backup)) !== previous.backupHash)
          throw Error("Backup integrity check failed.");
        for (const e of previous.edits) {
          const row = unique(rows, e.section, e.key),
            original = previous.originals.find((o) => ident(o) === ident(e));
          if (!same(row.value, e.value) && !same(row.value, original.value))
            throw Error(
              `${e.key} changed outside the preset. Review the backup before restoring.`,
            );
        }
        if (previous.edits.some((e) => e.key === "OverallQualityLevelName")) {
          const untouched = rows.filter(
            (e) =>
              e.section.toLowerCase() === "custom_quality" &&
              !previous.edits.some((t) => ident(e) === ident(t)),
          );
          if (
            untouched.length !== previous.qualityGuard.length ||
            previous.qualityGuard.some(
              (e) => !same(unique(rows, e.section, e.key).value, e.value),
            )
          )
            throw Error(
              "Other graphics settings changed after applying. Restoring the old quality preset could override them. Review the backup first.",
            );
        }
        record = { ...previous, status: "pending" };
        edits = record.originals;
      }
      const output = s.encode(patchIni(s.text, edits));
      state[k] = record;
      saveState(state);
      log("Saved original values and recovery record.");
      await write(s.file, hash(s.bytes), output, log);
      if (!fs.readFileSync(s.file).equals(output))
        throw Error(
          "Read-back verification failed. Use Restore to recover the saved preset.",
        );
      state[k] = {
        ...record,
        enabled,
        status: enabled ? "applied" : "restored",
      };
      saveState(state);
      for (const e of edits)
        log(
          `[${e.section}] ${e.key}: ${unique(rows, e.section, e.key).value} → ${e.value}`,
        );
      return enabled
        ? "Vulkan-inspired EXPERIMENTAL settings applied and verified. This is a rendering-workload preset, not a graphics API switch. Launch Siege and compare the same benchmark."
        : "Original EXPERIMENTAL-owned settings restored and verified.";
    },
  );
}
