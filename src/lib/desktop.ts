import {
  needsProcessCheck,
  restartGuidance,
} from "../../shared/restart-guidance";
import { getPreferences } from "./preferences";
export interface DesktopAPI {
  invoke(channel: string, payload?: unknown): Promise<any>;
  on(channel: string, cb: (data: any) => void): () => void;
}
declare global {
  interface Window {
    nellqyy?: DesktopAPI;
  }
}
export function desktop<T = any>(
  channel: string,
  payload?: unknown,
): Promise<T> {
  if (!window.nellqyy)
    return Promise.reject(
      new Error("Open the Windows desktop app to use this feature."),
    );
  return window.nellqyy.invoke(channel, payload);
}
export function subscribe(channel: string, cb: (data: any) => void) {
  return window.nellqyy?.on(channel, cb) || (() => {});
}
let running = false;
export async function runOperation(
  title: string,
  channel: string,
  payload?: unknown,
) {
  if (
    getPreferences().confirmChanges &&
    !window.confirm(`${title}\nThis will run the selected action. Continue?`)
  )
    return { success: false, error: "Cancelled before making changes." };
  if (running)
    return { success: false, error: "Another operation is still running." };
  running = true;
  window.dispatchEvent(
    new CustomEvent("nellqyy-operation", {
      detail: { title, running: true, logs: ["Running script…"] },
    }),
  );
  try {
    let status: any = null;
    if (needsProcessCheck(channel))
      try {
        status = await desktop("process-status");
      } catch {}
    const result = await desktop(channel, payload);
    const guidance = result.success
      ? restartGuidance(channel, payload, status)
      : "";
    if (guidance)
      result.output = [result.output, guidance].filter(Boolean).join("\n\n");
    window.dispatchEvent(
      new CustomEvent("nellqyy-operation", {
        detail: {
          title,
          running: false,
          success: result.success,
          status: result.status,
          logs: [result.output, result.error].filter(Boolean),
        },
      }),
    );
    window.dispatchEvent(new Event("nellqyy-state-changed"));
    return result;
  } catch (e) {
    const error = String(e);
    window.dispatchEvent(
      new CustomEvent("nellqyy-operation", {
        detail: { title, running: false, success: false, logs: [error] },
      }),
    );
    return { success: false, error };
  } finally {
    running = false;
  }
}
