import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import type { SiegeGraphicsSettings, SiegeDisplaySettings } from "../types";
import { desktop, runOperation } from "../../../../lib/desktop";
import { useSiegeProfile } from "./SiegeProfileContext";
import {
  SIEGE_FIELDS,
  readFields,
  draftFromChanges,
} from "../../../../../shared/siege-settings.js";
export const DEFAULT_SIEGE_GRAPHICS: SiegeGraphicsSettings = {
  api: "dx12",
  overallPreset: "custom",
  textureQuality: "low",
  textureFiltering: "linear",
  lodQuality: "low",
  shadingQuality: "low",
  shadowQuality: "low", // Default competitive low (can be set to medium for player shadows)
  reflectionQuality: "low",
  vfxQuality: "low",
  ambientOcclusion: "off",
  lensEffects: "off",
  zoomDof: false,
  antiAliasing: "off",
  renderScaling: 100,
  taaSharpness: 50,
  dynamicResScaling: false,
  targetFramerate: 0,
};

export const DEFAULT_SIEGE_DISPLAY: SiegeDisplaySettings = {
  displayMode: "borderless",
  resolutionX: 1920,
  resolutionY: 1080,
  aspectRatio: "16:9",
  refreshRate: 0,
  fov: 90,
  vsync: "off",
  nvidiaReflex: "off",
  brightness: 55,
  monitorIndex: 0,
};

const Context = createContext<any>(null);
export function SiegeConfigProvider({ children }: { children: ReactNode }) {
  const { profile } = useSiegeProfile();
  const [graphics, setGraphicsState] = useState(DEFAULT_SIEGE_GRAPHICS),
    [display, setDisplay] = useState(DEFAULT_SIEGE_DISPLAY);
  const [source, setSource] = useState(""),
    [hash, setHash] = useState(""),
    [loaded, setLoaded] = useState(""),
    [changes, setChanges] = useState<Record<string, any>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const seq = useRef(0);
  async function reload() {
    const id = ++seq.current;
    setBusy(true);
    setError("");
    setSource("");
    setHash("");
    setLoaded("");
    setChanges({});
    try {
      if (!profile) return;
      const r = await desktop("siege-read", { file: profile });
      if (id !== seq.current) return;
      setSource(r.text);
      setHash(r.hash);
      setLoaded(r.file);
      setGraphicsState(readFields(r.text, "graphics", DEFAULT_SIEGE_GRAPHICS));
      setDisplay(readFields(r.text, "display", DEFAULT_SIEGE_DISPLAY));
    } catch (e) {
      if (id === seq.current) setError(String(e));
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    void reload();
    return () => {
      seq.current++;
    };
  }, [profile]);
  useEffect(() => {
    const refresh = () => {
      if (!busy && !Object.keys(changes).length) void reload();
    };
    window.addEventListener("nellqyy-state-changed", refresh);
    return () => window.removeEventListener("nellqyy-state-changed", refresh);
  }, [profile, busy, changes]);
  function update(group: "graphics" | "display", field: string, value: any) {
    if (busy || !profile || !hash || loaded !== profile) return;
    if (!SIEGE_FIELDS[group][field]) {
      setError("This control is not supported by this settings editor.");
      return;
    }
    setError("");
    setChanges((c) => ({ ...c, [group + "." + field]: value }));
    if (group === "graphics")
      setGraphicsState((g) => ({
        ...g,
        [field]: value,
        overallPreset: "custom",
      }));
    else setDisplay((d) => ({ ...d, [field]: value }));
  }
  function setGraphics(next: any) {
    const value = typeof next === "function" ? next(graphics) : next;
    for (const field of Object.keys(SIEGE_FIELDS.graphics))
      if (value[field] !== graphics[field])
        update("graphics", field, value[field]);
  }
  let preview = { text: source, edits: [] as any[] },
    draftError = "";
  try {
    preview = draftFromChanges(source, changes);
  } catch (e) {
    draftError = String(e);
  }
  async function save() {
    if (
      busy ||
      !profile ||
      profile !== loaded ||
      draftError ||
      !preview.edits.length
    )
      return;
    setBusy(true);
    const result = await runOperation("Save Siege settings", "siege-save", {
      file: profile,
      text: preview.text,
      expectedHash: hash,
    });
    if (result.success) await reload();
    else setError(result.error || "Save failed.");
    setBusy(false);
  }
  return (
    <Context.Provider
      value={{
        graphics,
        display,
        setGraphics,
        updateGraphics: (k: string, v: any) => update("graphics", k, v),
        updateDisplay: (k: string, v: any) => update("display", k, v),
        iniText: preview.text,
        source,
        hash,
        loaded,
        busy,
        error: error || draftError,
        edits: preview.edits,
        save,
        reload,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useSiegeConfig = () => {
  const ctx = useContext(Context);
  if (!ctx) throw Error("Siege settings provider is missing.");
  return ctx;
};
