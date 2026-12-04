import { useEffect, useState } from "react";
import { desktop } from "../lib/desktop";
import { usePreferences } from "../lib/preferences";
let currentUrl: string | null = null;
export function notifyBackground(dataUrl: string | null) {
  currentUrl = dataUrl;
  window.dispatchEvent(new CustomEvent("sxq-background", { detail: dataUrl }));
}
export function useBackground() {
  const [url, setUrl] = useState(currentUrl);
  useEffect(() => {
    const fn = (e: any) => setUrl(e.detail);
    window.addEventListener("sxq-background", fn);
    desktop("background-get")
      .then((r) => notifyBackground(r.dataUrl))
      .catch(() => {});
    return () => window.removeEventListener("sxq-background", fn);
  }, []);
  return url;
}
export function BackgroundImage({
  url,
  animate,
  style,
}: {
  url: string;
  animate: boolean;
  style?: any;
}) {
  const [still, setStill] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    setStill("");
    setFailed(false);
  }, [url]);
  return failed ? (
    <span>Image could not be displayed. Choose another image.</span>
  ) : (
    <img
      alt=""
      src={!animate && still ? still : url}
      style={style}
      onError={() => setFailed(true)}
      onLoad={(e) => {
        if (still) return;
        const img = e.currentTarget;
        if (img.naturalWidth > 8192 || img.naturalHeight > 8192) {
          setFailed(true);
          return;
        }
        const scale = Math.min(
            1,
            1920 / img.naturalWidth,
            1080 / img.naturalHeight,
          ),
          canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas
          .getContext("2d")
          ?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setStill(canvas.toDataURL("image/png"));
      }}
    />
  );
}
export function LibraryBackground() {
  const p = usePreferences(),
    url = useBackground();
  return url && p.backgroundEnabled ? (
    <div className="library-custom-background" aria-hidden="true">
      <BackgroundImage
        url={url}
        animate={p.backgroundAnimate && !p.reducedMotion}
        style={{
          objectFit: p.backgroundFit,
          objectPosition: p.backgroundPosition,
          filter: `blur(${p.backgroundBlur}px)`,
        }}
      />
      <div style={{ background: `rgba(0,0,0,${p.backgroundDim / 100})` }} />
    </div>
  ) : null;
}
export function BackgroundSettings({
  prefs: p,
  save,
  busy,
}: {
  prefs: any;
  save: (patch: any, message?: string) => Promise<any>;
  busy: boolean;
}) {
  const url = useBackground(),
    [error, setError] = useState(""),
    [working, setWorking] = useState(false);
  async function change(remove = false) {
    setWorking(true);
    setError("");
    try {
      const r = await desktop(
        remove ? "background-remove" : "background-choose",
      );
      if (!r.canceled) {
        notifyBackground(r.dataUrl);
        await save({ backgroundEnabled: !remove });
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="background-settings">
      <p className="eyebrow">MAKE IT YOURS</p>
      <h4>Custom background</h4>
      <p>PNG, JPEG, GIF or WebP · up to 15 MB · stored on this PC.</p>
      <div className="background-image-preview">
        {url ? (
          <BackgroundImage
            url={url}
            animate={p.backgroundAnimate && !p.reducedMotion}
            style={{
              objectFit: p.backgroundFit,
              objectPosition: p.backgroundPosition,
              filter: `blur(${p.backgroundBlur}px)`,
            }}
          />
        ) : (
          <span>Your image, your library.</span>
        )}
        <i style={{ background: `rgba(0,0,0,${p.backgroundDim / 100})` }} />
      </div>
      <div className="background-buttons">
        <button disabled={busy || working} onClick={() => change()}>
          {url ? "Replace image" : "Choose image"}
        </button>
        <button disabled={!url || busy || working} onClick={() => change(true)}>
          Remove
        </button>
      </div>
      <div className="background-controls">
        <label>
          <input
            type="checkbox"
            disabled={busy || !url}
            checked={p.backgroundEnabled}
            onChange={(e) => save({ backgroundEnabled: e.target.checked })}
          />{" "}
          Show in library
        </label>
        <label>
          <input
            type="checkbox"
            disabled={busy}
            checked={p.backgroundAnimate}
            onChange={(e) => save({ backgroundAnimate: e.target.checked })}
          />{" "}
          Play animated images
        </label>
        <label>
          Fit
          <select
            disabled={busy}
            value={p.backgroundFit}
            onChange={(e) => save({ backgroundFit: e.target.value })}
          >
            <option value="cover">Fill</option>
            <option value="contain">Fit whole image</option>
          </select>
        </label>
        <label>
          Position
          <select
            disabled={busy}
            value={p.backgroundPosition}
            onChange={(e) => save({ backgroundPosition: e.target.value })}
          >
            {["center", "top", "bottom", "left", "right"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {[
          ["backgroundDim", "Dim", 90, "%"],
          ["backgroundBlur", "Blur", 20, "px"],
        ].map(([key, title, max, unit]) => (
          <label key={key}>
            {title} {p[key]}
            {unit}
            <input
              type="range"
              min="0"
              max={max}
              disabled={busy}
              value={p[key]}
              onChange={(e) => save({ [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <small>
        Reduce animations also pauses animated backgrounds. Images are never
        uploaded.
      </small>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
