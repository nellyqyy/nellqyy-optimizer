export const HIGH_PERFORMANCE = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
export const GUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const key = "windows-power-plan";
export function createPowerPlan({ read, activate, loadState, saveState }) {
  async function status() {
    const live = await read(),
      record = loadState()[key];
    return {
      ...live,
      enabled: !!record?.enabled && live.active === HIGH_PERFORMANCE,
      recoverable:
        !!record &&
        (record.status === "pending" ||
          (record.enabled && live.active !== HIGH_PERFORMANCE)),
      original: record?.original || "",
      status: record?.status || "off",
    };
  }
  async function toggle(enabled) {
    if (typeof enabled !== "boolean") throw Error("Invalid power preference.");
    const live = await read(),
      state = loadState(),
      previous = state[key];
    let target, record;
    if (enabled) {
      if (previous?.enabled || previous?.status === "pending")
        throw Error("Restore the previous power-plan change first.");
      if (!live.plans.includes(HIGH_PERFORMANCE))
        throw Error(
          "High Performance is not available on this PC. No plan was created or changed.",
        );
      if (live.active === HIGH_PERFORMANCE)
        return "Windows already uses High Performance. No new change was recorded.";
      target = HIGH_PERFORMANCE;
      record = { original: live.active, enabled: false, status: "pending" };
    } else {
      if (!previous?.enabled && previous?.status !== "pending")
        return "Already off.";
      if (
        !GUID.test(previous.original) ||
        !live.plans.includes(previous.original)
      )
        throw Error(
          "The original plan is unavailable. Review Windows power settings; nothing was changed.",
        );
      if (live.active !== HIGH_PERFORMANCE && live.active !== previous.original)
        throw Error(
          "Power plan changed outside the app. Select High Performance or the original plan in Windows before restoring.",
        );
      target = previous.original;
      record = { ...previous, status: "pending" };
    }
    state[key] = record;
    saveState(state);
    if (live.active !== target) await activate(target, live.active);
    const verified = await read();
    if (verified.active !== target)
      throw Error(
        "Power-plan verification failed. Use Restore to recover the recorded original plan.",
      );
    state[key] = {
      ...record,
      enabled,
      status: enabled ? "applied" : "restored",
    };
    saveState(state);
    return enabled
      ? "High Performance activated and verified. The previous plan is saved for Restore."
      : "Original power plan restored and verified.";
  }
  return { status, toggle };
}
