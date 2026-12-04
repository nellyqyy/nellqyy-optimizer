import { createHash } from "node:crypto";

export function windowsDeviceHash(output) {
  const rows = output
    .split(/\r?\n/)
    .map((line) =>
      /^[ \t]*MachineGuid[ \t]+REG_SZ[ \t]+(\S+)[ \t]*$/i.exec(line),
    )
    .filter(Boolean);
  const raw = rows.length === 1 ? rows[0][1] : "";
  const guid =
    raw.startsWith("{") && raw.endsWith("}") ? raw.slice(1, -1) : raw;
  if (!/^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{32})$/i.test(guid))
    throw Error("Windows device identity could not be read. Contact support.");
  // Keep the v1 input for previously accepted IDs, including compact IDs.
  return createHash("sha256")
    .update("silent-qxck:device:v1:" + guid.toLowerCase())
    .digest("hex");
}
